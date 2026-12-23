"""Live progress + cooperative stop for Intelligence kickstart."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_PROGRESS = ROOT / "docs" / "youtube-url-scraper-progress.json"
DEFAULT_STOP = ROOT / "docs" / "youtube-url-scraper.stop"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class ProgressTracker:
    def __init__(
        self,
        *,
        run_id: str,
        progress_file: Optional[Path] = None,
        stop_file: Optional[Path] = None,
        year: Optional[int] = None,
        dry_run: bool = False,
        headed: bool = False,
        total: int = 0,
    ) -> None:
        self.run_id = run_id
        self.progress_file = Path(progress_file) if progress_file else DEFAULT_PROGRESS
        self.stop_file = Path(stop_file) if stop_file else DEFAULT_STOP
        self.year = year
        self.dry_run = dry_run
        self.headed = headed
        self.total = total
        self.index = 0
        self.status = "running"
        self.phase = "starting"
        self.current_movie: Optional[dict[str, Any]] = None
        self.recent_outcomes: list[dict[str, Any]] = []
        self.counters: dict[str, int] = {
            "processed": 0,
            "verified": 0,
            "written": 0,
            "rejected": 0,
            "missing": 0,
            "blocked": 0,
            "failed": 0,
            "skippedRejected": 0,
            "skippedExisting": 0,
        }

    def clear_stop_file(self) -> None:
        try:
            if self.stop_file.exists():
                self.stop_file.unlink()
        except OSError:
            pass

    def stop_requested(self) -> bool:
        return self.stop_file.exists()

    def snapshot(self) -> dict[str, Any]:
        return {
            "runId": self.run_id,
            "status": self.status,
            "year": self.year,
            "dryRun": self.dry_run,
            "headed": self.headed,
            "index": self.index,
            "total": self.total,
            "currentMovie": self.current_movie,
            "phase": self.phase,
            "recentOutcomes": self.recent_outcomes[-10:],
            "counters": dict(self.counters),
            "updatedAt": _now(),
        }

    def emit(self) -> None:
        payload = self.snapshot()
        self.progress_file.parent.mkdir(parents=True, exist_ok=True)
        self.progress_file.write_text(
            json.dumps(payload, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        # One-line protocol for API parsers
        print(f"PROGRESS|{json.dumps(payload, ensure_ascii=False)}", flush=True)

    def begin_film(self, *, index: int, movie_id: str, title_en: str, year: Optional[int]) -> None:
        self.index = index
        self.phase = "searching"
        self.current_movie = {"id": movie_id, "titleEn": title_en, "year": year}
        self.emit()

    def set_phase(self, phase: str) -> None:
        self.phase = phase
        self.emit()

    def add_outcome(
        self,
        *,
        movie: str,
        year: Optional[int],
        outcome: str,
        reason: Optional[str] = None,
        video_id: Optional[str] = None,
    ) -> None:
        row: dict[str, Any] = {"movie": movie, "year": year, "outcome": outcome}
        if reason:
            row["reason"] = reason
        if video_id:
            row["videoId"] = video_id
        self.recent_outcomes.append(row)
        if len(self.recent_outcomes) > 10:
            self.recent_outcomes = self.recent_outcomes[-10:]
        self.emit()

    def finish(self, status: str) -> None:
        self.status = status
        self.phase = "idle"
        self.current_movie = None
        self.emit()
