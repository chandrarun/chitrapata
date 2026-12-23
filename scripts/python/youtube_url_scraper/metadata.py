"""YouTube URL / id helpers (no media download)."""

from __future__ import annotations

from typing import Optional
from urllib.parse import parse_qs, urlparse

from models import YoutubeCandidate


def youtube_id_from_url(url: str) -> Optional[str]:
    try:
        u = urlparse(url)
        host = (u.hostname or "").lower()
        if "youtu.be" in host:
            return (u.path or "/").lstrip("/").split("/")[0] or None
        if "youtube.com" in host:
            v = parse_qs(u.query).get("v", [None])[0]
            if v:
                return v
            parts = [p for p in (u.path or "").split("/") if p]
            if len(parts) >= 2 and parts[0] in ("embed", "shorts", "v"):
                return parts[1]
    except Exception:
        return None
    return None


def enrich_candidate(candidate: YoutubeCandidate) -> YoutubeCandidate:
    """No-op identity: browser discovery already enriches top candidates.

    Kept for API compatibility; does not call yt-dlp.
    """
    return candidate
