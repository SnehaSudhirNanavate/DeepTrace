import base64
import math
import os
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

# MediaPipe Face Mesh landmark indices
UPPER_INNER_LIP = [82, 13, 312]
LOWER_INNER_LIP = [87, 14, 317]
MOUTH_LEFT = 78
MOUTH_RIGHT = 308
OUTER_LIP_LOOP = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
INNER_LIP_LOOP = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
LEFT_EYE = [33, 160, 158, 133, 153, 144]
RIGHT_EYE = [362, 385, 387, 263, 373, 380]
LEFT_EYE_CENTER = 33
RIGHT_EYE_CENTER = 263


def _euclidean(p1: Tuple[float, float], p2: Tuple[float, float]) -> float:
    return math.hypot(p1[0] - p2[0], p1[1] - p2[1])


def _get_mediapipe_face_mesh():
    try:
        import mediapipe as mp
        if hasattr(mp, "solutions") and hasattr(mp.solutions, "face_mesh"):
            return mp.solutions.face_mesh, "mediapipe_face_mesh"
    except Exception:
        pass
    return None, "opencv_haar_fallback"


def _compute_ear(pts: List[Tuple[float, float]], indices: List[int]) -> float:
    p1, p2, p3, p4, p5, p6 = [pts[i] for i in indices]
    horiz = _euclidean(p1, p4)
    if horiz < 1e-5:
        return 0.0
    vert = _euclidean(p2, p6) + _euclidean(p3, p5)
    return float(vert / (2.0 * horiz))


def _compute_mar(pts: List[Tuple[float, float]]) -> Tuple[float, float]:
    width = _euclidean(pts[MOUTH_LEFT], pts[MOUTH_RIGHT])
    if width < 1e-5:
        return 0.0, 0.0
    v1 = _euclidean(pts[UPPER_INNER_LIP[0]], pts[LOWER_INNER_LIP[0]])
    v2 = _euclidean(pts[UPPER_INNER_LIP[1]], pts[LOWER_INNER_LIP[1]])
    v3 = _euclidean(pts[UPPER_INNER_LIP[2]], pts[LOWER_INNER_LIP[2]])
    avg_vert = (v1 + v2 + v3) / 3.0
    return float(avg_vert / width), float(v2 / width)


