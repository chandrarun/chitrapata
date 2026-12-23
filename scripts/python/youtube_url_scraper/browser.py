"""Playwright browser automation: YouTube search, SERP scrape, watch enrich."""

from __future__ import annotations

import re
import urllib.parse
from typing import Optional

from models import CatalogueMovie, DiscoverOutcome, YoutubeCandidate

SERP_LIMIT = 8
WATCH_ENRICH_TOP_K = 3
NAV_TIMEOUT_MS = 45_000
BLOCK_HINTS = (
    "captcha",
    "unusual traffic",
    "verify you are",
    "not a bot",
    "recaptcha",
    "before you continue",
)


def search_query(movie: CatalogueMovie) -> str:
    """FR-001a: title + year when known + Kannada + full movie."""
    year = f" {movie.year}" if movie.year else ""
    return f"{movie.title_en}{year} Kannada full movie".strip()


def watch_url(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}"


def parse_duration_text(text: str) -> Optional[int]:
    """Parse 'H:MM:SS' or 'M:SS' into seconds."""
    if not text:
        return None
    cleaned = text.strip()
    m = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", cleaned)
    if not m:
        return None
    parts = [int(p) for p in m.groups() if p is not None]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return None


def _video_id_from_href(href: str) -> Optional[str]:
    if not href:
        return None
    try:
        if href.startswith("/"):
            href = "https://www.youtube.com" + href
        u = urllib.parse.urlparse(href)
        qs = urllib.parse.parse_qs(u.query)
        if "v" in qs and qs["v"]:
            return qs["v"][0]
        parts = [p for p in (u.path or "").split("/") if p]
        if len(parts) >= 2 and parts[0] in ("embed", "shorts", "v"):
            return parts[1]
    except Exception:
        return None
    return None


