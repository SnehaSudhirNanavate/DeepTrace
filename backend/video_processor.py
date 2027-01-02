import hashlib
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

SUPPORTED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".webm"}
SUPPORTED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".flac", ".aac", ".webm", ".mp4", ".mov", ".avi"}
MAX_UPLOAD_BYTES = 200 * 1024 * 1024  # 200 MB


def get_ffmpeg_executable() -> Optional[str]:
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def format_timestamp(seconds: float) -> str:
    seconds = max(0.0, float(seconds))
    mins = int(seconds // 60)
    secs = int(seconds % 60)
    return f"{mins:02d}:{secs:02d}"


def format_timestamp_precise(seconds: float) -> str:
    seconds = max(0.0, float(seconds))
    mins = int(seconds // 60)
    secs = seconds % 60
    return f"{mins:02d}:{secs:05.2f}"


def validate_video_file(filename: str, file_size: int) -> None:
    ext = Path(filename or "").suffix.lower()
    if ext not in SUPPORTED_VIDEO_EXTENSIONS:
        raise ValueError(
            f"Unsupported video format '{ext}'. Supported formats: MP4, MOV, AVI, WebM."
        )
    if file_size <= 0:
        raise ValueError("Uploaded file is empty.")
    if file_size > MAX_UPLOAD_BYTES:
        raise ValueError(f"File exceeds maximum allowed size of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")


def probe_media_with_ffmpeg(media_path: str) -> Dict[str, Any]:
    ffmpeg_exe = get_ffmpeg_executable()
    info: Dict[str, Any] = {
        "ffmpeg_available": bool(ffmpeg_exe),
        "ffmpeg_duration": None,
        "has_audio_stream": False,
        "audio_codec": None,
        "video_codec": None,
        "audio_sample_rate": None,
    }
    if not ffmpeg_exe:
        return info

    try:
        proc = subprocess.run(
            [ffmpeg_exe, "-hide_banner", "-i", media_path],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=20,
        )
        output = proc.stderr or ""
        dur_match = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", output)
        if dur_match:
            h, m, s = int(dur_match.group(1)), int(dur_match.group(2)), float(dur_match.group(3))
            info["ffmpeg_duration"] = round(h * 3600 + m * 60 + s, 3)

        audio_match = re.search(r"Stream #.*Audio:\s*([^,\s]+).*?(\d+)\s*Hz", output)
        if audio_match:
            info["has_audio_stream"] = True
            info["audio_codec"] = audio_match.group(1)
            info["audio_sample_rate"] = int(audio_match.group(2))
        elif re.search(r"Stream #.*Audio:", output):
            info["has_audio_stream"] = True

        video_match = re.search(r"Stream #.*Video:\s*([^,\s]+)", output)
        if video_match:
            info["video_codec"] = video_match.group(1)
    except Exception:
        pass
    return info


def compute_file_sha256(file_path: str) -> Optional[str]:
    """Computes SHA-256 digest for forensic chain-of-custody tracking."""
    try:
        h = hashlib.sha256()
        with open(file_path, "rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                h.update(chunk)
        return h.hexdigest()
    except Exception:
        return None


def extract_video_metadata(video_path: str) -> Dict[str, Any]:
    if not os.path.isfile(video_path):
        raise FileNotFoundError(f"Video file not found: {video_path}")

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise ValueError("Unable to open video file with OpenCV. The file may be corrupted or use an unsupported codec.")

    try:
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        cv_duration = (frame_count / fps) if (fps > 0 and frame_count > 0) else 0.0
    finally:
        cap.release()

    probe = probe_media_with_ffmpeg(video_path)
    duration = probe["ffmpeg_duration"] if (probe["ffmpeg_duration"] and probe["ffmpeg_duration"] > 0) else round(cv_duration, 3)
    if fps <= 0 and duration > 0 and frame_count > 0:
        fps = frame_count / duration

    return {
        "width": width,
        "height": height,
        "resolution": f"{width}x{height}" if width and height else "Unknown",
        "fps": round(fps, 2),
        "frame_count": frame_count,
        "duration": round(float(duration), 3),
        "file_size": os.path.getsize(video_path),
        "file_sha256": compute_file_sha256(video_path),
        "has_audio": bool(probe["has_audio_stream"]),
        "audio_codec": probe["audio_codec"],
        "video_codec": probe["video_codec"],
        "audio_sample_rate": probe["audio_sample_rate"],
        "ffmpeg_available": probe["ffmpeg_available"],
    }


def extract_audio_from_video(
    media_path: str,
    output_wav_path: str,
    sample_rate: int = 16000,
) -> Dict[str, Any]:
    ffmpeg_exe = get_ffmpeg_executable()
    if not ffmpeg_exe:
        return {
            "extracted": False,
            "reason": "FFmpeg executable not available. Install FFmpeg or imageio-ffmpeg.",
            "audio_path": None,
            "audio_duration": None,
        }

    probe = probe_media_with_ffmpeg(media_path)
    if not probe["has_audio_stream"]:
        return {
            "extracted": False,
            "reason": "No audio stream detected in the uploaded video.",
            "audio_path": None,
            "audio_duration": None,
        }

    cmd = [
        ffmpeg_exe,
        "-hide_banner",
        "-loglevel", "error",
        "-y",
        "-i", media_path,
        "-vn",
        "-acodec", "pcm_s16le",
        "-ar", str(sample_rate),
        "-ac", "1",
        output_wav_path,
    ]
    try:
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=60)
        if proc.returncode != 0 or not os.path.isfile(output_wav_path) or os.path.getsize(output_wav_path) < 100:
            err = (proc.stderr or "").strip() or "FFmpeg failed to extract audio."
            return {
                "extracted": False,
                "reason": err,
                "audio_path": None,
                "audio_duration": None,
            }
    except Exception as exc:
        return {
            "extracted": False,
            "reason": f"Audio extraction error: {exc}",
            "audio_path": None,
            "audio_duration": None,
        }

    # Measure extracted wav duration cleanly from header size (16-bit mono PCM)
    data_bytes = max(0, os.path.getsize(output_wav_path) - 44)
    audio_duration = round(data_bytes / float(sample_rate * 2), 3)
    return {
        "extracted": True,
        "reason": None,
        "audio_path": output_wav_path,
        "audio_duration": audio_duration,
        "sample_rate": sample_rate,
    }


def extract_sampled_frames(
    video_path: str,
    target_fps: float = 10.0,
    max_frames: int = 240,
    max_width: int = 640,
) -> Tuple[List[np.ndarray], List[float], Dict[str, Any]]:
    meta = extract_video_metadata(video_path)
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise ValueError("Failed to open video for frame extraction.")

    frames: List[np.ndarray] = []
    timestamps: List[float] = []
    try:
        native_fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        if native_fps <= 0 or np.isnan(native_fps):
            native_fps = 25.0

        est_duration = meta["duration"] if meta["duration"] > 0 else 0.0
        # If video is longer than max_frames/target_fps, lower effective fps to span the whole clip evenly
        effective_fps = target_fps
        if est_duration > 0 and est_duration * target_fps > max_frames:
            effective_fps = max(1.0, max_frames / est_duration)

        step_sec = 1.0 / max(1.0, effective_fps)
        next_t = 0.0
        idx = 0

        while len(frames) < max_frames:
            ret, frame = cap.read()
            if not ret or frame is None:
                break

            pos_msec = float(cap.get(cv2.CAP_PROP_POS_MSEC) or 0.0)
            t = pos_msec / 1000.0 if pos_msec > 0 else (idx / native_fps)

            if idx == 0 or t >= next_t - 1e-4:
                h, w = frame.shape[:2]
                if max_width and w > max_width:
                    scale = max_width / float(w)
                    frame = cv2.resize(frame, (max_width, max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
                frames.append(frame)
                timestamps.append(round(float(t), 4))
                next_t = t + step_sec
            idx += 1

        # If metadata duration wasn't available (e.g. certain webm files), update from actual frames
        if meta["duration"] <= 0 and timestamps:
            meta["duration"] = round(float(timestamps[-1]), 3)
        if meta["frame_count"] <= 0:
            meta["frame_count"] = idx
        meta["sampled_frame_count"] = len(frames)
        meta["effective_analysis_fps"] = (
            round(len(frames) / max(timestamps[-1], 1e-3), 2) if len(timestamps) > 1 else round(effective_fps, 2)
        )
    finally:
        cap.release()

    return frames, timestamps, meta