def _draw_annotated_frame(
    frame_bgr: np.ndarray,
    pts: Optional[List[Tuple[float, float]]],
    bbox: Optional[Tuple[int, int, int, int]],
    mar: Optional[float],
    timestamp: float,
    label: str = "",
) -> np.ndarray:
    canvas = frame_bgr.copy()
    h, w = canvas.shape[:2]

    if pts:
        # Subtle face oval mesh
        oval_arr = np.array([(int(pts[i][0]), int(pts[i][1])) for i in FACE_OVAL], dtype=np.int32)
        cv2.polylines(canvas, [oval_arr], True, (238, 211, 34), 1, cv2.LINE_AA)

        # Eye contours
        le_arr = np.array([(int(pts[i][0]), int(pts[i][1])) for i in LEFT_EYE], dtype=np.int32)
        re_arr = np.array([(int(pts[i][0]), int(pts[i][1])) for i in RIGHT_EYE], dtype=np.int32)
        cv2.polylines(canvas, [le_arr], True, (246, 92, 139), 1, cv2.LINE_AA)
        cv2.polylines(canvas, [re_arr], True, (246, 92, 139), 1, cv2.LINE_AA)

        # Outer & inner mouth loops
        outer_arr = np.array([(int(pts[i][0]), int(pts[i][1])) for i in OUTER_LIP_LOOP], dtype=np.int32)
        inner_arr = np.array([(int(pts[i][0]), int(pts[i][1])) for i in INNER_LIP_LOOP], dtype=np.int32)
        cv2.polylines(canvas, [outer_arr], True, (255, 180, 0), 1, cv2.LINE_AA)
        mouth_color = (129, 185, 16) if (mar is None or mar < 0.35) else (248, 189, 56)
        cv2.polylines(canvas, [inner_arr], True, mouth_color, 2, cv2.LINE_AA)

        # Highlight key mouth landmarks
        for idx in (13, 14, 78, 308):
            cv2.circle(canvas, (int(pts[idx][0]), int(pts[idx][1])), 2, (255, 255, 255), -1, cv2.LINE_AA)

    if bbox:
        x, y, bw, bh = bbox
        # Cyber corner brackets
        c_len = max(10, min(bw, bh) // 6)
        color = (238, 211, 34) if pts else (94, 63, 244)
        cv2.line(canvas, (x, y), (x + c_len, y), color, 2)
        cv2.line(canvas, (x, y), (x, y + c_len), color, 2)
        cv2.line(canvas, (x + bw, y), (x + bw - c_len, y), color, 2)
        cv2.line(canvas, (x + bw, y), (x + bw, y + c_len), color, 2)
        cv2.line(canvas, (x, y + bh), (x + c_len, y + bh), color, 2)
        cv2.line(canvas, (x, y + bh), (x, y + bh - c_len), color, 2)
        cv2.line(canvas, (x + bw, y + bh), (x + bw - c_len, y + bh), color, 2)
        cv2.line(canvas, (x + bw, y + bh), (x + bw, y + bh - c_len), color, 2)

    # Top-left HUD strip
    overlay = canvas.copy()
    cv2.rectangle(overlay, (0, 0), (w, 26), (10, 22, 48), -1)
    cv2.addWeighted(overlay, 0.72, canvas, 0.28, 0, canvas)
    mar_txt = f"MAR: {mar:.3f}" if mar is not None else "NO FACE"
    hud = f"T={timestamp:.2f}s | {mar_txt}" + (f" | {label}" if label else "")
    cv2.putText(canvas, hud, (8, 17), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (238, 211, 34), 1, cv2.LINE_AA)

    return canvas


def encode_frame_b64(frame_bgr: np.ndarray, quality: int = 80, save_path: Optional[str] = None) -> str:
    if save_path:
        os.makedirs(os.path.dirname(save_path), exist_ok=True)
        cv2.imwrite(save_path, frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    ok, buf = cv2.imencode(".jpg", frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("utf-8")


def analyze_faces_in_frames(
    frames_bgr: List[np.ndarray],
    timestamps: List[float],
) -> Dict[str, Any]:
    if not frames_bgr:
        return {
            "available": False,
            "method": "none",
            "reason": "No video frames available for face detection.",
            "face_detection_rate": 0.0,
            "frame_results": [],
        }

    mp_face_mesh, method = _get_mediapipe_face_mesh()
    frame_results: List[Dict[str, Any]] = []
    # Cache compact landmark data for visual analyzer & keyframe annotation
    annotated_candidates: List[Dict[str, Any]] = []

    detected_count = 0
    max_faces_seen = 0
    total_faces_acc = 0
    failed_timestamps: List[float] = []
    prev_nose_norm: Optional[Tuple[float, float]] = None
    prev_inter_ocular: Optional[float] = None
    landmark_jitters: List[float] = []
    mar_values: List[Optional[float]] = []
    ear_values: List[Optional[float]] = []

    if mp_face_mesh is not None:
        with mp_face_mesh.FaceMesh(
            static_image_mode=False,
            max_num_faces=3,
            refine_landmarks=True,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        ) as face_mesh:
            for idx, (frame, t) in enumerate(zip(frames_bgr, timestamps)):
                h, w = frame.shape[:2]
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                res = face_mesh.process(rgb)

                if res.multi_face_landmarks:
                    num_faces = len(res.multi_face_landmarks)
                    max_faces_seen = max(max_faces_seen, num_faces)
                    total_faces_acc += num_faces
                    detected_count += 1

                    # Choose the largest face (primary speaker)
                    best_lm = None
                    best_area = -1.0
                    best_pts = None
                    best_bbox = None
                    for lm_set in res.multi_face_landmarks:
                        pts = [(lm.x * w, lm.y * h) for lm in lm_set.landmark]
                        xs = [p[0] for p in pts]
                        ys = [p[1] for p in pts]
                        x1, x2 = max(0, int(min(xs))), min(w - 1, int(max(xs)))
                        y1, y2 = max(0, int(min(ys))), min(h - 1, int(max(ys)))
                        area = max(0, x2 - x1) * max(0, y2 - y1)
                        if area > best_area:
                            best_area = area
                            best_lm = lm_set
                            best_pts = pts
                            best_bbox = (x1, y1, max(1, x2 - x1), max(1, y2 - y1))

                    mar, inner_mar = _compute_mar(best_pts)
                    left_ear = _compute_ear(best_pts, LEFT_EYE)
                    right_ear = _compute_ear(best_pts, RIGHT_EYE)
                    avg_ear = (left_ear + right_ear) / 2.0

                    # Inter-ocular distance & landmark jitter calculation (scale normalized)
                    io_dist = _euclidean(best_pts[LEFT_EYE_CENTER], best_pts[RIGHT_EYE_CENTER])
                    nose = best_pts[1]
                    nose_norm = (nose[0] / max(io_dist, 1.0), nose[1] / max(io_dist, 1.0))
                    jitter = 0.0
                    if prev_nose_norm is not None and prev_inter_ocular is not None:
                        scale_change = abs(io_dist - prev_inter_ocular) / max(prev_inter_ocular, 1.0)
                        pos_change = math.hypot(nose_norm[0] - prev_nose_norm[0], nose_norm[1] - prev_nose_norm[1])
                        jitter = float(pos_change + scale_change * 0.5)
                    prev_nose_norm = nose_norm
                    prev_inter_ocular = io_dist
                    landmark_jitters.append(jitter)
                    mar_values.append(mar)
                    ear_values.append(avg_ear)

                    frame_results.append({
                        "frame_index": idx,
                        "timestamp": round(float(t), 3),
                        "face_detected": True,
                        "face_count": num_faces,
                        "mar": round(mar, 4),
                        "inner_mar": round(inner_mar, 4),
                        "ear": round(avg_ear, 4),
                        "landmark_jitter": round(jitter, 4),
                        "bbox": list(best_bbox) if best_bbox else None,
                    })
                    annotated_candidates.append({
                        "frame_index": idx,
                        "timestamp": float(t),
                        "pts": best_pts,
                        "bbox": best_bbox,
                        "mar": mar,
                        "jitter": jitter,
                        "face_detected": True,
                    })
                else:
                    prev_nose_norm = None
                    prev_inter_ocular = None
                    landmark_jitters.append(0.0)
                    mar_values.append(None)
                    ear_values.append(None)
                    failed_timestamps.append(round(float(t), 2))
                    frame_results.append({
                        "frame_index": idx,
                        "timestamp": round(float(t), 3),
                        "face_detected": False,
                        "face_count": 0,
                        "mar": None,
                        "inner_mar": None,
                        "ear": None,
                        "landmark_jitter": None,
                        "bbox": None,
                    })
                    annotated_candidates.append({
                        "frame_index": idx,
                        "timestamp": float(t),
                        "pts": None,
                        "bbox": None,
                        "mar": None,
                        "jitter": 0.0,
                        "face_detected": False,
                    })
    else:
        # OpenCV Haar Cascade fallback if MediaPipe Face Mesh isn't installed/compatible
        cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        for idx, (frame, t) in enumerate(zip(frames_bgr, timestamps)):
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            faces = cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(60, 60))
            if len(faces) > 0:
                detected_count += 1
                max_faces_seen = max(max_faces_seen, len(faces))
                total_faces_acc += len(faces)
                x, y, bw, bh = max(faces, key=lambda b: b[2] * b[3])
                bbox = (int(x), int(y), int(bw), int(bh))
                # Estimate mouth motion energy in lower third of face box as lightweight fallback
                mouth_roi = gray[int(y + bh * 0.62):int(y + bh * 0.92), int(x + bw * 0.2):int(x + bw * 0.8)]
                mar_proxy = float(np.std(mouth_roi) / 100.0) if mouth_roi.size else 0.0
                mar_values.append(mar_proxy)
                ear_values.append(None)
                landmark_jitters.append(0.0)
                frame_results.append({
                    "frame_index": idx,
                    "timestamp": round(float(t), 3),
                    "face_detected": True,
                    "face_count": int(len(faces)),
                    "mar": round(mar_proxy, 4),
                    "inner_mar": round(mar_proxy, 4),
                    "ear": None,
                    "landmark_jitter": 0.0,
                    "bbox": list(bbox),
                })
                annotated_candidates.append({
                    "frame_index": idx,
                    "timestamp": float(t),
                    "pts": None,
                    "bbox": bbox,
                    "mar": mar_proxy,
                    "jitter": 0.0,
                    "face_detected": True,
                })
            else:
                failed_timestamps.append(round(float(t), 2))
                mar_values.append(None)
                ear_values.append(None)
                landmark_jitters.append(0.0)
                frame_results.append({
                    "frame_index": idx,
                    "timestamp": round(float(t), 3),
                    "face_detected": False,
                    "face_count": 0,
                    "mar": None,
                    "inner_mar": None,
                    "ear": None,
                    "landmark_jitter": None,
                    "bbox": None,
                })
                annotated_candidates.append({
                    "frame_index": idx,
                    "timestamp": float(t),
                    "pts": None,
                    "bbox": None,
                    "mar": None,
                    "jitter": 0.0,
                    "face_detected": False,
                })

    total_frames = len(frames_bgr)
    face_detection_rate = round((detected_count / total_frames) * 100.0, 1) if total_frames else 0.0
    valid_mars = [m for m in mar_values if m is not None]
    valid_ears = [e for e in ear_values if e is not None]

    # Simple blink estimation from EAR dips below 0.20
    blink_count = 0
    if len(valid_ears) > 5:
        in_blink = False
        ear_thresh = max(0.16, float(np.percentile(valid_ears, 15)) * 0.92)
        for e in ear_values:
            if e is None:
                in_blink = False
                continue
            if e < ear_thresh and not in_blink:
                in_blink = True
                blink_count += 1
            elif e >= ear_thresh + 0.03:
                in_blink = False

    duration = float(timestamps[-1] - timestamps[0]) if len(timestamps) > 1 else 0.0
    blink_rate_per_min = round((blink_count / duration) * 60.0, 1) if duration > 2.0 else None

    return {
        "available": True,
        "method": method,
        "total_frames_analyzed": total_frames,
        "frames_with_face": detected_count,
        "frames_without_face": total_frames - detected_count,
        "face_detection_rate": face_detection_rate,
        "face_detected": detected_count > 0,
        "max_faces_detected": max_faces_seen,
        "avg_faces_when_present": round(total_faces_acc / detected_count, 2) if detected_count else 0.0,
        "failed_timestamps": failed_timestamps[:40],
        "mouth_metrics": {
            "mar_min": round(float(np.min(valid_mars)), 4) if valid_mars else None,
            "mar_max": round(float(np.max(valid_mars)), 4) if valid_mars else None,
            "mar_mean": round(float(np.mean(valid_mars)), 4) if valid_mars else None,
            "mar_std": round(float(np.std(valid_mars)), 4) if valid_mars else None,
            "mar_dynamic_range": round(float(np.max(valid_mars) - np.min(valid_mars)), 4) if valid_mars else None,
        },
        "eye_metrics": {
            "ear_mean": round(float(np.mean(valid_ears)), 4) if valid_ears else None,
            "estimated_blinks": blink_count if valid_ears else None,
            "blink_rate_per_min": blink_rate_per_min,
        },
        "frame_results": frame_results,
        "limitation": "Facial landmark detection verifies face presence and tracks geometry only; it cannot independently prove whether a video is authentic or manipulated.",
        "_internal": {
            "candidates": annotated_candidates,
            "mar_values": mar_values,
            "ear_values": ear_values,
            "landmark_jitters": landmark_jitters,
        },
    }


def analyze_single_frame_for_live(frame_bgr: np.ndarray) -> Dict[str, Any]:
    """Lightweight single-frame MediaPipe Face Mesh detector for Live Webcam mode."""
    mp_face_mesh, method = _get_mediapipe_face_mesh()
    h, w = frame_bgr.shape[:2]

    if mp_face_mesh is not None:
        with mp_face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.45,
        ) as face_mesh:
            rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
            res = face_mesh.process(rgb)
            if not res.multi_face_landmarks:
                return {"face_detected": False, "face_count": 0, "mar": 0.0, "method": method, "landmarks": None}

            lm_set = res.multi_face_landmarks[0]
            pts = [(lm.x * w, lm.y * h) for lm in lm_set.landmark]
            mar, inner_mar = _compute_mar(pts)
            xs = [lm.x for lm in lm_set.landmark]
            ys = [lm.y for lm in lm_set.landmark]
            bbox = {
                "x": round(max(0.0, min(xs)), 4),
                "y": round(max(0.0, min(ys)), 4),
                "w": round(min(1.0, max(xs)) - max(0.0, min(xs)), 4),
                "h": round(min(1.0, max(ys)) - max(0.0, min(ys)), 4),
            }
            return {
                "face_detected": True,
                "face_count": len(res.multi_face_landmarks),
                "mar": round(mar, 4),
                "inner_mar": round(inner_mar, 4),
                "method": method,
                "bbox": bbox,
                "mouth_outer": [[round(lm_set.landmark[i].x, 4), round(lm_set.landmark[i].y, 4)] for i in OUTER_LIP_LOOP],
                "mouth_inner": [[round(lm_set.landmark[i].x, 4), round(lm_set.landmark[i].y, 4)] for i in INNER_LIP_LOOP],
                "face_oval": [[round(lm_set.landmark[i].x, 4), round(lm_set.landmark[i].y, 4)] for i in FACE_OVAL],
                "left_eye": [[round(lm_set.landmark[i].x, 4), round(lm_set.landmark[i].y, 4)] for i in LEFT_EYE],
                "right_eye": [[round(lm_set.landmark[i].x, 4), round(lm_set.landmark[i].y, 4)] for i in RIGHT_EYE],
            }

    # Haar fallback
    gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    faces = cascade.detectMultiScale(gray, 1.15, 5, minSize=(60, 60))
    if len(faces) == 0:
        return {"face_detected": False, "face_count": 0, "mar": 0.0, "method": method, "landmarks": None}
    x, y, bw, bh = max(faces, key=lambda b: b[2] * b[3])
    mouth_roi = gray[int(y + bh * 0.62):int(y + bh * 0.92), int(x + bw * 0.2):int(x + bw * 0.8)]
    mar_proxy = float(np.std(mouth_roi) / 100.0) if mouth_roi.size else 0.0
    return {
        "face_detected": True,
        "face_count": int(len(faces)),
        "mar": round(mar_proxy, 4),
        "inner_mar": round(mar_proxy, 4),
        "method": method,
        "bbox": {"x": round(x / w, 4), "y": round(y / h, 4), "w": round(bw / w, 4), "h": round(bh / h, 4)},
        "mouth_outer": None,
        "mouth_inner": None,
        "face_oval": None,
        "left_eye": None,
        "right_eye": None,
    }
