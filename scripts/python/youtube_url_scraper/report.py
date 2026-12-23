"""Write run report JSON under docs/."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from models import RunStats

ROOT = Path(__file__).resolve().parents[3]
REPORT_PATH = ROOT / "docs" / "youtube-url-scraper-report.json"


def write_report(
    stats: RunStats,
    *,
    dry_run: bool,
    missing_only: bool,
    headed: bool,
    year: Optional[int],
    limit: Optional[int],
    run_id: Optional[str] = None,
    stopped: bool = False,
) -> Path:
    payload: dict[str, Any] = {
        "at": datetime.now(timezone.utc).isoformat(),
        "source": "youtube_url_scraper",
        "runId": run_id,
        "dryRun": dry_run,
        "missingOnly": missing_only,
        "headed": headed,
        "year": year,
        "limit": limit,
        "stopped": stopped,
        "processed": stats.processed,
        "verified": stats.verified,
        "rejected": stats.rejected,
        "written": stats.written,
        "missing": stats.missing,
        "blocked": stats.blocked,
        "failed": stats.failed,
        "skippedRejected": stats.skipped_rejected,
        "skippedExisting": stats.skipped_existing,
        "samplesVerified": stats.samples_verified[:40],
        "samplesRejected": stats.samples_rejected[:40],
        "samplesBlocked": stats.samples_blocked[:40],
        "errors": stats.errors[:50],
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    return REPORT_PATH
