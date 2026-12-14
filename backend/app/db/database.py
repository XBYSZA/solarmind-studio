import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DB_DIR = Path(__file__).resolve().parent.parent.parent / "data"
DB_PATH = DB_DIR / "solarmind.db"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS analysis_runs (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    mode TEXT NOT NULL,
    params_json TEXT NOT NULL,
    kpi_json TEXT NOT NULL,
    summary_json TEXT NOT NULL,
    report_markdown TEXT NOT NULL
);
"""


def _connect() -> sqlite3.Connection:
    DB_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.executescript(_SCHEMA)


def save_run(
    *,
    run_id: str,
    mode: str,
    params: dict[str, Any],
    kpi: dict[str, Any],
    summary: dict[str, Any],
    report_markdown: str,
) -> str:
    with _connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO analysis_runs
              (id, created_at, mode, params_json, kpi_json, summary_json, report_markdown)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                datetime.now(timezone.utc).isoformat(),
                mode,
                json.dumps(params, ensure_ascii=False),
                json.dumps(kpi, ensure_ascii=False),
                json.dumps(summary, ensure_ascii=False),
                report_markdown,
            ),
        )
    return run_id


def list_runs(limit: int = 20) -> list[dict[str, Any]]:
    with _connect() as conn:
        rows = conn.execute(
            """
            SELECT id, created_at, mode, params_json, kpi_json, summary_json
            FROM analysis_runs
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [
        {
            "id": r["id"],
            "created_at": r["created_at"],
            "mode": r["mode"],
            "params": json.loads(r["params_json"]),
            "kpi": json.loads(r["kpi_json"]),
            "summary": json.loads(r["summary_json"]),
        }
        for r in rows
    ]


def get_run(run_id: str) -> dict[str, Any] | None:
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM analysis_runs WHERE id = ?", (run_id,)
        ).fetchone()
    if not row:
        return None
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "mode": row["mode"],
        "params": json.loads(row["params_json"]),
        "kpi": json.loads(row["kpi_json"]),
        "summary": json.loads(row["summary_json"]),
        "report_markdown": row["report_markdown"],
    }
