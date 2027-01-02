import os
import shutil
import tempfile
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from audio_processor import analyze_audio
from database import (
    SCREENSHOTS_DIR,
    delete_analysis,
    get_all_analyses,
    get_analysis_by_id,
    get_dashboard_stats,
    init_db,
    save_analysis,
)
from face_detector import analyze_faces_in_frames, analyze_single_frame_for_live
from lipsync_detector import _check_syncnet_available, detect_lipsync
from report_generator import generate_pdf_report
from video_processor import (
    MAX_UPLOAD_BYTES,
    SUPPORTED_AUDIO_EXTENSIONS,
    SUPPORTED_VIDEO_EXTENSIONS,
    compute_file_sha256,
    extract_audio_from_video,
    extract_sampled_frames,
    get_ffmpeg_executable,
    validate_video_file,
)
from visual_analyzer import analyze_visuals

@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="DEEPTRACE AI API",
    description="Multimodal deepfake forensic screening backend (Lip-Sync, Face Mesh, Audio & Visual analysis).",
    version="1.0.0",
    lifespan=lifespan,
)

_raw_origins = os.getenv("CORS_ORIGINS", "*").strip()
_cors_origins = ["*"] if _raw_origins == "*" else [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=(_cors_origins != ["*"]),
    allow_methods=["*"],
    allow_headers=["*"],
)


def _strip_internal(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: _strip_internal(v) for k, v in obj.items() if k != "_internal"}
    if isinstance(obj, list):
        return [_strip_internal(x) for x in obj]
    return obj


