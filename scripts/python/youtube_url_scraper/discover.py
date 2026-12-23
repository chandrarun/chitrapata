"""YouTube candidate discovery via Playwright browser (primary)."""

from __future__ import annotations

from typing import Optional

from browser import YoutubeBrowser, search_query
from models import CatalogueMovie, DiscoverOutcome, YoutubeCandidate

# Re-export for callers / tests
build_search_query = search_query


def discover_candidates(
    movie: CatalogueMovie,
    browser: YoutubeBrowser,
    *,
    max_results: int = 8,
    enrich_top_k: int = 3,
) -> DiscoverOutcome:
    """Primary path: open YouTube in browser, search, scrape SERP + top watch pages."""
    return browser.discover_for_movie(
        movie,
        max_results=max_results,
        enrich_top_k=enrich_top_k,
    )


def discover_candidates_list(
    movie: CatalogueMovie,
    browser: YoutubeBrowser,
    *,
    max_results: int = 8,
) -> list[YoutubeCandidate]:
    """Convenience when caller only needs the candidate list (ignores blocked)."""
    outcome = discover_candidates(movie, browser, max_results=max_results)
    return outcome.candidates