class YoutubeBrowser:
    """Owns a Playwright Chromium session for one scrape run."""

    def __init__(self, *, headless: bool = True) -> None:
        self.headless = headless
        self._pw = None
        self._browser = None
        self._context = None
        self._page = None

    def __enter__(self) -> "YoutubeBrowser":
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise RuntimeError(
                "playwright is not installed. pip install -r requirements.txt "
                "&& playwright install chromium"
            ) from exc

        self._pw = sync_playwright().start()
        try:
            self._browser = self._pw.chromium.launch(headless=self.headless)
        except Exception as exc:
            self._pw.stop()
            raise RuntimeError(
                f"Failed to launch Chromium: {exc}. Run: playwright install chromium"
            ) from exc

        self._context = self._browser.new_context(
            locale="en-IN",
            viewport={"width": 1280, "height": 900},
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
            ),
        )
        self._page = self._context.new_page()
        self._page.set_default_timeout(NAV_TIMEOUT_MS)
        return self

    def __exit__(self, *args) -> None:
        try:
            if self._context:
                self._context.close()
            if self._browser:
                self._browser.close()
        finally:
            if self._pw:
                self._pw.stop()

    def _try_accept_consent(self) -> None:
        page = self._page
        assert page is not None
        for label in ("Accept all", "Accept All", "I agree", "Agree"):
            try:
                btn = page.get_by_role("button", name=label)
                if btn.count() > 0 and btn.first.is_visible():
                    btn.first.click(timeout=2500)
                    page.wait_for_timeout(800)
                    return
            except Exception:
                continue
        try:
            page.locator('button[aria-label*="Accept"]').first.click(timeout=2000)
            page.wait_for_timeout(800)
        except Exception:
            pass

    def _page_looks_blocked(self) -> Optional[str]:
        page = self._page
        assert page is not None
        try:
            text = (page.inner_text("body", timeout=5000) or "").lower()
        except Exception:
            return "empty_or_timeout"
        for hint in BLOCK_HINTS:
            if hint in text:
                return hint
        try:
            if page.locator('iframe[src*="recaptcha"]').count() > 0:
                return "recaptcha"
        except Exception:
            pass
        return None

    def discover_for_movie(
        self,
        movie: CatalogueMovie,
        *,
        max_results: int = SERP_LIMIT,
        enrich_top_k: int = WATCH_ENRICH_TOP_K,
    ) -> DiscoverOutcome:
        page = self._page
        assert page is not None
        query = search_query(movie)
        encoded = urllib.parse.quote_plus(query)
        url = f"https://www.youtube.com/results?search_query={encoded}"

        try:
            page.goto(url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
            page.wait_for_timeout(1500)
            self._try_accept_consent()
            page.wait_for_timeout(1000)
        except Exception as exc:
            return DiscoverOutcome(blocked=True, block_reason=f"nav_failed:{exc}")

        block = self._page_looks_blocked()
        if block:
            return DiscoverOutcome(blocked=True, block_reason=block)

        serp = self._scrape_serp(max_results=max_results)
        if not serp:
            block = self._page_looks_blocked()
            if block:
                return DiscoverOutcome(blocked=True, block_reason=block)
            return DiscoverOutcome(candidates=[])

        enriched: list[YoutubeCandidate] = []
        for i, cand in enumerate(serp):
            if i < enrich_top_k:
                enriched.append(self._enrich_watch(cand))
            else:
                enriched.append(cand)

        return DiscoverOutcome(candidates=enriched)

    def search_results(
        self,
        query: str,
        *,
        max_results: int = SERP_LIMIT,
        enrich_top_k: int = 2,
    ) -> DiscoverOutcome:
        """Open YouTube search results for an arbitrary query and scrape video cards."""
        page = self._page
        assert page is not None
        q = (query or "").strip()
        if not q:
            return DiscoverOutcome(candidates=[])

        encoded = urllib.parse.quote_plus(q)
        url = f"https://www.youtube.com/results?search_query={encoded}"

        try:
            page.goto(url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
            page.wait_for_timeout(1500)
            self._try_accept_consent()
            page.wait_for_timeout(1000)
        except Exception as exc:
            return DiscoverOutcome(blocked=True, block_reason=f"nav_failed:{exc}")

        block = self._page_looks_blocked()
        if block:
            return DiscoverOutcome(blocked=True, block_reason=block)

        serp = self._scrape_serp(max_results=max_results)
        if not serp:
            block = self._page_looks_blocked()
            if block:
                return DiscoverOutcome(blocked=True, block_reason=block)
            return DiscoverOutcome(candidates=[])

        enriched: list[YoutubeCandidate] = []
        for i, cand in enumerate(serp):
            if i < enrich_top_k:
                enriched.append(self._enrich_watch(cand))
            else:
                enriched.append(cand)
        return DiscoverOutcome(candidates=enriched)

    def scrape_channel_videos(
        self,
        channel_url: str,
        *,
        max_results: int = SERP_LIMIT,
    ) -> DiscoverOutcome:
        """Open a channel /videos page and scrape recent uploads."""
        page = self._page
        assert page is not None
        url = (channel_url or "").strip()
        if not url:
            return DiscoverOutcome(candidates=[])
        if "/videos" not in url and "/@" in url:
            url = url.rstrip("/") + "/videos"
        elif url.rstrip("/").endswith((".com", ".com/")):
            pass

        try:
            page.goto(url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
            page.wait_for_timeout(1800)
            self._try_accept_consent()
            page.wait_for_timeout(1000)
            # Nudge lazy grid without hanging forever
            try:
                page.mouse.wheel(0, 2400)
                page.wait_for_timeout(800)
            except Exception:
                pass
        except Exception as exc:
            return DiscoverOutcome(blocked=True, block_reason=f"nav_failed:{exc}")

        block = self._page_looks_blocked()
        if block:
            return DiscoverOutcome(blocked=True, block_reason=block)

        # Channel pages use ytd-rich-item-renderer; fall back to watch anchors.
        out: list[YoutubeCandidate] = []
        seen: set[str] = set()
        try:
            cards = page.locator("ytd-rich-item-renderer, ytd-grid-video-renderer")
            count = min(cards.count(), max_results + 4)
            for i in range(count):
                if len(out) >= max_results:
                    break
                card = cards.nth(i)
                try:
                    link = card.locator("a#video-title-link, a#video-title").first
                    href = link.get_attribute("href") or ""
                    title = (link.get_attribute("title") or link.inner_text() or "").strip()
                    vid = _video_id_from_href(href)
                    if not vid or not title or vid in seen:
                        continue
                    # Channel grids sometimes expose overlay duration as the link text
                    if re.fullmatch(r"\d{1,2}:\d{2}(?::\d{2})?", title):
                        continue
                    if len(title) < 4:
                        continue
                    seen.add(vid)
                    out.append(
                        YoutubeCandidate(
                            video_id=vid,
                            url=watch_url(vid),
                            title=title,
                            source="browser_channel",
                            rank_hint=len(out) + 1,
                        )
                    )
                except Exception:
                    continue
        except Exception:
            pass

        if not out:
            serp = self._scrape_serp(max_results=max_results)
            return DiscoverOutcome(candidates=serp)

        return DiscoverOutcome(candidates=out)

    def _scrape_serp(self, *, max_results: int) -> list[YoutubeCandidate]:
        page = self._page
        assert page is not None
        out: list[YoutubeCandidate] = []
        seen: set[str] = set()

        renderers = page.locator("ytd-video-renderer")
        count = 0
        try:
            count = min(renderers.count(), max_results + 4)
        except Exception:
            count = 0

        for i in range(count):
            if len(out) >= max_results:
                break
            card = renderers.nth(i)
            try:
                link = card.locator("a#video-title").first
                href = link.get_attribute("href") or ""
                title = (link.get_attribute("title") or link.inner_text() or "").strip()
                vid = _video_id_from_href(href)
                if not vid or not title or vid in seen:
                    continue
                channel = None
                try:
                    channel = (
                        card.locator("ytd-channel-name a").first.inner_text(timeout=1000) or ""
                    ).strip() or None
                except Exception:
                    pass
                duration = None
                try:
                    dur_el = card.locator(
                        "span.ytd-thumbnail-overlay-time-status-renderer, "
                        "#text.ytd-thumbnail-overlay-time-status-renderer"
                    ).first
                    duration = parse_duration_text(dur_el.inner_text(timeout=800) or "")
                except Exception:
                    pass
                seen.add(vid)
                out.append(
                    YoutubeCandidate(
                        video_id=vid,
                        url=watch_url(vid),
                        title=title,
                        channel=channel,
                        duration_seconds=duration,
                        description=None,
                        source="browser_serp",
                        rank_hint=len(out) + 1,
                    )
                )
            except Exception:
                continue

        if not out:
            try:
                anchors = page.locator('a[href*="/watch?v="]')
                n = min(anchors.count(), max_results * 3)
                for i in range(n):
                    if len(out) >= max_results:
                        break
                    a = anchors.nth(i)
                    href = a.get_attribute("href") or ""
                    title = (a.get_attribute("title") or a.inner_text() or "").strip()
                    vid = _video_id_from_href(href)
                    if not vid or not title or vid in seen or len(title) < 3:
                        continue
                    seen.add(vid)
                    out.append(
                        YoutubeCandidate(
                            video_id=vid,
                            url=watch_url(vid),
                            title=title,
                            source="browser_serp",
                            rank_hint=len(out) + 1,
                        )
                    )
            except Exception:
                pass

        return out

    def _enrich_watch(self, candidate: YoutubeCandidate) -> YoutubeCandidate:
        page = self._page
        assert page is not None
        try:
            page.goto(candidate.url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
            page.wait_for_timeout(1200)
            self._try_accept_consent()
            if self._page_looks_blocked():
                return candidate

            title = candidate.title
            try:
                title = (
                    page.locator(
                        "h1.ytd-watch-metadata yt-formatted-string, h1 yt-formatted-string"
                    )
                    .first.inner_text(timeout=4000)
                    or title
                ).strip()
            except Exception:
                pass

            channel = candidate.channel
            try:
                channel = (
                    page.locator("ytd-channel-name a").first.inner_text(timeout=2000)
                    or channel
                    or ""
                ).strip() or channel
            except Exception:
                pass

            description = candidate.description
            try:
                more = page.get_by_role("button", name=re.compile(r"more", re.I))
                if more.count() > 0:
                    more.first.click(timeout=1500)
                    page.wait_for_timeout(400)
            except Exception:
                pass
            try:
                description = (
                    page.locator(
                        "#description-inline-expander, ytd-text-inline-expander"
                    ).first.inner_text(timeout=3000)
                    or ""
                )[:2000] or description
            except Exception:
                pass

            duration = candidate.duration_seconds
            try:
                aria = page.locator(".ytp-time-duration").first.inner_text(timeout=2000)
                parsed = parse_duration_text(aria or "")
                if parsed:
                    duration = parsed
            except Exception:
                pass

            return YoutubeCandidate(
                video_id=candidate.video_id,
                url=candidate.url,
                title=title or candidate.title,
                channel=channel,
                duration_seconds=duration,
                description=description,
                source="browser_watch",
                rank_hint=candidate.rank_hint,
            )
        except Exception:
            return candidate