def _assess_media_verdicts(
    face_result: Optional[Dict[str, Any]],
    audio_result: Optional[Dict[str, Any]],
    lipsync_result: Optional[Dict[str, Any]],
    visual_result: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Produces separate, transparent screening verdicts for Video, Audio, and
    A/V Lip-Sync strictly from measured module metrics.
    """
    # --- Video verdict ---
    if not visual_result or not visual_result.get("available"):
        video_v = {
            "label": "NOT AVAILABLE",
            "status": "unavailable",
            "score": None,
            "reason": "No video frames were analyzed.",
        }
    else:
        v_score = visual_result.get("score")
        vm = visual_result.get("metrics") or {}
        face_rate = (face_result or {}).get("face_detection_rate", 0.0)
        spikes = vm.get("jitter_spike_count", 0)
        cuts = vm.get("scene_cut_count", 0)
        if v_score is None:
            video_v = {"label": "INCONCLUSIVE", "status": "inconclusive", "score": None, "reason": "Insufficient visual evidence."}
        elif v_score < 58 or spikes >= 5:
            video_v = {
                "label": "LIKELY FAKE / SUSPICIOUS",
                "status": "fake",
                "score": v_score,
                "reason": f"Visual consistency dropped to {v_score:.1f}% ({spikes} landmark jitter spike(s), {cuts} sharp cut(s)).",
            }
        elif v_score >= 70 and face_rate >= 60:
            video_v = {
                "label": "LIKELY REAL",
                "status": "real",
                "score": v_score,
                "reason": f"Consistent frame stability ({v_score:.1f}%) with {face_rate:.0f}% face tracking coverage.",
            }
        else:
            video_v = {
                "label": "INCONCLUSIVE",
                "status": "inconclusive",
                "score": v_score,
                "reason": f"Borderline visual metrics ({v_score:.1f}%, {face_rate:.0f}% face coverage). Manual review advised.",
            }

    # --- Audio verdict ---
    if not audio_result or not audio_result.get("available"):
        audio_v = {
            "label": "NO AUDIO",
            "status": "unavailable",
            "score": None,
            "reason": (audio_result or {}).get("reason") or "No usable audio stream detected.",
        }
    else:
        a_score = audio_result.get("score")
        am = audio_result.get("metrics") or {}
        clip_pct = float(am.get("clipping_ratio", 0.0) or 0.0) * 100.0
        spikes = int(am.get("abrupt_transitions_count", 0) or 0)
        snr = am.get("snr_estimate_db")
        f0_std = am.get("pitch_f0_std_hz")
        if a_score is None:
            audio_v = {"label": "INCONCLUSIVE", "status": "inconclusive", "score": None, "reason": "Audio track is nearly silent."}
        elif a_score < 58 or clip_pct > 1.0 or spikes >= 5 or (f0_std is not None and f0_std < 12.0):
            notes = []
            if a_score < 58:
                notes.append(f"low signal score ({a_score:.1f}%)")
            if clip_pct > 1.0:
                notes.append(f"clipping ({clip_pct:.2f}%)")
            if spikes >= 5:
                notes.append(f"{spikes} abrupt energy jump(s)")
            if f0_std is not None and f0_std < 12.0:
                notes.append(f"flat pitch (σ={f0_std:.1f} Hz)")
            audio_v = {
                "label": "LIKELY FAKE / SUSPICIOUS",
                "status": "fake",
                "score": a_score,
                "reason": "Flagged for " + ", ".join(notes) + ". Signal cues alone cannot prove synthetic speech.",
            }
        elif a_score >= 70:
            audio_v = {
                "label": "LIKELY REAL",
                "status": "real",
                "score": a_score,
                "reason": (
                    f"Natural acoustic signal ({a_score:.1f}%, SNR {snr} dB"
                    + (f", pitch σ={f0_std:.1f} Hz" if f0_std is not None else "")
                    + "). Not proof against cloned voices."
                ),
            }
        else:
            audio_v = {
                "label": "INCONCLUSIVE",
                "status": "inconclusive",
                "score": a_score,
                "reason": f"Mixed acoustic indicators ({a_score:.1f}%, {spikes} energy jump(s)). Verify with dedicated audio anti-spoofing.",
            }

    # --- Lip-Sync verdict ---
    if not lipsync_result or not lipsync_result.get("available") or lipsync_result.get("lip_sync_score") is None:
        sync_v = {
            "label": "NOT AVAILABLE",
            "status": "unavailable",
            "score": None,
            "reason": (lipsync_result or {}).get("reason") or "Insufficient overlapping face/speech data.",
        }
    else:
        ls = lipsync_result.get("lip_sync_score")
        r = lipsync_result.get("global_correlation")
        susp_n = len(lipsync_result.get("suspicious_segments") or [])
        lag = lipsync_result.get("best_lag_seconds")
        if ls < 52 or susp_n >= 2:
            sync_v = {
                "label": "MISMATCH DETECTED",
                "status": "fake",
                "score": ls,
                "reason": f"Lip-sync {ls:.1f}% with {susp_n} suspicious interval(s) (r={r:.2f}, lag={lag:+.2f}s).",
            }
        elif ls >= 68 and susp_n == 0:
            sync_v = {
                "label": "ALIGNED (LIKELY REAL)",
                "status": "real",
                "score": ls,
                "reason": f"Consistent mouth-to-speech alignment ({ls:.1f}%, r={r:.2f}, lag={lag:+.2f}s).",
            }
        else:
            sync_v = {
                "label": "INCONCLUSIVE",
                "status": "inconclusive",
                "score": ls,
                "reason": f"Borderline alignment ({ls:.1f}%, {susp_n} flagged interval(s), r={r:.2f}).",
            }

    return {"video": video_v, "audio": audio_v, "lipsync": sync_v}


def _build_detector_matrix(
    face_result: Optional[Dict[str, Any]],
    audio_result: Optional[Dict[str, Any]],
    lipsync_result: Optional[Dict[str, Any]],
    visual_result: Optional[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    DeepFake-O-Meter inspired multi-detector consensus matrix listing every
    executed module alongside transparent status for optional neural checkpoints.
    """
    detectors: List[Dict[str, Any]] = []

    if face_result is not None:
        fr = face_result.get("face_detection_rate")
        detectors.append({
            "id": "face_mesh",
            "name": "Facial Landmark Mesh",
            "engine": face_result.get("method") or "mediapipe_face_mesh",
            "modality": "Video",
            "score": fr,
            "weight": "Supportive",
            "status": "ok" if (fr is not None and fr >= 65) else ("warn" if (fr is not None and fr >= 25) else "unavailable"),
            "finding": f"Face tracked in {face_result.get('frames_with_face', 0)}/{face_result.get('total_frames_analyzed', 0)} frames ({fr or 0:.1f}%).",
        })

    if lipsync_result is not None:
        ls = lipsync_result.get("lip_sync_score")
        susp_n = len(lipsync_result.get("suspicious_segments") or [])
        detectors.append({
            "id": "lipsync_corr",
            "name": "Lip-Sync Cross-Correlation",
            "engine": "MediaPipe MAR × Librosa RMS",
            "modality": "Multimodal",
            "score": ls,
            "weight": "Primary (45%)",
            "status": (
                "unavailable" if ls is None else ("suspicious" if (ls < 52 or susp_n >= 2) else ("ok" if (ls >= 68 and susp_n == 0) else "warn"))
            ),
            "finding": (
                f"Zero-lag r={lipsync_result.get('global_correlation', 0):.2f}, {susp_n} flagged mismatch interval(s)."
                if ls is not None
                else (lipsync_result.get("reason") or "Insufficient overlapping face/speech data.")
            ),
        })

        av = lipsync_result.get("av_sync_score")
        lag = lipsync_result.get("best_lag_seconds")
        detectors.append({
            "id": "av_lag",
            "name": "A/V Lag & Stream Drift",
            "engine": "Sliding-Window Lag Scan (±1.0 s)",
            "modality": "Multimodal",
            "score": av,
            "weight": "Primary (25%)",
            "status": "unavailable" if av is None else ("suspicious" if av < 50 else ("ok" if av >= 70 else "warn")),
            "finding": (
                f"Peak alignment offset {lag:+.2f}s (stream Δ={lipsync_result.get('duration_difference_sec', 0):.2f}s)."
                if av is not None and lag is not None
                else "Requires active overlapping audio and visible speaker."
            ),
        })

    if audio_result is not None:
        asc = audio_result.get("score")
        am = audio_result.get("metrics") or {}
        detectors.append({
            "id": "audio_dsp",
            "name": "Acoustic & Pitch Forensics",
            "engine": "Librosa (RMS · MFCC · Flux · YIN F0)",
            "modality": "Audio",
            "score": asc,
            "weight": "Secondary (15%)",
            "status": "unavailable" if asc is None else ("suspicious" if asc < 58 else ("ok" if asc >= 70 else "warn")),
            "finding": (
                f"SNR {am.get('snr_estimate_db', 'N/A')} dB, {am.get('abrupt_transitions_count', 0)} jump(s), MFCC σ={am.get('mfcc_std_mean', 'N/A')}."
                if audio_result.get("available")
                else (audio_result.get("reason") or "No usable audio stream.")
            ),
        })

    if visual_result is not None:
        vsc = visual_result.get("score")
        vm = visual_result.get("metrics") or {}
        detectors.append({
            "id": "visual_consistency",
            "name": "Frame & Sharpness Consistency",
            "engine": "OpenCV Laplacian + Jitter Tracker",
            "modality": "Video",
            "score": vsc,
            "weight": "Secondary (15%)",
            "status": "unavailable" if vsc is None else ("suspicious" if vsc < 58 else ("ok" if vsc >= 70 else "warn")),
            "finding": (
                f"{vm.get('scene_cut_count', 0)} cut(s), {vm.get('jitter_spike_count', 0)} landmark spike(s), {vm.get('sharpness_anomaly_count', 0)} blur contrast event(s)."
                if visual_result.get("available")
                else "No frames available."
            ),
        })

    # Transparent optional neural model slots (never faked!)
    detectors.append({
        "id": "syncnet_optional",
        "name": "SyncNet v2 Neural Checkpoint",
        "engine": "Optional Pretrained Model",
        "modality": "Multimodal",
        "score": None,
        "weight": "Optional",
        "status": "ok" if _check_syncnet_available() else "not_installed",
        "finding": "Checkpoint detected in backend/models/." if _check_syncnet_available() else "Not installed; using lightweight MAR×RMS cross-correlation.",
    })
    detectors.append({
        "id": "audio_antispoof_optional",
        "name": "Neural Audio Anti-Spoofing",
        "engine": "Optional Pretrained Model",
        "modality": "Audio",
        "score": None,
        "weight": "Optional",
        "status": "not_installed",
        "finding": "Not installed; using Librosa acoustic & F0 signal screening.",
    })

    return detectors


def _classify_multimodal(
    face_result: Dict[str, Any],
    audio_result: Dict[str, Any],
    lipsync_result: Dict[str, Any],
    visual_result: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Transparent rule-based forensic screening classification using ONLY
    computed module metrics. Never fabricates scores.
    """
    ls_score = lipsync_result.get("lip_sync_score")
    av_score = lipsync_result.get("av_sync_score")
    audio_score = audio_result.get("score")
    visual_score = visual_result.get("score")
    face_rate = face_result.get("face_detection_rate", 0.0)
    susp_count = len(lipsync_result.get("suspicious_segments") or [])

    reasons: List[str] = []

    if not lipsync_result.get("available") or ls_score is None:
        reasons.append("Lip-sync consistency could not be reliably scored due to missing audio, insufficient face coverage, or limited speech.")
        if audio_score is not None and audio_score < 55:
            classification = "SUSPICIOUS / POTENTIALLY MANIPULATED"
            reasons.append(f"Audio signal quality/integrity score was low ({audio_score:.1f}%).")
        elif visual_score is not None and visual_score < 55:
            classification = "SUSPICIOUS / POTENTIALLY MANIPULATED"
            reasons.append(f"Visual frame/landmark consistency score was low ({visual_score:.1f}%).")
        else:
            classification = "INCONCLUSIVE"
        summary = (
            "Screening result is INCONCLUSIVE because multimodal lip-sync evaluation could not be completed with sufficient evidence. "
            + " ".join(reasons)
        )
        return {"classification": classification, "summary": summary, "reasons": reasons}

    # Weighted composite strictly from available computed scores
    weighted_parts = [(ls_score, 0.45), (av_score if av_score is not None else ls_score, 0.25)]
    if visual_score is not None:
        weighted_parts.append((visual_score, 0.15))
    if audio_score is not None:
        weighted_parts.append((audio_score, 0.15))
    total_w = sum(w for _, w in weighted_parts)
    composite = sum(s * w for s, w in weighted_parts) / max(total_w, 1e-6)

    if ls_score < 52 or susp_count >= 2 or (av_score is not None and av_score < 50):
        classification = "SUSPICIOUS / POTENTIALLY MANIPULATED"
        if ls_score < 52:
            reasons.append(f"Low lip-sync consistency score ({ls_score:.1f}%).")
        if susp_count >= 1:
            reasons.append(f"Detected {susp_count} potentially mismatched audio-video segment(s).")
        if av_score is not None and av_score < 50:
            reasons.append(f"Audio-video synchronization score dropped to {av_score:.1f}%.")
        summary = (
            f"Automated screening flagged this media as SUSPICIOUS / POTENTIALLY MANIPULATED "
            f"(composite indicator {composite:.1f}%). " + " ".join(reasons) +
            " Remember: benign editing, dubbing, or latency can also trigger these indicators."
        )
    elif ls_score >= 68 and susp_count == 0 and (visual_score is None or visual_score >= 65) and (audio_score is None or audio_score >= 60):
        classification = "LIKELY AUTHENTIC"
        reasons.append(f"Consistent lip-sync score ({ls_score:.1f}%) with zero suspicious mismatch segments.")
        if face_rate >= 75:
            reasons.append(f"Strong facial tracking coverage ({face_rate:.1f}%).")
        summary = (
            f"Automated screening indicates LIKELY AUTHENTIC based on available cues "
            f"(composite indicator {composite:.1f}%). " + " ".join(reasons) +
            " Note: Consistent synchronization is not definitive proof of authenticity."
        )
    else:
        classification = "INCONCLUSIVE"
        reasons.append(f"Mixed or borderline indicators observed (lip-sync {ls_score:.1f}%, {susp_count} suspicious segment(s)).")
        summary = (
            f"Screening result is INCONCLUSIVE (composite indicator {composite:.1f}%). "
            + " ".join(reasons) +
            " Additional manual verification is recommended."
        )

    return {
        "classification": classification,
        "composite_indicator": round(float(composite), 1),
        "summary": summary,
        "reasons": reasons,
    }


def _save_upload_to_temp(upload: UploadFile, temp_dir: str) -> str:
    ext = Path(upload.filename or "upload.mp4").suffix.lower() or ".mp4"
    dst = os.path.join(temp_dir, f"input{ext}")
    total = 0
    with open(dst, "wb") as out:
        while True:
            chunk = upload.file.read(1024 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                raise ValueError(f"Uploaded file exceeds maximum allowed size ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")
            out.write(chunk)
    if total == 0:
        raise ValueError("Uploaded file is empty.")
    return dst


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    ffmpeg_exe = get_ffmpeg_executable()
    mp_ok = False
    mp_mode = "unavailable"
    try:
        import mediapipe as mp
        if hasattr(mp, "solutions") and hasattr(mp.solutions, "face_mesh"):
            mp_ok = True
            mp_mode = "mediapipe.solutions.face_mesh"
        else:
            mp_mode = "mediapipe installed (no solutions.face_mesh)"
    except Exception:
        pass

    return {
        "status": "ok",
        "service": "DEEPTRACE AI",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "capabilities": {
            "ffmpeg_available": bool(ffmpeg_exe),
            "ffmpeg_source": ffmpeg_exe or "missing",
            "mediapipe_face_mesh": mp_ok,
            "mediapipe_mode": mp_mode,
            "opencv_version": cv2.__version__,
            "syncnet_available": _check_syncnet_available(),
            "audio_antispoof_model_available": False,
        },
    }


@app.post("/api/analyze-video")
def api_analyze_video(file: UploadFile = File(...)) -> Dict[str, Any]:
    filename = file.filename or "uploaded_video.mp4"
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported video format '{ext}'. Supported formats: MP4, MOV, AVI, WebM.",
        )

    analysis_id = str(uuid.uuid4())
    temp_dir = tempfile.mkdtemp(prefix="deeptrace_")
    shot_dir = str(SCREENSHOTS_DIR / analysis_id)

    try:
        video_path = _save_upload_to_temp(file, temp_dir)
        file_size = os.path.getsize(video_path)
        validate_video_file(filename, file_size)

        # 1. Extract sampled frames & metadata via OpenCV / FFmpeg
        frames_bgr, timestamps, meta = extract_sampled_frames(video_path, target_fps=10.0, max_frames=240, max_width=640)
        if not frames_bgr:
            raise HTTPException(status_code=422, detail="Could not decode any video frames from the uploaded file.")

        # 2. Extract audio track via FFmpeg
        wav_path = os.path.join(temp_dir, "extracted_audio.wav")
        audio_extract = extract_audio_from_video(video_path, wav_path, sample_rate=16000)
        meta["audio_duration"] = audio_extract.get("audio_duration")
        meta["audio_extracted"] = audio_extract.get("extracted", False)

        # 3. Run facial landmark detection (MediaPipe Face Mesh)
        face_raw = analyze_faces_in_frames(frames_bgr, timestamps)

        # 4. Run audio analysis (Librosa)
        os.makedirs(shot_dir, exist_ok=True)
        spec_save = os.path.join(shot_dir, "spectrogram.png")
        if audio_extract.get("extracted"):
            audio_raw = analyze_audio(wav_path, sample_rate=16000, spectrogram_save_path=spec_save)
        else:
            audio_raw = {
                "available": False,
                "reason": audio_extract.get("reason") or "No audio track found.",
                "score": None,
                "summary": "No audio stream was available to analyze.",
                "anomalies": [],
                "timeline": {"waveform": [], "energy": []},
            }

        # 5. Run lip-sync detection & A/V synchronization analysis
        lipsync_res = detect_lipsync(face_raw, audio_raw, timestamps)

        # 6. Run visual frame consistency analysis & generate annotated keyframes
        visual_res = analyze_visuals(
            frames_bgr, timestamps, face_raw, lipsync_result=lipsync_res, screenshots_dir=shot_dir
        )

        assessment = _classify_multimodal(face_raw, audio_raw, lipsync_res, visual_res)
        media_verdicts = _assess_media_verdicts(face_raw, audio_raw, lipsync_res, visual_res)
        detectors = _build_detector_matrix(face_raw, audio_raw, lipsync_res, visual_res)

        created_at = datetime.now(timezone.utc).isoformat()
        payload = {
            "id": analysis_id,
            "filename": filename,
            "analysis_type": "video",
            "created_at": created_at,
            "metadata": meta,
            "overall_classification": assessment["classification"],
            "overall_summary": assessment["summary"],
            "composite_indicator": assessment.get("composite_indicator"),
            "assessment_reasons": assessment.get("reasons", []),
            "media_verdicts": media_verdicts,
            "detectors": detectors,
            "face_analysis": _strip_internal(face_raw),
            "audio_analysis": _strip_internal(audio_raw),
            "lipsync_analysis": _strip_internal(lipsync_res),
            "visual_analysis": _strip_internal(visual_res),
            "disclaimer": (
                "This analysis provides automated multimedia forensic screening indicators. "
                "Results are not definitive proof of authenticity or manipulation and should be interpreted with additional verification."
            ),
        }

        save_analysis({
            "id": analysis_id,
            "filename": filename,
            "analysis_type": "video",
            "created_at": created_at,
            "duration": meta.get("duration"),
            "file_size": file_size,
            "overall_classification": assessment["classification"],
            "lip_sync_score": lipsync_res.get("lip_sync_score"),
            "av_sync_score": lipsync_res.get("av_sync_score"),
            "audio_score": audio_raw.get("score"),
            "visual_score": visual_res.get("score"),
            "face_detection_rate": face_raw.get("face_detection_rate"),
            "summary": assessment["summary"],
            "result_json": payload,
            "screenshots_dir": shot_dir,
        })

        return payload

    except HTTPException:
        shutil.rmtree(shot_dir, ignore_errors=True)
        raise
    except ValueError as exc:
        shutil.rmtree(shot_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        shutil.rmtree(shot_dir, ignore_errors=True)
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


@app.post("/api/analyze-audio")
def api_analyze_audio(file: UploadFile = File(...)) -> Dict[str, Any]:
    filename = file.filename or "audio.wav"
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_AUDIO_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported audio/media format '{ext}'.")

    analysis_id = str(uuid.uuid4())
    temp_dir = tempfile.mkdtemp(prefix="deeptrace_audio_")
    shot_dir = str(SCREENSHOTS_DIR / analysis_id)

    try:
        input_path = _save_upload_to_temp(file, temp_dir)
        file_size = os.path.getsize(input_path)
        wav_path = input_path

        # Convert non-wav files or videos to mono 16kHz wav using FFmpeg when possible
        if ext != ".wav":
            converted = os.path.join(temp_dir, "audio.wav")
            res = extract_audio_from_video(input_path, converted, sample_rate=16000)
            if res.get("extracted"):
                wav_path = converted

        os.makedirs(shot_dir, exist_ok=True)
        spec_save = os.path.join(shot_dir, "spectrogram.png")
        audio_raw = analyze_audio(wav_path, sample_rate=16000, spectrogram_save_path=spec_save)
        if not audio_raw.get("available"):
            raise HTTPException(status_code=422, detail=audio_raw.get("reason") or "Unable to analyze audio.")

        clean_audio = _strip_internal(audio_raw)
        score = clean_audio.get("score")
        if score is None:
            classification = "INCONCLUSIVE"
        elif score < 55:
            classification = "SUSPICIOUS / POTENTIALLY MANIPULATED"
        elif score >= 72:
            classification = "LIKELY AUTHENTIC"
        else:
            classification = "INCONCLUSIVE"

        created_at = datetime.now(timezone.utc).isoformat()
        media_verdicts = _assess_media_verdicts(None, clean_audio, None, None)
        detectors = _build_detector_matrix(None, clean_audio, None, None)
        payload = {
            "id": analysis_id,
            "filename": filename,
            "analysis_type": "audio",
            "created_at": created_at,
            "metadata": {
                "file_size": file_size,
                "file_sha256": compute_file_sha256(input_path),
                "duration": clean_audio.get("duration"),
                "sample_rate": clean_audio.get("sample_rate"),
            },
            "overall_classification": classification,
            "overall_summary": clean_audio.get("summary", ""),
            "media_verdicts": media_verdicts,
            "detectors": detectors,
            "audio_analysis": clean_audio,
            "disclaimer": "Waveform and spectral characteristics alone cannot prove synthetic speech or authenticity.",
        }

        save_analysis({
            "id": analysis_id,
            "filename": filename,
            "analysis_type": "audio",
            "created_at": created_at,
            "duration": clean_audio.get("duration"),
            "file_size": file_size,
            "overall_classification": classification,
            "lip_sync_score": None,
            "av_sync_score": None,
            "audio_score": score,
            "visual_score": None,
            "face_detection_rate": None,
            "summary": clean_audio.get("summary", ""),
            "result_json": payload,
            "screenshots_dir": shot_dir,
        })
        return payload
    except HTTPException:
        shutil.rmtree(shot_dir, ignore_errors=True)
        raise
    except Exception as exc:
        shutil.rmtree(shot_dir, ignore_errors=True)
        raise HTTPException(status_code=500, detail=f"Audio analysis failed: {exc}")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


@app.post("/api/detect-lipsync")
def api_detect_lipsync(file: UploadFile = File(...)) -> Dict[str, Any]:
    filename = file.filename or "video.mp4"
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_VIDEO_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported video format '{ext}'. Supported: MP4, MOV, AVI, WebM.")

    temp_dir = tempfile.mkdtemp(prefix="deeptrace_ls_")
    try:
        video_path = _save_upload_to_temp(file, temp_dir)
        frames_bgr, timestamps, meta = extract_sampled_frames(video_path, target_fps=10.0, max_frames=220, max_width=640)
        wav_path = os.path.join(temp_dir, "audio.wav")
        audio_extract = extract_audio_from_video(video_path, wav_path, sample_rate=16000)

        face_raw = analyze_faces_in_frames(frames_bgr, timestamps)
        if audio_extract.get("extracted"):
            audio_raw = analyze_audio(wav_path, sample_rate=16000)
        else:
            audio_raw = {"available": False, "reason": audio_extract.get("reason") or "No audio track detected.", "score": None}

        lipsync_res = detect_lipsync(face_raw, audio_raw, timestamps)
        return {
            "filename": filename,
            "metadata": meta,
            "face_detection_rate": face_raw.get("face_detection_rate"),
            "lipsync_analysis": _strip_internal(lipsync_res),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lip-sync detection failed: {exc}")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


@app.post("/api/analyze-live-frame")
def api_analyze_live_frame(file: UploadFile = File(...)) -> Dict[str, Any]:
    """Optional real-time MediaPipe Face Mesh frame endpoint for Live Detection."""
    try:
        raw_bytes = file.file.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Empty frame payload.")
        arr = np.frombuffer(raw_bytes, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            raise HTTPException(status_code=400, detail="Could not decode image frame.")
        return analyze_single_frame_for_live(frame)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/history")
def api_get_history() -> Dict[str, Any]:
    analyses = get_all_analyses(limit=100)
    stats = get_dashboard_stats()
    return {
        "stats": stats,
        "analyses": analyses,
    }


@app.get("/api/history/{analysis_id}")
def api_get_history_item(analysis_id: str) -> Dict[str, Any]:
    record = get_analysis_by_id(analysis_id)
    if not record:
        raise HTTPException(status_code=404, detail="Analysis record not found.")
    return record["result"] if record.get("result") else record


@app.delete("/api/history/{analysis_id}")
def api_delete_history_item(analysis_id: str) -> Dict[str, Any]:
    ok = delete_analysis(analysis_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Analysis record not found.")
    return {"deleted": True, "id": analysis_id}


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEMO_VIDEOS_DIR = PROJECT_ROOT / "demo_videos"
DEMO_AUDIOS_DIR = PROJECT_ROOT / "demo_audios"

DEMO_DESCRIPTIONS = {
    "01_authentic_synced.mp4": "Original naturally synced speaker clip (baseline).",
    "02_desync_delayed_audio.mp4": "Audio delayed +0.85 s to test lag detection.",
    "03_replaced_audio_mismatch.mp4": "Audio swapped with a different speech track.",
    "04_muted_no_audio.mp4": "Audio stripped to verify NOT AVAILABLE handling.",
    "05_spliced_audio_glitches.mp4": "Delayed, muted cutouts, and clipped burst.",
    "01_clean_speech.wav": "Clean 16 kHz mono baseline speech.",
    "02_noisy_low_snr.wav": "Speech mixed with pink background noise.",
    "03_spliced_clipped_glitches.wav": "Muted cutouts with clipped gain burst.",
    "sample_audio_only.wav": "Full sample speech track.",
}


class SaveLiveSessionRequest(BaseModel):
    session_name: str = Field(default="Live Monitor Session", max_length=120)
    duration: Optional[float] = None
    verdict: str = "INCONCLUSIVE"
    composite_score: Optional[float] = None
    lip_sync_score: Optional[float] = None
    correlation: Optional[float] = None
    face_detected: bool = False
    voice_stats: Dict[str, Any] = Field(default_factory=dict)
    style_stats: Dict[str, Any] = Field(default_factory=dict)
    transcript_entries: List[Dict[str, Any]] = Field(default_factory=list)
    timeline: List[Dict[str, Any]] = Field(default_factory=list)
    reasons: List[str] = Field(default_factory=list)


def _run_video_analysis_pipeline(video_path: str, filename: str, analysis_id: str, temp_dir: str, shot_dir: str) -> Dict[str, Any]:
    file_size = os.path.getsize(video_path)
    validate_video_file(filename, file_size)

    frames_bgr, timestamps, meta = extract_sampled_frames(video_path, target_fps=10.0, max_frames=240, max_width=640)
    if not frames_bgr:
        raise HTTPException(status_code=422, detail="Could not decode any video frames from the uploaded file.")

    wav_path = os.path.join(temp_dir, "extracted_audio.wav")
    audio_extract = extract_audio_from_video(video_path, wav_path, sample_rate=16000)
    meta["audio_duration"] = audio_extract.get("audio_duration")
    meta["audio_extracted"] = audio_extract.get("extracted", False)

    face_raw = analyze_faces_in_frames(frames_bgr, timestamps)

    os.makedirs(shot_dir, exist_ok=True)
    spec_save = os.path.join(shot_dir, "spectrogram.png")
    if audio_extract.get("extracted"):
        audio_raw = analyze_audio(wav_path, sample_rate=16000, spectrogram_save_path=spec_save)
    else:
        audio_raw = {
            "available": False,
            "reason": audio_extract.get("reason") or "No audio track found.",
            "score": None,
            "summary": "No audio stream was available to analyze.",
            "anomalies": [],
            "timeline": {"waveform": [], "energy": []},
        }

    lipsync_res = detect_lipsync(face_raw, audio_raw, timestamps)
    visual_res = analyze_visuals(
        frames_bgr, timestamps, face_raw, lipsync_result=lipsync_res, screenshots_dir=shot_dir
    )
    assessment = _classify_multimodal(face_raw, audio_raw, lipsync_res, visual_res)
    media_verdicts = _assess_media_verdicts(face_raw, audio_raw, lipsync_res, visual_res)
    detectors = _build_detector_matrix(face_raw, audio_raw, lipsync_res, visual_res)

    created_at = datetime.now(timezone.utc).isoformat()
    payload = {
        "id": analysis_id,
        "filename": filename,
        "analysis_type": "video",
        "created_at": created_at,
        "metadata": meta,
        "overall_classification": assessment["classification"],
        "overall_summary": assessment["summary"],
        "composite_indicator": assessment.get("composite_indicator"),
        "assessment_reasons": assessment.get("reasons", []),
        "media_verdicts": media_verdicts,
        "detectors": detectors,
        "face_analysis": _strip_internal(face_raw),
        "audio_analysis": _strip_internal(audio_raw),
        "lipsync_analysis": _strip_internal(lipsync_res),
        "visual_analysis": _strip_internal(visual_res),
        "disclaimer": (
            "This analysis provides automated multimedia forensic screening indicators. "
            "Results are not definitive proof of authenticity or manipulation and should be interpreted with additional verification."
        ),
    }

    save_analysis({
        "id": analysis_id,
        "filename": filename,
        "analysis_type": "video",
        "created_at": created_at,
        "duration": meta.get("duration"),
        "file_size": file_size,
        "overall_classification": assessment["classification"],
        "lip_sync_score": lipsync_res.get("lip_sync_score"),
        "av_sync_score": lipsync_res.get("av_sync_score"),
        "audio_score": audio_raw.get("score"),
        "visual_score": visual_res.get("score"),
        "face_detection_rate": face_raw.get("face_detection_rate"),
        "summary": assessment["summary"],
        "result_json": payload,
        "screenshots_dir": shot_dir,
    })
    return payload


@app.get("/api/demo-files")
def api_list_demo_files() -> Dict[str, Any]:
    videos = []
    if DEMO_VIDEOS_DIR.is_dir():
        for p in sorted(DEMO_VIDEOS_DIR.iterdir()):
            if p.is_file() and p.suffix.lower() in SUPPORTED_VIDEO_EXTENSIONS:
                videos.append({
                    "name": p.name,
                    "kind": "video",
                    "size": p.stat().st_size,
                    "description": DEMO_DESCRIPTIONS.get(p.name, "Built-in demo video clip."),
                })
    audios = []
    if DEMO_AUDIOS_DIR.is_dir():
        for p in sorted(DEMO_AUDIOS_DIR.iterdir()):
            if p.is_file() and p.suffix.lower() in SUPPORTED_AUDIO_EXTENSIONS:
                audios.append({
                    "name": p.name,
                    "kind": "audio",
                    "size": p.stat().st_size,
                    "description": DEMO_DESCRIPTIONS.get(p.name, "Built-in demo audio clip."),
                })
    return {"videos": videos, "audios": audios}


@app.post("/api/analyze-demo/{kind}/{filename}")
def api_analyze_demo(kind: str, filename: str) -> Dict[str, Any]:
    # Strict filename-only guard against path traversal
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid demo filename.")

    if kind == "video":
        target = (DEMO_VIDEOS_DIR / filename).resolve()
        if not str(target).startswith(str(DEMO_VIDEOS_DIR.resolve())) or not target.is_file():
            raise HTTPException(status_code=404, detail="Demo video not found.")
        analysis_id = str(uuid.uuid4())
        temp_dir = tempfile.mkdtemp(prefix="deeptrace_demo_")
        shot_dir = str(SCREENSHOTS_DIR / analysis_id)
        try:
            return _run_video_analysis_pipeline(str(target), filename, analysis_id, temp_dir, shot_dir)
        except HTTPException:
            shutil.rmtree(shot_dir, ignore_errors=True)
            raise
        except Exception as exc:
            shutil.rmtree(shot_dir, ignore_errors=True)
            raise HTTPException(status_code=500, detail=f"Demo analysis failed: {exc}")
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    if kind == "audio":
        target = (DEMO_AUDIOS_DIR / filename).resolve()
        if not str(target).startswith(str(DEMO_AUDIOS_DIR.resolve())) or not target.is_file():
            raise HTTPException(status_code=404, detail="Demo audio not found.")
        analysis_id = str(uuid.uuid4())
        shot_dir = str(SCREENSHOTS_DIR / analysis_id)
        try:
            os.makedirs(shot_dir, exist_ok=True)
            spec_save = os.path.join(shot_dir, "spectrogram.png")
            audio_raw = analyze_audio(str(target), sample_rate=16000, spectrogram_save_path=spec_save)
            if not audio_raw.get("available"):
                raise HTTPException(status_code=422, detail=audio_raw.get("reason") or "Unable to analyze audio.")
            clean_audio = _strip_internal(audio_raw)
            score = clean_audio.get("score")
            if score is None:
                classification = "INCONCLUSIVE"
            elif score < 55:
                classification = "SUSPICIOUS / POTENTIALLY MANIPULATED"
            elif score >= 72:
                classification = "LIKELY AUTHENTIC"
            else:
                classification = "INCONCLUSIVE"
            created_at = datetime.now(timezone.utc).isoformat()
            media_verdicts = _assess_media_verdicts(None, clean_audio, None, None)
            detectors = _build_detector_matrix(None, clean_audio, None, None)
            payload = {
                "id": analysis_id,
                "filename": filename,
                "analysis_type": "audio",
                "created_at": created_at,
                "metadata": {
                    "file_size": target.stat().st_size,
                    "file_sha256": compute_file_sha256(str(target)),
                    "duration": clean_audio.get("duration"),
                    "sample_rate": clean_audio.get("sample_rate"),
                },
                "overall_classification": classification,
                "overall_summary": clean_audio.get("summary", ""),
                "media_verdicts": media_verdicts,
                "detectors": detectors,
                "audio_analysis": clean_audio,
                "disclaimer": "Waveform and spectral characteristics alone cannot prove synthetic speech or authenticity.",
            }
            save_analysis({
                "id": analysis_id,
                "filename": filename,
                "analysis_type": "audio",
                "created_at": created_at,
                "duration": clean_audio.get("duration"),
                "file_size": target.stat().st_size,
                "overall_classification": classification,
                "lip_sync_score": None,
                "av_sync_score": None,
                "audio_score": score,
                "visual_score": None,
                "face_detection_rate": None,
                "summary": clean_audio.get("summary", ""),
                "result_json": payload,
                "screenshots_dir": shot_dir,
            })
            return payload
        except HTTPException:
            shutil.rmtree(shot_dir, ignore_errors=True)
            raise
        except Exception as exc:
            shutil.rmtree(shot_dir, ignore_errors=True)
            raise HTTPException(status_code=500, detail=f"Demo audio analysis failed: {exc}")

    raise HTTPException(status_code=400, detail="Kind must be 'video' or 'audio'.")


@app.post("/api/save-live-session")
def api_save_live_session(req: SaveLiveSessionRequest) -> Dict[str, Any]:
    analysis_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    verdict = req.verdict
    if verdict not in ("LIKELY AUTHENTIC", "SUSPICIOUS / POTENTIALLY MANIPULATED", "INCONCLUSIVE"):
        verdict = "SUSPICIOUS / POTENTIALLY MANIPULATED" if "SUSPICIOUS" in verdict else "INCONCLUSIVE"

    summary = " ".join(req.reasons) if req.reasons else (
        f"Live Monitor session captured {req.style_stats.get('wordCount', 0)} word(s) "
        f"and {req.style_stats.get('sentenceCount', 0)} sentence(s)."
    )

    payload = {
        "id": analysis_id,
        "filename": req.session_name.strip() or "Live Monitor Session",
        "analysis_type": "live",
        "created_at": created_at,
        "metadata": {
            "duration": round(float(req.duration or 0.0), 2),
            "resolution": "Live Webcam",
            "audio_codec": "Web Audio API",
            "file_size": 0,
        },
        "overall_classification": verdict,
        "overall_summary": summary,
        "composite_indicator": req.composite_score,
        "assessment_reasons": req.reasons,
        "face_analysis": {
            "available": True,
            "method": "mediapipe_face_mesh_live",
            "face_detected": req.face_detected,
            "face_detection_rate": 100.0 if req.face_detected else 0.0,
            "frames_with_face": 1 if req.face_detected else 0,
            "total_frames_analyzed": 1,
        },
        "audio_analysis": {
            "available": req.voice_stats.get("score") is not None,
            "method": "web_audio_fft_live_v1",
            "score": req.voice_stats.get("score"),
            "metrics": req.voice_stats,
            "summary": req.voice_stats.get("label", "Live microphone FFT screening."),
        },
        "lipsync_analysis": {
            "available": req.lip_sync_score is not None,
            "method": "live_rolling_correlation_v1",
            "lip_sync_score": req.lip_sync_score,
            "av_sync_score": req.lip_sync_score,
            "global_correlation": req.correlation,
            "timeline": [
                {"t": i, "mouth": p.get("mouth", 0), "audio": p.get("audio", 0)}
                for i, p in enumerate(req.timeline[-60:])
            ],
            "explanation": summary,
        },
        "visual_analysis": {
            "available": False,
            "score": None,
            "anomalies": [],
            "keyframes": [],
            "summary": "Offline frame-by-frame visual inspection is only executed for uploaded video files.",
        },
        "style_stats": req.style_stats,
        "transcript_entries": req.transcript_entries,
        "disclaimer": (
            "This report captures live screening indicators (rolling lip-sync, FFT voice dynamics, "
            "and linguistic phrasing heuristics). Results are not definitive proof of authenticity or manipulation."
        ),
    }

    save_analysis({
        "id": analysis_id,
        "filename": payload["filename"],
        "analysis_type": "live",
        "created_at": created_at,
        "duration": payload["metadata"]["duration"],
        "file_size": 0,
        "overall_classification": verdict,
        "lip_sync_score": req.lip_sync_score,
        "av_sync_score": req.lip_sync_score,
        "audio_score": req.voice_stats.get("score"),
        "visual_score": None,
        "face_detection_rate": 100.0 if req.face_detected else 0.0,
        "summary": summary,
        "result_json": payload,
        "screenshots_dir": None,
    })
    return payload


@app.get("/api/report/{analysis_id}")
def api_download_report(analysis_id: str) -> Response:
    record = get_analysis_by_id(analysis_id)
    if not record:
        raise HTTPException(status_code=404, detail="Analysis record not found.")
    try:
        pdf_bytes = generate_pdf_report(record)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate PDF report: {exc}")

    safe_name = Path(record.get("filename", "analysis")).stem.replace(" ", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="DeepTrace_Report_{safe_name}.pdf"',
        },
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
