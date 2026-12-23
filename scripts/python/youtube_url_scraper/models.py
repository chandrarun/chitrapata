"""Shared types for catalogue movies and YouTube candidates."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


@dataclass
class CatalogueMovie:
    id: str
    title_en: str
    title_kn: Optional[str]
    year: Optional[int]


@dataclass
class YoutubeCandidate:
    video_id: str
    url: str
    title: str
    channel: Optional[str] = None
    duration_seconds: Optional[int] = None
    description: Optional[str] = None
    # browser_serp | browser_watch | yt_dlp (fallback only)
    source: str = "browser_serp"
    rank_hint: Optional[int] = None


@dataclass
class DiscoverOutcome:
    """Result of browser discovery for one film."""

    candidates: list[YoutubeCandidate] = field(default_factory=list)
    blocked: bool = False
    block_reason: Optional[str] = None


@dataclass
class VerificationResult:
    passed: bool
    score: int
    reason: str
    movie: CatalogueMovie
    candidate: Optional[YoutubeCandidate] = None


@dataclass
class WriteResult:
    status: str  # written | skipped_rejected | skipped_existing | dry_run
    video_id: Optional[str] = None


@dataclass
class RunStats:
    processed: int = 0
    verified: int = 0
    rejected: int = 0
    written: int = 0
    missing: int = 0
    failed: int = 0
    blocked: int = 0
    skipped_rejected: int = 0
    skipped_existing: int = 0
    samples_verified: list = field(default_factory=list)
    samples_rejected: list = field(default_factory=list)
    samples_blocked: list = field(default_factory=list)
    errors: list = field(default_factory=list)
