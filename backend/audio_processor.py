import base64
import io
import os
from typing import Any, Dict, List, Optional, Tuple

import librosa
import os as _os
_os.environ.setdefault("MPLCONFIGDIR", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "data", ".mplcache"))
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np


def _downsample_series(times: np.ndarray, values: np.ndarray, max_points: int = 240) -> Tuple[List[float], List[float]]:
    if len(times) == 0:
        return [], []
    if len(times) <= max_points:
        return [round(float(t), 3) for t in times], [round(float(v), 5) for v in values]
    indices = np.linspace(0, len(times) - 1, max_points).astype(int)
    return [round(float(times[i]), 3) for i in indices], [round(float(values[i]), 5) for i in indices]


def _render_spectrogram(
    y: np.ndarray,
    sr: int,
    save_path: Optional[str] = None,
) -> Optional[str]:
    try:
        n_fft = 1024
        hop_length = 256
        S = librosa.stft(y, n_fft=n_fft, hop_length=hop_length)
        S_db = librosa.amplitude_to_db(np.abs(S), ref=np.max)

        fig, ax = plt.subplots(figsize=(8.2, 2.8), dpi=130)
        fig.patch.set_facecolor("#ffffff")
        ax.set_facecolor("#f8fafc")

        times = librosa.times_like(S_db, sr=sr, hop_length=hop_length)
        freqs = librosa.fft_frequencies(sr=sr, n_fft=n_fft)
        mesh = ax.pcolormesh(times, freqs, S_db, shading="auto", cmap="viridis", vmin=-80, vmax=0)
        ax.set_ylabel("Frequency (Hz)", color="#475569", fontsize=8)
        ax.set_xlabel("Time (s)", color="#475569", fontsize=8)
        ax.set_title("Log-Magnitude Spectrogram", color="#0f172a", fontsize=9.5, fontweight="bold", pad=8)
        ax.tick_params(colors="#64748b", labelsize=7.5)
        for spine in ax.spines.values():
            spine.set_color("#cbd5e1")
        ax.set_ylim(0, min(8000, sr / 2))

        cbar = fig.colorbar(mesh, ax=ax, format="%+2.0f dB", pad=0.02)
        cbar.ax.tick_params(colors="#64748b", labelsize=7)
        cbar.outline.set_edgecolor("#cbd5e1")

        plt.tight_layout()
        buf = io.BytesIO()
        fig.savefig(buf, format="png", facecolor=fig.get_facecolor(), bbox_inches="tight")
        if save_path:
            os.makedirs(os.path.dirname(save_path), exist_ok=True)
            fig.savefig(save_path, format="png", facecolor=fig.get_facecolor(), bbox_inches="tight")
        plt.close(fig)
        buf.seek(0)
        return base64.b64encode(buf.read()).decode("utf-8")
    except Exception:
        plt.close("all")
        return None


def _find_contiguous_intervals(
    times: np.ndarray,
    mask: np.ndarray,
    min_duration: float = 0.35,
) -> List[Dict[str, float]]:
    intervals: List[Dict[str, float]] = []
    if len(times) == 0 or len(mask) == 0:
        return intervals

    in_seg = False
    start_t = 0.0
    step = float(np.median(np.diff(times))) if len(times) > 1 else 0.02

    for i, val in enumerate(mask):
        t = float(times[i])
        if val and not in_seg:
            in_seg = True
            start_t = t
        elif not val and in_seg:
            in_seg = False
            end_t = t
            if end_t - start_t >= min_duration:
                intervals.append({"start": round(start_t, 2), "end": round(end_t, 2), "duration": round(end_t - start_t, 2)})
    if in_seg:
        end_t = float(times[-1]) + step
        if end_t - start_t >= min_duration:
            intervals.append({"start": round(start_t, 2), "end": round(end_t, 2), "duration": round(end_t - start_t, 2)})
    return intervals


