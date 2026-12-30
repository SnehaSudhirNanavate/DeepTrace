import json
import os
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
SCREENSHOTS_DIR = DATA_DIR / "screenshots"
DB_PATH = DATA_DIR / "deeptrace.db"


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)


def get_connection() -> sqlite3.Connection:
    ensure_dirs()
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analyses (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                analysis_type TEXT NOT NULL DEFAULT 'video',
                created_at TEXT NOT NULL,
                duration REAL,
                file_size INTEGER,
                overall_classification TEXT NOT NULL,
                lip_sync_score REAL,
                av_sync_score REAL,
                audio_score REAL,
                visual_score REAL,
                face_detection_rate REAL,
                summary TEXT,
                result_json TEXT NOT NULL,
                screenshots_dir TEXT
            )
            """
        )
        conn.commit()


def save_analysis(record: Dict[str, Any]) -> None:
    init_db()
    created_at = record.get("created_at") or datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO analyses (
                id, filename, analysis_type, created_at, duration, file_size,
                overall_classification, lip_sync_score, av_sync_score,
                audio_score, visual_score, face_detection_rate,
                summary, result_json, screenshots_dir
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"],
                record["filename"],
                record.get("analysis_type", "video"),
                created_at,
                record.get("duration"),
                record.get("file_size"),
                record["overall_classification"],
                record.get("lip_sync_score"),
                record.get("av_sync_score"),
                record.get("audio_score"),
                record.get("visual_score"),
                record.get("face_detection_rate"),
                record.get("summary", ""),
                json.dumps(record["result_json"]),
                record.get("screenshots_dir"),
            ),
        )
        conn.commit()


def get_all_analyses(limit: int = 100) -> List[Dict[str, Any]]:
    init_db()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, filename, analysis_type, created_at, duration, file_size,
                   overall_classification, lip_sync_score, av_sync_score,
                   audio_score, visual_score, face_detection_rate, summary
            FROM analyses
            ORDER BY datetime(created_at) DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [dict(r) for r in rows]


def get_analysis_by_id(analysis_id: str) -> Optional[Dict[str, Any]]:
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM analyses WHERE id = ?",
            (analysis_id,),
        ).fetchone()
    if not row:
        return None
    data = dict(row)
    try:
        data["result"] = json.loads(data.pop("result_json"))
    except Exception:
        data["result"] = {}
    return data


def delete_analysis(analysis_id: str) -> bool:
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT screenshots_dir FROM analyses WHERE id = ?",
            (analysis_id,),
        ).fetchone()
        if not row:
            return False
        s_dir = row["screenshots_dir"]
        conn.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,))
        conn.commit()
    if s_dir and os.path.isdir(s_dir):
        shutil.rmtree(s_dir, ignore_errors=True)
    return True


def get_dashboard_stats() -> Dict[str, Any]:
    init_db()
    with get_connection() as conn:
        totals = conn.execute(
            """
            SELECT
                COUNT(*) AS total_analyzed,
                SUM(CASE WHEN overall_classification = 'LIKELY AUTHENTIC' THEN 1 ELSE 0 END) AS likely_authentic,
                SUM(CASE WHEN overall_classification = 'SUSPICIOUS / POTENTIALLY MANIPULATED' THEN 1 ELSE 0 END) AS suspicious,
                SUM(CASE WHEN overall_classification = 'INCONCLUSIVE' THEN 1 ELSE 0 END) AS inconclusive,
                AVG(lip_sync_score) AS avg_lip_sync_score,
                AVG(av_sync_score) AS avg_av_sync_score,
                AVG(audio_score) AS avg_audio_score,
                AVG(visual_score) AS avg_visual_score
            FROM analyses
            """
        ).fetchone()

        trend_rows = conn.execute(
            """
            SELECT
                substr(created_at, 1, 10) AS day,
                COUNT(*) AS count,
                SUM(CASE WHEN overall_classification = 'LIKELY AUTHENTIC' THEN 1 ELSE 0 END) AS authentic,
                SUM(CASE WHEN overall_classification = 'SUSPICIOUS / POTENTIALLY MANIPULATED' THEN 1 ELSE 0 END) AS suspicious,
                SUM(CASE WHEN overall_classification = 'INCONCLUSIVE' THEN 1 ELSE 0 END) AS inconclusive
            FROM analyses
            GROUP BY day
            ORDER BY day DESC
            LIMIT 14
            """
        ).fetchall()

    return {
        "total_analyzed": int(totals["total_analyzed"] or 0),
        "likely_authentic": int(totals["likely_authentic"] or 0),
        "suspicious": int(totals["suspicious"] or 0),
        "inconclusive": int(totals["inconclusive"] or 0),
        "avg_lip_sync_score": round(totals["avg_lip_sync_score"], 1) if totals["avg_lip_sync_score"] is not None else None,
        "avg_av_sync_score": round(totals["avg_av_sync_score"], 1) if totals["avg_av_sync_score"] is not None else None,
        "avg_audio_score": round(totals["avg_audio_score"], 1) if totals["avg_audio_score"] is not None else None,
        "avg_visual_score": round(totals["avg_visual_score"], 1) if totals["avg_visual_score"] is not None else None,
        "daily_trend": [dict(r) for r in reversed(trend_rows)],
    }
