"""
Filmmaking Learning Hub — browser discovery (no YouTube Data API).

Opens youtube.com, searches for seeded educational sources / craft topics,
scrapes video cards, and writes PENDING_REVIEW FilmmakingVideo rows.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from browser import YoutubeBrowser
from db import connect, load_env

ROOT = Path(__file__).resolve().parents[3]
PROGRESS_FILE = ROOT / "docs" / "filmmaking-scraper-progress.json"
STOP_FILE = ROOT / "docs" / "filmmaking-scraper.stop"
REPORT_FILE = ROOT / "docs" / "filmmaking-scraper-report.json"

SLUG_RE = re.compile(r"[^a-z0-9]+")


def slugify(text: str) -> str:
    s = SLUG_RE.sub("-", (text or "").lower()).strip("-")
    return (s or "filmmaking")[:80]


def emit_progress(payload: dict) -> None:
    line = "PROGRESS|" + json.dumps(payload, ensure_ascii=False)
    print(line, flush=True)
    try:
        PROGRESS_FILE.parent.mkdir(parents=True, exist_ok=True)
        PROGRESS_FILE.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    except Exception:
        pass


def stop_requested() -> bool:
    return STOP_FILE.exists()


def clear_stop() -> None:
    try:
        if STOP_FILE.exists():
            STOP_FILE.unlink()
    except Exception:
        pass


def youtube_handle_from_url(url: str) -> Optional[str]:
    if not url:
        return None
    m = re.search(r"youtube\.com/@([\w.-]+)", url, re.I)
    if m:
        return m.group(1)
    return None


def channel_videos_url(url: str) -> Optional[str]:
    handle = youtube_handle_from_url(url)
    if handle:
        return f"https://www.youtube.com/@{handle}/videos"
    return None


def unique_slug(cur, base: str) -> str:
    slug = slugify(base)[:80]
    n = 0
    while True:
        cur.execute('SELECT 1 FROM "FilmmakingVideo" WHERE slug = %s', (slug,))
        if not cur.fetchone():
            return slug
        n += 1
        slug = f"{slugify(base)[:70]}-{n}"


def load_sources_and_depts(conn, *, trusted_only: bool):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, name, "websiteUrl", "youtubeChannelId", departments, active
            FROM "FilmmakingEducationalSource"
            WHERE active = true
            ORDER BY "authorityLevel" DESC NULLS LAST, name ASC
            """
        )
        sources = [
            {
                "id": r[0],
                "name": r[1],
                "websiteUrl": r[2] or "",
                "youtubeChannelId": r[3],
                "departments": list(r[4] or []),
                "active": r[5],
            }
            for r in cur.fetchall()
        ]
        cur.execute(
            """
            SELECT id, code, "nameEn"
            FROM "FilmmakingDepartment"
            WHERE "isActive" = true
            ORDER BY "displayOrder" ASC
            """
        )
        depts = [{"id": r[0], "code": r[1], "nameEn": r[2]} for r in cur.fetchall()]
    if trusted_only:
        # Prefer sources that look like YouTube educators / have YT URLs
        ytish = [s for s in sources if "youtube.com" in (s["websiteUrl"] or "").lower() or s["youtubeChannelId"]]
        if ytish:
            sources = ytish
    return sources, depts


def build_jobs(sources, depts, *, max_queries: int) -> list[dict]:
    jobs: list[dict] = []
    for src in sources:
        ch = channel_videos_url(src["websiteUrl"])
        if ch:
            jobs.append(
                {
                    "kind": "channel",
                    "query": ch,
                    "source": src,
                    "dept": None,
                    "label": f"Channel {src['name']}",
                }
            )
        # Source-name searches per related department (or all)
        related = src.get("departments") or []
        target_depts = [d for d in depts if d["code"] in related] if related else depts
        for dept in target_depts[:2]:
            q = f"{src['name']} {dept['nameEn']} filmmaking tutorial"
            jobs.append(
                {
                    "kind": "search",
                    "query": q,
                    "source": src,
                    "dept": dept,
                    "label": q,
                }
            )
        if len(jobs) >= max_queries:
            break
    return jobs[:max_queries]


