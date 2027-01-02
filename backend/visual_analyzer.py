import os
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from face_detector import _draw_annotated_frame, encode_frame_b64


def analyze_visuals(
    frames_bgr: List[np.ndarray],
    timestamps: List[float],
    face_result: Dict[str, Any],
    lipsync_result: Optional[Dict[str, Any]] = None,
    screenshots_dir: Optional[str] = None,
) -> Dict[str, Any]:
    if not frames_bgr:
        return {
            "available": False,
            "score": None,
            "reason": "No video frames available for visual analysis.",
            "anomalies": [],
            "keyframes": [],
        }

    internal = face_result.get("_internal", {}) if face_result else {}
    candidates = internal.get("candidates", [])
    jitters = internal.get("landmark_jitters", [])

    frame_diffs: List[float] = []
    luminance_vals: List[float] = []
    sharpness_ratios: List[float] = []
    sharpness_anomalies: List[Dict[str, Any]] = []
    scene_cuts: List[Dict[str, Any]] = []
    jitter_spikes: List[Dict[str, Any]] = []

    prev_gray: Optional[np.ndarray] = None
    for idx, (frame, t) in enumerate(zip(frames_bgr, timestamps)):
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        lum = float(np.mean(gray))
        luminance_vals.append(lum)

        if prev_gray is not None:
            diff = float(np.mean(cv2.absdiff(gray, prev_gray)))
            frame_diffs.append(diff)
            if diff > 32.0:
                scene_cuts.append({
                    "timestamp": round(float(t), 2),
                    "frame_diff": round(diff, 1),
                    "description": f"Sharp frame-to-frame transition at {t:.2f}s (mean diff={diff:.1f}); could indicate a cut, splice, or camera jump.",
                })
        else:
            frame_diffs.append(0.0)
        prev_gray = gray

        # Check face ROI vs background sharpness (Laplacian variance)
        if idx < len(candidates) and candidates[idx].get("bbox"):
            x, y, bw, bh = candidates[idx]["bbox"]
            h, w = gray.shape[:2]
            x1, y1 = max(0, x), max(0, y)
            x2, y2 = min(w, x + bw), min(h, y + bh)
            if (x2 - x1) > 24 and (y2 - y1) > 24:
                face_roi = gray[y1:y2, x1:x2]
                face_lap = float(cv2.Laplacian(face_roi, cv2.CV_64F).var())
                # Background mask excluding face box
                bg_mask = np.ones((h, w), dtype=np.uint8)
                bg_mask[y1:y2, x1:x2] = 0
                bg_lap_map = cv2.Laplacian(gray, cv2.CV_64F)
                bg_vals = bg_lap_map[bg_mask == 1]
                bg_lap = float(np.var(bg_vals)) if bg_vals.size > 100 else face_lap
                if bg_lap > 15.0:
                    ratio = face_lap / bg_lap
                    sharpness_ratios.append(ratio)
                    if ratio < 0.25 or ratio > 5.0:
                        if len(sharpness_anomalies) < 12 and (not sharpness_anomalies or t - sharpness_anomalies[-1]["timestamp"] >= 1.0):
                            sharpness_anomalies.append({
                                "timestamp": round(float(t), 2),
                                "face_bg_ratio": round(ratio, 2),
                                "description": (
                                    f"Notable sharpness contrast between face and background at {t:.2f}s "
                                    f"(ratio={ratio:.2f}). Can reflect shallow depth-of-field, compression, or compositing."
                                ),
                            })

    # Detect landmark jitter spikes
    valid_jitters = [j for j in jitters if j > 0]
    mean_jitter = float(np.mean(valid_jitters)) if valid_jitters else 0.0
    std_jitter = float(np.std(valid_jitters)) if valid_jitters else 0.0
    if len(valid_jitters) > 5:
        spike_thresh = max(0.28, mean_jitter + 3.2 * std_jitter)
        last_jt = -1.0
        for idx, j in enumerate(jitters):
            if j > spike_thresh and timestamps[idx] - last_jt >= 0.7:
                jitter_spikes.append({
                    "timestamp": round(float(timestamps[idx]), 2),
                    "jitter": round(float(j), 3),
                    "description": f"Sudden facial landmark shift at {timestamps[idx]:.2f}s (normalized displacement={j:.3f}).",
                })
                last_jt = timestamps[idx]

    # Collect visual anomalies summary
    anomalies: List[Dict[str, Any]] = []
    face_rate = float(face_result.get("face_detection_rate", 0.0)) if face_result else 0.0
    if face_rate < 60.0:
        anomalies.append({
            "type": "low_face_coverage",
            "severity": "warning",
            "timestamp": None,
            "description": f"Face detected in only {face_rate:.1f}% of sampled frames. Occlusions, profile angles, lighting, or dropouts may reduce reliability.",
        })
    if len(jitter_spikes) >= 3:
        anomalies.append({
            "type": "landmark_jitter",
            "severity": "moderate",
            "timestamp": jitter_spikes[0]["timestamp"],
            "description": f"Detected {len(jitter_spikes)} facial landmark stability spike(s); may indicate tracking jumps, rapid head motion, or facial warping artifacts.",
        })
    if len(sharpness_anomalies) >= 4:
        anomalies.append({
            "type": "sharpness_mismatch",
            "severity": "info",
            "timestamp": sharpness_anomalies[0]["timestamp"],
            "description": f"Observed {len(sharpness_anomalies)} frame(s) with large face-to-background sharpness differences. Often caused by bokeh/focus, but also worth inspecting for compositing.",
        })
    if len(scene_cuts) >= 2:
        anomalies.append({
            "type": "abrupt_frame_transitions",
            "severity": "info",
            "timestamp": scene_cuts[0]["timestamp"],
            "description": f"Detected {len(scene_cuts)} sharp frame-to-frame luminance/content jump(s) (possible cuts or splices).",
        })

    # Transparent visual consistency score (0-100)
    score = 90.0
    if face_rate < 80.0:
        score -= min(22.0, (80.0 - face_rate) * 0.35)
    score -= min(22.0, len(jitter_spikes) * 3.2)
    score -= min(12.0, max(0, len(sharpness_anomalies) - 2) * 1.8)
    score -= min(10.0, max(0, len(scene_cuts) - 1) * 2.5)
    visual_score = round(float(np.clip(score, 15.0, 96.0)), 1)

    # Select up to 6 informative annotated keyframes
    selected_indices: List[int] = []
    labels: Dict[int, str] = {}

    if candidates:
        # 1) Earliest frame with face
        first_face = next((i for i, c in enumerate(candidates) if c["face_detected"]), 0)
        selected_indices.append(first_face)
        labels[first_face] = "START"

        # 2) Peak mouth opening frame
        mar_candidates = [(i, c["mar"]) for i, c in enumerate(candidates) if c["mar"] is not None]
        if mar_candidates:
            peak_idx = max(mar_candidates, key=lambda x: x[1])[0]
            if peak_idx not in selected_indices:
                selected_indices.append(peak_idx)
                labels[peak_idx] = "PEAK MAR"

        # 3) Suspicious lip-sync midpoint if available
        susp = (lipsync_result or {}).get("suspicious_segments", [])
        if susp:
            mid_t = (susp[0]["start"] + susp[0]["end"]) / 2.0
            s_idx = int(np.argmin([abs(t - mid_t) for t in timestamps]))
            if s_idx not in selected_indices:
                selected_indices.append(s_idx)
                labels[s_idx] = "SYNC CHECK"

        # 4) Highest jitter frame
        if jitter_spikes:
            jt_t = jitter_spikes[0]["timestamp"]
            j_idx = int(np.argmin([abs(t - jt_t) for t in timestamps]))
            if j_idx not in selected_indices:
                selected_indices.append(j_idx)
                labels[j_idx] = "JITTER"

        # 5) Fill up to 5-6 evenly spaced keyframes
        desired = min(6, len(frames_bgr))
        for i in np.linspace(0, len(frames_bgr) - 1, desired).astype(int):
            if len(selected_indices) >= 6:
                break
            ii = int(i)
            if ii not in selected_indices:
                selected_indices.append(ii)
                labels[ii] = "SAMPLE"

    selected_indices = sorted(selected_indices)[:6]
    keyframes: List[Dict[str, Any]] = []
    if screenshots_dir:
        os.makedirs(screenshots_dir, exist_ok=True)

    for order, idx in enumerate(selected_indices):
        cand = candidates[idx] if idx < len(candidates) else {"pts": None, "bbox": None, "mar": None, "face_detected": False}
        label = labels.get(idx, "SAMPLE")
        annotated = _draw_annotated_frame(
            frames_bgr[idx],
            cand.get("pts"),
            cand.get("bbox"),
            cand.get("mar"),
            timestamps[idx],
            label=label,
        )
        save_path = os.path.join(screenshots_dir, f"keyframe_{order}.jpg") if screenshots_dir else None
        b64 = encode_frame_b64(annotated, quality=78, save_path=save_path)
        frame_status = "normal"
        flagged = False
        flag_reason = "No major visual or timing flag on this sampled frame."
        if label == "SYNC CHECK":
            frame_status = "sync_mismatch"
            flagged = True
            flag_reason = "Midpoint of a flagged lip-sync mismatch interval."
        elif label == "JITTER":
            frame_status = "jitter"
            flagged = True
            flag_reason = f"Elevated facial landmark displacement spike (jitter={cand.get('jitter', 0.0):.3f})."
        elif not cand.get("face_detected"):
            frame_status = "no_face"
            flagged = True
            flag_reason = "Face landmark tracking failed on this frame."
        keyframes.append({
            "frame_index": int(idx),
            "timestamp": round(float(timestamps[idx]), 2),
            "label": label,
            "status": frame_status,
            "flagged": flagged,
            "flag_reason": flag_reason,
            "face_detected": bool(cand.get("face_detected")),
            "mar": round(float(cand["mar"]), 4) if cand.get("mar") is not None else None,
            "jitter": round(float(cand.get("jitter", 0.0)), 4),
            "frame_diff": round(float(frame_diffs[idx]), 2),
            "image_base64": b64,
            "image_path": save_path,
        })

    # Compact frame-to-frame timeline
    step_out = max(1, len(timestamps) // 160)
    change_timeline = [
        {
            "t": round(float(timestamps[i]), 2),
            "frame_diff": round(float(frame_diffs[i]), 2),
            "luminance": round(float(luminance_vals[i]), 1),
            "jitter": round(float(jitters[i]), 4) if i < len(jitters) else 0.0,
        }
        for i in range(0, len(timestamps), step_out)
    ]

    summary = (
        f"Evaluated {len(frames_bgr)} sampled frames. Detected {len(scene_cuts)} sharp visual transition(s), "
        f"{len(jitter_spikes)} landmark stability spike(s), and {len(sharpness_anomalies)} face-background sharpness "
        f"contrast event(s). Visual indicators are supportive screening cues and do not independently prove manipulation."
    )

    return {
        "available": True,
        "score": visual_score,
        "method": "opencv_mediapipe_visual_v1",
        "metrics": {
            "mean_frame_diff": round(float(np.mean(frame_diffs)), 2),
            "max_frame_diff": round(float(np.max(frame_diffs)), 2),
            "mean_luminance": round(float(np.mean(luminance_vals)), 1),
            "mean_landmark_jitter": round(mean_jitter, 4),
            "jitter_spike_count": len(jitter_spikes),
            "scene_cut_count": len(scene_cuts),
            "mean_face_bg_sharpness_ratio": round(float(np.mean(sharpness_ratios)), 2) if sharpness_ratios else None,
            "sharpness_anomaly_count": len(sharpness_anomalies),
        },
        "scene_cuts": scene_cuts[:15],
        "jitter_spikes": jitter_spikes[:15],
        "sharpness_anomalies": sharpness_anomalies[:12],
        "anomalies": anomalies,
        "keyframes": keyframes,
        "timeline": change_timeline,
        "summary": summary,
        "limitation": "Frame differences, blur ratios, and landmark jitter can be triggered by lighting, motion blur, focus changes, or video compression.",
    }