def analyze_audio(
    audio_path: str,
    sample_rate: int = 16000,
    spectrogram_save_path: Optional[str] = None,
) -> Dict[str, Any]:
    if not audio_path or not os.path.isfile(audio_path):
        return {
            "available": False,
            "reason": "Audio file not available for analysis.",
            "score": None,
        }

    try:
        y, sr = librosa.load(audio_path, sr=sample_rate, mono=True)
    except Exception as exc:
        return {
            "available": False,
            "reason": f"Librosa failed to load audio: {exc}",
            "score": None,
        } 

    if y.size == 0 or len(y) < 512:
        return {
            "available": False,
            "reason": "Audio track is empty or too short for spectral analysis.",
            "score": None,
        }

    duration = float(len(y) / sr)
    hop_length = 256
    frame_length = 1024

    # Core acoustic features
    rms = librosa.feature.rms(y=y, frame_length=frame_length, hop_length=hop_length)[0]
    short_time_energy = np.square(rms)
    zcr = librosa.feature.zero_crossing_rate(y=y, frame_length=frame_length, hop_length=hop_length)[0]
    spectral_centroid = librosa.feature.spectral_centroid(y=y, sr=sr, n_fft=frame_length, hop_length=hop_length)[0]
    spectral_rolloff = librosa.feature.spectral_rolloff(y=y, sr=sr, n_fft=frame_length, hop_length=hop_length)[0]
    spectral_flatness = librosa.feature.spectral_flatness(y=y, n_fft=frame_length, hop_length=hop_length)[0]
    times = librosa.times_like(rms, sr=sr, hop_length=hop_length)

    # Normalize energy to 0..1 for visualization & comparison
    max_rms = float(np.max(rms)) if np.max(rms) > 1e-8 else 1.0
    rms_norm = np.clip(rms / max_rms, 0.0, 1.0)
    max_ste = float(np.max(short_time_energy)) if np.max(short_time_energy) > 1e-12 else 1.0
    ste_norm = np.clip(short_time_energy / max_ste, 0.0, 1.0)

    # Adaptive Speech Activity Detection (VAD)
    noise_floor = float(np.percentile(rms, 15))
    rms_p90 = float(np.percentile(rms, 90))
    dynamic_range_ratio = (rms_p90 / max(noise_floor, 1e-6))

    energy_thresh = max(noise_floor * 2.1, max_rms * 0.14, 0.008)
    # Speech typically has lower spectral flatness than steady broadband noise
    speech_mask = (rms >= energy_thresh) & (spectral_flatness < 0.35)
    # Smooth speech mask lightly with 5-frame median filter
    if len(speech_mask) >= 5:
        kernel = np.ones(5) / 5.0
        speech_mask = np.convolve(speech_mask.astype(float), kernel, mode="same") >= 0.45

    silence_mask = ~speech_mask
    speech_intervals = _find_contiguous_intervals(times, speech_mask, min_duration=0.25)
    silence_intervals = _find_contiguous_intervals(times, silence_mask, min_duration=0.4)

    active_speech_ratio = float(np.mean(speech_mask))
    total_speech_duration = round(active_speech_ratio * duration, 2)

    # Detect abrupt audio transitions / spikes in energy
    rms_diff = np.abs(np.diff(rms, prepend=rms[0]))
    diff_mean = float(np.mean(rms_diff))
    diff_std = float(np.std(rms_diff)) + 1e-6
    spike_thresh = diff_mean + 4.2 * diff_std
    spike_indices = np.where((rms_diff > spike_thresh) & (rms > max_rms * 0.25))[0]
    abrupt_transitions: List[Dict[str, Any]] = []
    last_t = -1.0
    for idx in spike_indices:
        t = float(times[idx])
        if t - last_t >= 0.45:
            z_val = (float(rms_diff[idx]) - diff_mean) / diff_std
            abrupt_transitions.append({
                "timestamp": round(t, 2),
                "severity": "high" if z_val > 7.0 else "moderate",
                "energy_delta_zscore": round(z_val, 2),
                "description": f"Abrupt acoustic energy transition detected at {t:.2f}s (z={z_val:.1f}).",
            })
            last_t = t

    # Clipping detection & SNR estimate
    clipping_ratio = float(np.mean(np.abs(y) >= 0.99))
    snr_db = round(float(20.0 * np.log10(max(rms_p90, 1e-6) / max(noise_floor, 1e-6))), 1)

    # Spectral flatness & high-frequency cutoff screening
    mean_centroid = float(np.mean(spectral_centroid))
    mean_rolloff = float(np.mean(spectral_rolloff))
    mean_zcr = float(np.mean(zcr))
    mean_flatness = float(np.mean(spectral_flatness))
    std_centroid = float(np.std(spectral_centroid))

    # Deeper acoustic forensic descriptors (MFCC variance, spectral flux, F0 pitch stability)
    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13, n_fft=frame_length, hop_length=hop_length)
    mfcc_std_mean = float(np.mean(np.std(mfcc[1:], axis=1))) if mfcc.shape[0] > 1 else 0.0
    S_mag = np.abs(librosa.stft(y, n_fft=frame_length, hop_length=hop_length))
    flux = np.sqrt(np.mean(np.square(np.diff(S_mag, axis=1, prepend=S_mag[:, :1])), axis=0))
    mean_flux = float(np.mean(flux))
    f0_mean_hz = None
    f0_std_hz = None
    try:
        active_audio = y if len(y) <= sr * 30 else y[:sr * 30]
        f0 = librosa.yin(active_audio, fmin=65, fmax=400, sr=sr, frame_length=frame_length, hop_length=hop_length)
        valid_f0 = f0[(np.isfinite(f0)) & (f0 > 68) & (f0 < 395)]
        if valid_f0.size >= 10:
            f0_mean_hz = round(float(np.mean(valid_f0)), 1)
            f0_std_hz = round(float(np.std(valid_f0)), 1)
    except Exception:
        pass

    # Build anomalies list transparently
    anomalies: List[Dict[str, Any]] = []
    if max_rms < 0.005:
        anomalies.append({
            "type": "near_silent_audio",
            "severity": "warning",
            "timestamp": 0.0,
            "description": "Audio track is extremely quiet or nearly silent, limiting acoustic and lip-sync screening.",
        })
    if clipping_ratio > 0.005:
        anomalies.append({
            "type": "clipping",
            "severity": "moderate",
            "timestamp": None,
            "description": f"Digital clipping detected in {clipping_ratio * 100:.2f}% of samples, which can indicate distortion or aggressive post-processing.",
        })
    if len(abrupt_transitions) >= 4:
        anomalies.append({
            "type": "abrupt_transitions",
            "severity": "moderate",
            "timestamp": abrupt_transitions[0]["timestamp"],
            "description": f"Multiple abrupt energy transitions ({len(abrupt_transitions)}) detected; may reflect splicing, edits, plosives, or recording artifacts.",
        })
    if snr_db < 8.0 and max_rms >= 0.005:
        anomalies.append({
            "type": "low_snr",
            "severity": "warning",
            "timestamp": None,
            "description": f"Low estimated signal-to-noise ratio ({snr_db:.1f} dB). High background noise may reduce speech activity accuracy.",
        })
    if mean_rolloff < 1800 and active_speech_ratio > 0.15:
        anomalies.append({
            "type": "narrow_bandwidth",
            "severity": "info",
            "timestamp": None,
            "description": f"Narrow spectral bandwidth (mean rolloff {mean_rolloff:.0f} Hz). May result from low-bitrate compression, telephony codecs, or synthetic vocoders.",
        })
    if active_speech_ratio > 0.92 and duration > 5.0 and len(silence_intervals) == 0:
        anomalies.append({
            "type": "continuous_energy",
            "severity": "info",
            "timestamp": None,
            "description": "Almost no natural silence intervals detected; could indicate background music, noise, or continuous edited audio.",
        })

    # Transparent audio signal integrity / consistency score (0-100)
    # NOTE: Explicitly NOT a synthetic speech proof!
    if max_rms < 0.005:
        audio_score = None
    else:
        score = 88.0
        # Penalize excessive clipping
        score -= min(20.0, clipping_ratio * 800.0)
        # Penalize excessive abrupt splices (normalized per 10 seconds)
        spikes_per_10s = len(abrupt_transitions) / max(duration / 10.0, 0.5)
        if spikes_per_10s > 2.5:
            score -= min(22.0, (spikes_per_10s - 2.5) * 4.5)
        # Penalize very low SNR
        if snr_db < 10.0:
            score -= min(18.0, (10.0 - snr_db) * 1.8)
        # Slight penalty for overly flat / unnatural bandwidth
        if mean_rolloff < 1600 and active_speech_ratio > 0.15:
            score -= 10.0
        if std_centroid < 180 and active_speech_ratio > 0.2:
            score -= 8.0
        # Mild bonus for healthy dynamic range and clear speech/silence structure
        if 14.0 <= snr_db <= 65.0:
            score += 5.0
        if 0.15 <= active_speech_ratio <= 0.88:
            score += 4.0
        audio_score = round(float(np.clip(score, 15.0, 96.0)), 1)

    # Downsampled waveform (signed amplitude envelope min/max or sampled signal)
    wf_times = np.linspace(0, duration, len(y))
    wf_t, wf_v = _downsample_series(wf_times, y, max_points=260)
    rms_t, rms_v = _downsample_series(times, rms_norm, max_points=200)
    ste_t, ste_v = _downsample_series(times, ste_norm, max_points=200)
    vad_t, vad_v = _downsample_series(times, speech_mask.astype(float), max_points=200)
    cen_t, cen_v = _downsample_series(times, spectral_centroid, max_points=160)

    spectrogram_b64 = _render_spectrogram(y, sr, save_path=spectrogram_save_path)

    # Summary text
    if audio_score is None:
        summary = "Audio track is nearly silent; acoustic quality and deepfake screening indicators cannot be reliably evaluated."
    else:
        summary = (
            f"Analyzed {duration:.1f}s of audio at {sr} Hz. Estimated active speech covers "
            f"{active_speech_ratio * 100:.0f}% ({total_speech_duration:.1f}s) with {len(silence_intervals)} "
            f"silence interval(s), {len(abrupt_transitions)} abrupt energy transition(s), and an estimated "
            f"SNR of {snr_db:.1f} dB. Note: Signal-processing metrics alone cannot prove synthetic or cloned speech."
        )

    return {
        "available": True,
        "reason": None,
        "method": "librosa_signal_analysis_v1",
        "pretrained_audio_model_available": False,
        "pretrained_audio_model_note": "No pretrained neural audio anti-spoofing checkpoint configured; screening uses Librosa spectral and energy analysis.",
        "score": audio_score,
        "duration": round(duration, 3),
        "sample_rate": sr,
        "metrics": {
            "rms_mean": round(float(np.mean(rms)), 5),
            "rms_peak": round(float(max_rms), 5),
            "snr_estimate_db": snr_db,
            "dynamic_range_ratio": round(float(dynamic_range_ratio), 2),
            "active_speech_ratio": round(active_speech_ratio, 3),
            "total_speech_duration": total_speech_duration,
            "spectral_centroid_mean_hz": round(mean_centroid, 1),
            "spectral_centroid_std_hz": round(std_centroid, 1),
            "spectral_rolloff_mean_hz": round(mean_rolloff, 1),
            "spectral_flatness_mean": round(mean_flatness, 4),
            "spectral_flux_mean": round(mean_flux, 4),
            "mfcc_std_mean": round(mfcc_std_mean, 2),
            "pitch_f0_mean_hz": f0_mean_hz,
            "pitch_f0_std_hz": f0_std_hz,
            "zero_crossing_rate_mean": round(mean_zcr, 4),
            "clipping_ratio": round(clipping_ratio, 5),
            "abrupt_transitions_count": len(abrupt_transitions),
            "silence_interval_count": len(silence_intervals),
        },
        "speech_intervals": speech_intervals[:30],
        "silence_intervals": silence_intervals[:30],
        "abrupt_transitions": abrupt_transitions[:20],
        "anomalies": anomalies,
        "timeline": {
            "waveform": [{"t": t, "amp": v} for t, v in zip(wf_t, wf_v)],
            "energy": [
                {
                    "t": t,
                    "rms": r,
                    "ste": s,
                    "speech_active": int(v >= 0.5),
                    "centroid": cen_v[min(i, len(cen_v) - 1)] if cen_v else 0.0,
                }
                for i, (t, r, s, v) in enumerate(zip(rms_t, rms_v, ste_v, vad_v))
            ],
        },
        # Full-resolution arrays used internally by lipsync_detector (removed before JSON serialization)
        "_internal": {
            "times": times,
            "rms_norm": rms_norm,
            "ste_norm": ste_norm,
            "speech_mask": speech_mask,
            "duration": duration,
        },
        "spectrogram_base64": spectrogram_b64,
        "spectrogram_path": spectrogram_save_path,
        "summary": summary,
        "limitation": "Waveform and spectrogram characteristics alone cannot prove whether speech is authentic or AI-generated.",
    }