def insert_video(conn, *, cand, source, dept, reason: str) -> str:
    """Insert PENDING_REVIEW video; return 'created'|'duplicate'|'error'."""
    vid = cand.video_id
    title = (cand.title or "").strip()[:500]
    if not vid or not title:
        return "error"
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id FROM "FilmmakingVideo"
            WHERE platform = 'YOUTUBE' AND "externalVideoId" = %s
            """,
            (vid,),
        )
        if cur.fetchone():
            return "duplicate"

        slug = unique_slug(cur, title)
        video_id = str(uuid.uuid4())
        watch = f"https://www.youtube.com/watch?v={vid}"
        embed = f"https://www.youtube.com/embed/{vid}"
        thumb = f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
        desc = (cand.description or "")[:8000] or None
        now = datetime.now(timezone.utc)

        cur.execute(
            """
            INSERT INTO "FilmmakingVideo" (
              id, title, "titleEn", slug, description, "descriptionEn",
              platform, "externalVideoId", "videoUrl", "embedUrl", "thumbnailUrl",
              "channelName", language, "languageConfidence", "durationSeconds",
              "contentType", "qualityScore", "relevanceScore", "isEducational",
              status, "sourceId", "sourceUrl", "discoveredAt", "lastCheckedAt",
              "classificationReason", "createdAt", "updatedAt"
            ) VALUES (
              %s,%s,%s,%s,%s,%s,
              'YOUTUBE',%s,%s,%s,%s,
              %s,'ENGLISH',0.7,%s,
              'TUTORIAL',55,60,true,
              'PENDING_REVIEW',%s,%s,%s,%s,
              %s,%s,%s
            )
            """,
            (
                video_id,
                title,
                title,
                slug,
                desc,
                desc,
                vid,
                watch,
                embed,
                thumb,
                cand.channel,
                cand.duration_seconds,
                source["id"] if source else None,
                watch,
                now,
                now,
                reason,
                now,
                now,
            ),
        )

        if dept:
            cur.execute(
                """
                INSERT INTO "FilmmakingVideoDepartment" (id, "videoId", "departmentId", "confidenceScore", "createdAt")
                VALUES (%s,%s,%s,0.8,%s)
                ON CONFLICT DO NOTHING
                """,
                (str(uuid.uuid4()), video_id, dept["id"], now),
            )

        cur.execute(
            """
            INSERT INTO "FilmmakingVideoEvidence" (
              id, "videoId", "evidenceType", "sourceUrl", "evidenceText", "confidenceScore", "retrievedAt", "createdAt"
            ) VALUES (%s,%s,'SOURCE_METADATA',%s,%s,0.85,%s,%s)
            """,
            (
                str(uuid.uuid4()),
                video_id,
                watch,
                f"Browser scrape from YouTube for source {source['name'] if source else 'search'}: {title}",
                now,
                now,
            ),
        )
    conn.commit()
    return "created"


def _scrape_allowed() -> bool:
    """Never allow browser scrape in production; opt-in elsewhere via env."""
    import os

    if (os.environ.get("NODE_ENV") or "").lower() == "production":
        return False
    flag = (os.environ.get("FILMMAKING_BROWSER_SCRAPE_ENABLED") or "").strip().lower()
    return flag in ("1", "true", "yes")


def main() -> int:
    parser = argparse.ArgumentParser(description="Scrape filmmaking tutorials from YouTube (browser)")
    parser.add_argument("--limit", type=int, default=24, help="Max search/channel jobs")
    parser.add_argument("--per-query", type=int, default=5, help="Videos per search")
    parser.add_argument("--trusted-only", action="store_true", default=True)
    parser.add_argument("--all-sources", action="store_true", help="Include non-YouTube registry sources")
    parser.add_argument("--headed", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    load_env()
    if not _scrape_allowed():
        msg = (
            "Filmmaking browser scrape is disabled (production or FILMMAKING_BROWSER_SCRAPE_ENABLED not set). "
            "Submit URLs via Admin Filmmaking Library. See docs/filmmaking-youtube-compliance-audit.md"
        )
        print(msg, file=sys.stderr)
        emit_progress(
            {
                "status": "failed",
                "phase": "disabled",
                "error": msg,
                "counters": {
                    "queryCount": 0,
                    "discoveredCount": 0,
                    "educationalCount": 0,
                    "duplicateCount": 0,
                    "reviewCount": 0,
                    "approvedCount": 0,
                    "rejectedCount": 0,
                },
            }
        )
        return 2

    clear_stop()
    trusted_only = not args.all_sources

    counters = {
        "queryCount": 0,
        "discoveredCount": 0,
        "educationalCount": 0,
        "duplicateCount": 0,
        "reviewCount": 0,
        "approvedCount": 0,
        "rejectedCount": 0,
        "blocked": 0,
        "failed": 0,
    }
    recent: list[dict] = []
    run_id = str(uuid.uuid4())

    def progress(*, index: int, total: int, phase: str, current: str | None = None, status: str = "running", error: str | None = None):
        payload = {
            "runId": run_id,
            "status": status,
            "action": "discovery",
            "phase": phase,
            "index": index,
            "total": total,
            "currentLabel": current,
            "counters": counters,
            "recentOutcomes": recent[-20:],
            "error": error,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        emit_progress(payload)

    conn = connect()
    try:
        sources, depts = load_sources_and_depts(conn, trusted_only=trusted_only)
        if not sources:
            progress(index=0, total=0, phase="failed", status="failed", error="No active filmmaking sources seeded")
            return 1
        jobs = build_jobs(sources, depts, max_queries=max(1, args.limit))
        total = len(jobs)
        progress(index=0, total=total, phase="starting", current="Launching Chromium…")

        with YoutubeBrowser(headless=not args.headed) as browser:
            for i, job in enumerate(jobs, start=1):
                if stop_requested():
                    progress(index=i - 1, total=total, phase="stopped", status="stopped", current="Stopped by admin")
                    break

                counters["queryCount"] += 1
                progress(index=i, total=total, phase=job["kind"], current=job["label"][:120])

                if job["kind"] == "channel":
                    outcome = browser.scrape_channel_videos(job["query"], max_results=args.per_query)
                else:
                    outcome = browser.search_results(job["query"], max_results=args.per_query, enrich_top_k=1)

                if outcome.blocked:
                    counters["blocked"] += 1
                    recent.append({"title": job["label"], "outcome": "blocked", "reason": outcome.block_reason})
                    time.sleep(1.5)
                    continue

                for cand in outcome.candidates:
                    if stop_requested():
                        break
                    counters["discoveredCount"] += 1
                    title = (cand.title or "").strip()
                    if re.fullmatch(r"\d{1,2}:\d{2}(?::\d{2})?", title) or len(title) < 4:
                        continue
                    # Light educational gate: title should look like learning content
                    title_l = title.lower()
                    if any(x in title_l for x in ("trailer", "full movie", "reaction", "music video", "song ")):
                        if not any(x in title_l for x in ("tutorial", "how to", "lesson", "breakdown", "analysis", "masterclass")):
                            recent.append({"title": cand.title, "outcome": "rejected", "reason": "entertainment-like"})
                            continue

                    counters["educationalCount"] += 1
                    reason = (
                        f"Browser scrape · source={job['source']['name']} · "
                        f"via={job['kind']} · query={job['label'][:120]}"
                    )
                    if args.dry_run:
                        recent.append({"title": cand.title, "outcome": "dry_run"})
                        continue

                    try:
                        result = insert_video(
                            conn,
                            cand=cand,
                            source=job["source"],
                            dept=job.get("dept"),
                            reason=reason,
                        )
                    except Exception as exc:  # noqa: BLE001
                        counters["failed"] += 1
                        recent.append({"title": cand.title or cand.video_id, "outcome": "error", "reason": str(exc)[:160]})
                        conn.rollback()
                        continue

                    if result == "duplicate":
                        counters["duplicateCount"] += 1
                        recent.append({"title": cand.title, "outcome": "duplicate"})
                    elif result == "created":
                        counters["reviewCount"] += 1
                        recent.append({"title": cand.title, "outcome": "pending_review"})
                    else:
                        counters["failed"] += 1

                time.sleep(1.2)

        status = "stopped" if stop_requested() else "completed"
        progress(index=total, total=total, phase="done", status=status, current="Run finished")
        REPORT_FILE.write_text(
            json.dumps({"runId": run_id, "status": status, "counters": counters, "recent": recent[-40:]}, indent=2),
            encoding="utf-8",
        )
        return 0
    except Exception as exc:  # noqa: BLE001
        progress(index=0, total=0, phase="failed", status="failed", error=str(exc)[:400])
        print(f"ERROR|{exc}", flush=True)
        return 1
    finally:
        clear_stop()
        conn.close()


if __name__ == "__main__":
    sys.exit(main())
