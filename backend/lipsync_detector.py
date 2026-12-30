import os
from typing import Any, Dict, List, Optional

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.stats import pearsonr

from video_processor import format_timestamp


def _normalize_01(arr: np.ndarray) -> np.ndarray:
    arr = np.asarray(arr, dtype=float)
    if arr.size == 0:
        return arr
    lo = float(np.percentile(arr, 5))
    hi = float(np.percentile(arr, 95))
    if hi - lo < 1e-6:
        lo = float(np.min(arr))
        hi = float(np.max(arr))
    if hi - lo < 1e-6:
        return np.zeros_like(arr)
    return np.clip((arr - lo) / (hi - lo), 0.0, 1.0)


def _safe_pearson(a: np.ndarray, b: np.ndarray) -> float:
    if len(a) < 4 or np.std(a) < 1e-6 or np.std(b) < 1e-6:
        return 0.0
    val, _ = pearsonr(a, b)
    if np.isnan(val) or np.isinf(val):
        return 0.0
    return float(np.clip(val, -1.0, 1.0))


def _check_syncnet_available() -> bool:
    model_path = os.path.join(os.path.dirname(__file__), "models", "syncnet_v2.model")
    return os.path.isfile(model_path)


def detect_lipsync(
    face_result: Dict[str, Any],
    audio_result: Dict[str, Any],
    video_timestamps: List[float],
) -> Dict[str, Any]:
    """
    Compares MediaPipe mouth opening/closing dynamics (MAR) with Librosa audio
    energy & speech activity using global cross-correlation and sliding-window
    time-series analysis.

    Returns NOT AVAILABLE (available=False, scores=None) honestly when audio,
    faces, or sufficient overlapping speech are missing.
    """
    syncnet_available = _check_syncnet_available()

    if not audio_result or not audio_result.get("available"):
        return {
            "available": False,
            "method": "signal_correlation_v1",
            "syncnet_available": syncnet_available,
            "reason": audio_result.get("reason") if audio_result else "No audio track available for lip-sync analysis.",
            "lip_sync_score": None,
            "av_sync_score": None,
            "global_correlation": None,
            "best_lag_seconds": None,
            "best_lag_correlation": None,
            "segments": [],
            "suspicious_segments": [],
            "timeline": [],
            "explanation": "Lip-sync analysis could not be performed because no usable audio track was extracted.",
            "limitation": "Synchronization mismatch can also occur due to dubbing, editing, network latency, background audio, or recording conditions.",
        }

    if not face_result or not face_result.get("available") or face_result.get("face_detection_rate", 0.0) < 15.0:
        rate = face_result.get("face_detection_rate", 0.0) if face_result else 0.0
        return {
            "available": False,
            "method": "signal_correlation_v1",
            "syncnet_available": syncnet_available,
            "reason": f"Insufficient face detection coverage ({rate:.1f}% of frames) for reliable lip-sync analysis.",
            "lip_sync_score": None,
            "av_sync_score": None,
            "global_correlation": None,
            "best_lag_seconds": None,
            "best_lag_correlation": None,
            "segments": [],
            "suspicious_segments": [],
            "timeline": [],
            "explanation": "A speaker's face was not consistently visible in enough frames to correlate mouth movement with audio activity.",
            "limitation": "Synchronization mismatch can also occur due to dubbing, editing, network latency, background audio, or recording conditions.",
        }

    face_internal = face_result.get("_internal", {})
    audio_internal = audio_result.get("_internal", {})
    mar_raw = face_internal.get("mar_values", [])
    a_times = audio_internal.get("times", np.array([]))
    a_rms = audio_internal.get("rms_norm", np.array([]))
    a_vad = audio_internal.get("speech_mask", np.array([]))
    audio_dur = float(audio_internal.get("duration", 0.0))

    if len(video_timestamps) < 6 or len(a_times) < 10:
        return {
            "available": False,
            "method": "signal_correlation_v1",
            "syncnet_available": syncnet_available,
            "reason": "Video or audio duration is too short for synchronization correlation.",
            "lip_sync_score": None,
            "av_sync_score": None,
            "global_correlation": None,
            "best_lag_seconds": None,
            "best_lag_correlation": None,
            "segments": [],
            "suspicious_segments": [],
            "timeline": [],
            "explanation": "Need at least ~1 second of overlapping audio and video frames to evaluate lip synchronization.",
            "limitation": "Synchronization mismatch can also occur due to dubbing, editing, network latency, background audio, or recording conditions.",
        }

    v_times = np.asarray(video_timestamps, dtype=float)
    face_valid_mask = np.array([m is not None for m in mar_raw], dtype=bool)
    if np.sum(face_valid_mask) < 5:
        return {
            "available": False,
            "method": "signal_correlation_v1",
            "syncnet_available": syncnet_available,
            "reason": "Too few frames with detected facial landmarks.",
            "lip_sync_score": None,
            "av_sync_score": None,
            "global_correlation": None,
            "best_lag_seconds": None,
            "best_lag_correlation": None,
            "segments": [],
            "suspicious_segments": [],
            "timeline": [],
            "explanation": "Insufficient facial landmark observations to measure mouth movement over time.",
            "limitation": "Synchronization mismatch can also occur due to dubbing, editing, network latency, background audio, or recording conditions.",
        }

    # Build a common 10 Hz uniform timeline across the overlapping duration
    video_dur = float(v_times[-1])
    overlap_dur = min(video_dur, audio_dur)
    grid_hz = 10.0
    if overlap_dur < 1.0:
        return {
            "available": False,
            "method": "signal_correlation_v1",
            "syncnet_available": syncnet_available,
            "reason": "Overlapping audio/video duration is under 1.0 second.",
            "lip_sync_score": None,
            "av_sync_score": None,
            "global_correlation": None,
            "best_lag_seconds": None,
            "best_lag_correlation": None,
            "segments": [],
            "suspicious_segments": [],
            "timeline": [],
            "explanation": "Video and audio overlap is too brief for reliable correlation analysis.",
            "limitation": "Synchronization mismatch can also occur due to dubbing, editing, network latency, background audio, or recording conditions.",
        }

    grid_t = np.arange(0.0, overlap_dur + 1e-6, 1.0 / grid_hz)
    valid_v_t = v_times[face_valid_mask]
    valid_mar = np.array([float(mar_raw[i]) for i in range(len(mar_raw)) if face_valid_mask[i]], dtype=float)

    # Interpolate mouth opening & face presence onto common grid
    mar_interp = np.interp(grid_t, valid_v_t, valid_mar)
    face_present_grid = np.interp(grid_t, v_times, face_valid_mask.astype(float)) >= 0.5

    # Interpolate audio RMS energy & speech activity mask onto common grid
    rms_interp = np.interp(grid_t, a_times, a_rms)
    vad_interp = np.interp(grid_t, a_times, a_vad.astype(float)) >= 0.4

    # Smooth both curves lightly to align syllable-rate modulation
    mar_smooth = gaussian_filter1d(mar_interp, sigma=0.9)
    rms_smooth = gaussian_filter1d(rms_interp, sigma=0.9)

    # Compute normalized mouth activity (level + velocity emphasis captures opening/closing pulses)
    mar_norm = _normalize_01(mar_smooth)
    mar_vel = _normalize_01(np.abs(np.gradient(mar_smooth)))
    mouth_activity = np.clip(0.6 * mar_norm + 0.4 * mar_vel, 0.0, 1.0)
    # Zero out mouth activity where no face is detected
    mouth_activity_masked = np.where(face_present_grid, mouth_activity, 0.0)

    audio_activity = _normalize_01(rms_smooth)
    audio_vel = _normalize_01(np.abs(np.gradient(rms_smooth)))
    audio_energy_comb = np.clip(0.7 * audio_activity + 0.3 * audio_vel, 0.0, 1.0)

    # Evaluate duration mismatch between audio & video streams
    duration_diff = round(abs(video_dur - audio_dur), 3)

    # Global zero-lag and lagged cross-correlation (lags up to +/- 1.0s)
    active_face_idx = np.where(face_present_grid)[0]
    m_global = mouth_activity_masked[active_face_idx]
    a_global = audio_energy_comb[active_face_idx]
    zero_lag_corr = _safe_pearson(m_global, a_global)
    level_corr = _safe_pearson(mar_norm[active_face_idx], audio_activity[active_face_idx])
    vel_corr = _safe_pearson(mar_vel[active_face_idx], audio_vel[active_face_idx])

    max_lag_steps = min(int(1.0 * grid_hz), max(1, len(grid_t) // 4))
    best_lag_steps = 0
    best_lag_corr = zero_lag_corr
    lag_curve: List[Dict[str, float]] = []

    for lag in range(-max_lag_steps, max_lag_steps + 1):
        if lag == 0:
            c = _safe_pearson(mouth_activity_masked, audio_energy_comb)
        elif lag > 0:
            # Mouth lags behind audio (audio leads by lag/grid_hz seconds)
            c = _safe_pearson(mouth_activity_masked[lag:], audio_energy_comb[:-lag])
        else:
            k = -lag
            c = _safe_pearson(mouth_activity_masked[:-k], audio_energy_comb[k:])
        lag_curve.append({"lag_sec": round(lag / grid_hz, 2), "correlation": round(c, 3)})
        if c > best_lag_corr:
            best_lag_corr = c
            best_lag_steps = lag

    best_lag_sec = round(best_lag_steps / grid_hz, 2)

    # Check if there is actually meaningful speech activity in the clip
    speech_fraction = float(np.mean(vad_interp & face_present_grid))
    has_enough_speech = speech_fraction >= 0.08 and (np.sum(vad_interp) / grid_hz) >= 0.5

    # Sliding window analysis (2.0s window, 0.5s stride) -> per-bin status
    win_len = min(len(grid_t), int(2.0 * grid_hz))
    stride = max(1, int(0.5 * grid_hz))
    bin_states: List[str] = ["no_speech"] * len(grid_t)
    bin_corrs: List[float] = [0.0] * len(grid_t)
    bin_counts: List[int] = [0] * len(grid_t)
    bin_mismatch_score: List[float] = [0.0] * len(grid_t)

    window_metrics: List[Dict[str, Any]] = []
    for start in range(0, max(1, len(grid_t) - win_len + 1), stride):
        end = min(len(grid_t), start + win_len)
        f_cov = float(np.mean(face_present_grid[start:end]))
        s_cov = float(np.mean(vad_interp[start:end]))
        m_win = mouth_activity_masked[start:end]
        a_win = audio_energy_comb[start:end]
        m_raw_win = mar_interp[start:end]
        m_std = float(np.std(m_raw_win))
        m_mean = float(np.mean(m_win))
        a_mean = float(np.mean(a_win))
        corr = _safe_pearson(m_win, a_win)

        # Heuristic mismatch triggers (transparent & explainable):
        # 1) Active speech while mouth barely moves
        speech_but_static_mouth = (s_cov >= 0.35 and a_mean >= 0.30 and m_std < 0.012 and m_mean < 0.22)
        # 2) Strong mouth motion during sustained silence
        mouth_moving_during_silence = (s_cov <= 0.12 and a_mean < 0.14 and m_std > 0.032 and m_mean > 0.42)
        # 3) Negative / absent correlation during clearly active speech
        desync_corr = (s_cov >= 0.30 and a_mean >= 0.25 and corr < 0.05)

        mismatch = 0.0
        if f_cov < 0.35:
            state = "no_face"
        elif s_cov < 0.15 and not mouth_moving_during_silence:
            state = "no_speech"
        elif speech_but_static_mouth:
            state = "suspicious"
            mismatch = 0.85
        elif mouth_moving_during_silence:
            state = "suspicious"
            mismatch = 0.78
        elif desync_corr:
            state = "suspicious"
            mismatch = min(0.95, 0.55 + max(0.0, -corr) * 0.4)
        elif corr < 0.28:
            state = "minor_variance"
            mismatch = 0.35
        else:
            state = "consistent"
            mismatch = max(0.0, 0.15 - corr * 0.15)

        window_metrics.append({
            "start": round(float(grid_t[start]), 2),
            "end": round(float(grid_t[min(end - 1, len(grid_t) - 1)]), 2),
            "correlation": round(corr, 3),
            "speech_ratio": round(s_cov, 2),
            "face_coverage": round(f_cov, 2),
            "mouth_activity_mean": round(m_mean, 3),
            "audio_activity_mean": round(a_mean, 3),
            "state": state,
        })

        for k in range(start, end):
            bin_corrs[k] += corr
            bin_mismatch_score[k] += mismatch
            bin_counts[k] += 1

    # Resolve each grid timestamp into a final state
    for i in range(len(grid_t)):
        if not face_present_grid[i]:
            bin_states[i] = "no_face"
            continue
        cnt = max(1, bin_counts[i])
        avg_mis = bin_mismatch_score[i] / cnt
        avg_c = bin_corrs[i] / cnt
        if avg_mis >= 0.52:
            bin_states[i] = "suspicious"
        elif not vad_interp[i] and avg_mis < 0.35:
            bin_states[i] = "no_speech"
        elif avg_mis >= 0.28 or avg_c < 0.25:
            bin_states[i] = "minor_variance"
        else:
            bin_states[i] = "consistent"

    # Merge contiguous grid bins into human-readable timeline segments
    segments: List[Dict[str, Any]] = []
    if len(grid_t) > 0:
        cur_state = bin_states[0]
        seg_start_idx = 0
        for i in range(1, len(grid_t)):
            if bin_states[i] != cur_state:
                seg_end_idx = i
                s_t = float(grid_t[seg_start_idx])
                e_t = float(grid_t[seg_end_idx])
                if e_t - s_t >= 0.4:
                    avg_corr = float(np.mean([bin_corrs[j] / max(1, bin_counts[j]) for j in range(seg_start_idx, seg_end_idx)]))
                    segments.append(_build_segment(s_t, e_t, cur_state, avg_corr))
                cur_state = bin_states[i]
                seg_start_idx = i
        s_t = float(grid_t[seg_start_idx])
        e_t = float(grid_t[-1])
        if e_t - s_t >= 0.2:
            avg_corr = float(np.mean([bin_corrs[j] / max(1, bin_counts[j]) for j in range(seg_start_idx, len(grid_t))]))
            segments.append(_build_segment(s_t, e_t, cur_state, avg_corr))

    suspicious_segments = [s for s in segments if s["status"] == "suspicious"]

    # Compute transparent Lip-Sync Consistency Score (0..100) and A/V Sync Score (0..100)
    active_windows = [w for w in window_metrics if w["state"] in ("consistent", "minor_variance", "suspicious")]
    if not has_enough_speech or len(active_windows) == 0:
        lip_sync_score = None
        av_sync_score = None
        explanation = (
            "Limited active speech overlapped with visible faces in this clip, so a quantitative lip-sync "
            "consistency score is marked NOT AVAILABLE. Inspect the timeline below for recorded mouth and audio activity."
        )
    else:
        consistent_frac = sum(1 for w in active_windows if w["state"] == "consistent") / len(active_windows)
        suspicious_frac = sum(1 for w in active_windows if w["state"] == "suspicious") / len(active_windows)

        # Combine correlation signals: raw Pearson mapped smoothly from [-0.3, +0.75] -> [0, 100]
        effective_corr = max(zero_lag_corr, level_corr, vel_corr * 0.9)
        corr_component = float(np.clip((effective_corr + 0.25) / 0.95 * 100.0, 0.0, 100.0))
        window_component = float(np.clip(consistent_frac * 100.0 + (1.0 - suspicious_frac) * 15.0 - suspicious_frac * 25.0, 0.0, 100.0))

        # Penalize significant constant A/V lag (> 0.20s) only if lagged correlation is meaningfully stronger
        lag_penalty = 0.0
        if abs(best_lag_sec) >= 0.25 and (best_lag_corr - zero_lag_corr) >= 0.12:
            lag_penalty = min(28.0, (abs(best_lag_sec) - 0.15) * 40.0)

        lip_sync_score = round(float(np.clip(0.50 * corr_component + 0.50 * window_component - lag_penalty, 5.0, 96.0)), 1)

        # A/V Sync Score also factors in duration mismatch & global lag
        dur_penalty = min(20.0, max(0.0, (duration_diff - 0.35) * 15.0))
        lag_only_score = float(np.clip(100.0 - abs(best_lag_sec) * 45.0 * (1.0 if best_lag_corr > 0.2 else 0.5), 15.0, 98.0))
        av_sync_score = round(float(np.clip(0.60 * lip_sync_score + 0.40 * lag_only_score - dur_penalty, 5.0, 96.0)), 1)

        if suspicious_segments:
            explanation = (
                f"Sliding-window correlation ({len(active_windows)} active speech windows) found "
                f"{len(suspicious_segments)} potentially mismatched interval(s). Zero-lag correlation is "
                f"{zero_lag_corr:.2f}, peak lagged correlation is {best_lag_corr:.2f} at {best_lag_sec:+.2f}s offset. "
                "Note: Mismatches can arise from deepfake lip re-enactment, dubbing, post-production edits, or recording latency."
            )
        else:
            explanation = (
                f"Mouth opening dynamics and speech energy showed reasonable alignment across {len(active_windows)} "
                f"active windows (zero-lag r={zero_lag_corr:.2f}, best lag {best_lag_sec:+.2f}s at r={best_lag_corr:.2f}). "
                "Note: High correlation does not prove a video is authentic—sophisticated lip-sync deepfakes may still appear synchronized."
            )

    # Downsampled unified timeline for interactive Recharts graph
    timeline: List[Dict[str, Any]] = []
    step_out = max(1, len(grid_t) // 220)
    for i in range(0, len(grid_t), step_out):
        cnt = max(1, bin_counts[i])
        timeline.append({
            "t": round(float(grid_t[i]), 2),
            "mouth": round(float(mouth_activity_masked[i]), 3),
            "mar_raw": round(float(mar_interp[i]), 4) if face_present_grid[i] else None,
            "audio": round(float(audio_energy_comb[i]), 3),
            "speech": int(vad_interp[i]),
            "face": int(face_present_grid[i]),
            "correlation": round(float(bin_corrs[i] / cnt), 3),
            "status": bin_states[i],
        })

    return {
        "available": True,
        "method": "signal_correlation_v1",
        "method_label": "MediaPipe MAR + Librosa Energy Cross-Correlation",
        "syncnet_available": syncnet_available,
        "syncnet_note": (
            "Pretrained SyncNet checkpoint detected."
            if syncnet_available
            else "Pretrained SyncNet checkpoint not installed; using lightweight MediaPipe MAR vs. Librosa audio energy correlation."
        ),
        "reason": None,
        "lip_sync_score": lip_sync_score,
        "av_sync_score": av_sync_score,
        "global_correlation": round(zero_lag_corr, 3),
        "level_correlation": round(level_corr, 3),
        "velocity_correlation": round(vel_corr, 3),
        "best_lag_seconds": best_lag_sec,
        "best_lag_correlation": round(best_lag_corr, 3),
        "duration_difference_sec": duration_diff,
        "active_window_count": len(active_windows),
        "total_window_count": len(window_metrics),
        "lag_curve": lag_curve,
        "segments": segments,
        "suspicious_segments": suspicious_segments,
        "timeline": timeline,
        "explanation": explanation,
        "limitation": "Synchronization mismatch can also occur due to dubbing, editing, latency, compression, or recording conditions. Good synchronization does not prove authenticity.",
    }


def _build_segment(start: float, end: float, status: str, avg_corr: float) -> Dict[str, Any]:
    if status == "consistent":
        label = "Synchronization appears consistent."
        detail = f"Mouth motion aligned with speech energy (avg window r={avg_corr:.2f})."
    elif status == "minor_variance":
        label = "Minor timing variance observed."
        detail = f"Weak-to-moderate alignment observed (avg window r={avg_corr:.2f}); monitor alongside visual cues."
    elif status == "suspicious":
        label = "Possible audio-video mismatch."
        detail = f"Audio speech activity and mouth dynamics diverged (avg window r={avg_corr:.2f}). Could reflect manipulation, dubbing, or latency."
    elif status == "no_face":
        label = "Face not consistently visible."
        detail = "Facial landmarks were absent during this segment; lip-sync could not be evaluated."
    else:
        label = "No major speech anomaly detected."
        detail = "Low speech activity detected during this interval."

    return {
        "start": round(start, 2),
        "end": round(end, 2),
        "start_label": format_timestamp(start),
        "end_label": format_timestamp(end),
        "range_label": f"{format_timestamp(start)} - {format_timestamp(end)}",
        "duration": round(end - start, 2),
        "status": status,
        "avg_correlation": round(avg_corr, 3),
        "label": label,
        "detail": detail,
    }
