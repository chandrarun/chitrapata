#!/usr/bin/env python3
"""
YouTube URL scraper with movie-detail verification (Playwright browser).

  python scrape_full_movies.py --dry-run --year=2020 --limit=5
  python scrape_full_movies.py --dry-run --limit=2 --headed
  python scrape_full_movies.py --year=2020 --missing-only

Never downloads media. Writes PENDING FULL_MOVIE rows only (never auto-approves).
Headless by default; --headed shows the browser for debugging.
Emits PROGRESS|{json} lines and docs/youtube-url-scraper-progress.json for Intelligence.
"""

from __future__ import annotations

import argparse
import sys
import time
import uuid

from browser import YoutubeBrowser
from db import connect, fetch_eligible_movies, insert_pending_full_movie, load_env
from discover import discover_candidates
from models import RunStats
from progress import ProgressTracker
from report import write_report
from verify import pick_best


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Scrape & verify YouTube full-movie URLs for Chitrapata (browser)"
    )
    p.add_argument("--dry-run", action="store_true", help="Discover + verify only; no DB writes")
    p.add_argument(
        "--missing-only",
        action="store_true",
        help="Only films without APPROVED/PENDING FULL_MOVIE (default unless --refresh)",
    )
    p.add_argument(
        "--refresh",
        action="store_true",
        help="Allow re-search when PENDING exists; still never auto-approve",
    )
    p.add_argument("--limit", type=int, default=None, help="Max movies to process")
    p.add_argument("--year", type=int, default=None, help="Filter by catalogue year")
    p.add_argument(
        "--headed",
        action="store_true",
        help="Show browser window (debug); default is headless",
    )
    p.add_argument("--run-id", type=str, default=None, help="Correlate progress with API run")
    p.add_argument("--progress-file", type=str, default=None, help="Path to progress JSON")
    p.add_argument("--stop-file", type=str, default=None, help="Path to cooperative stop flag")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    load_env()
    dry_run = bool(args.dry_run)
    missing_only = not bool(args.refresh)
    headed = bool(args.headed)
    headless = not headed
    run_id = (args.run_id or str(uuid.uuid4())).strip()
    stopped = False

    print("Chitrapata -> YouTube URL Scraper (browser verify before update)")
    print(
        f"Mode: {'dry-run' if dry_run else 'apply'} | "
        f"{'missing-only' if missing_only else 'refresh'} | "
        f"{'headed' if headed else 'headless'}"
        f"{f' | limit={args.limit}' if args.limit else ''}"
        f"{f' | year={args.year}' if args.year else ''}"
        f" | runId={run_id[:8]}"
    )
    print("")

    stats = RunStats()
    try:
        conn = connect()
    except SystemExit as e:
        print(e, file=sys.stderr)
        return 1

    progress = ProgressTracker(
        run_id=run_id,
        progress_file=args.progress_file,
        stop_file=args.stop_file,
        year=args.year,
        dry_run=dry_run,
        headed=headed,
        total=0,
    )
    progress.clear_stop_file()
    progress.emit()

    try:
        movies = fetch_eligible_movies(
            conn,
            missing_only=missing_only,
            year=args.year,
            limit=args.limit,
        )
        progress.total = len(movies)
        progress.emit()
        print(f"Eligible films: {len(movies)}")
        print("")

        try:
            browser_cm = YoutubeBrowser(headless=headless)
        except RuntimeError as e:
            print(str(e), file=sys.stderr)
            progress.finish("failed")
            return 1

        with browser_cm as browser:
            for i, movie in enumerate(movies, start=1):
                if progress.stop_requested():
                    stopped = True
                    print("  stop requested — finishing after current batch position")
                    break

                progress.begin_film(
                    index=i,
                    movie_id=movie.id,
                    title_en=movie.title_en,
                    year=movie.year,
                )
                stats.processed += 1
                progress.counters["processed"] = stats.processed

                try:
                    progress.set_phase("searching")
                    outcome = discover_candidates(movie, browser, max_results=8, enrich_top_k=3)
                    if outcome.blocked:
                        stats.blocked += 1
                        progress.counters["blocked"] = stats.blocked
                        reason = outcome.block_reason or "blocked"
                        print(
                            f"  blocked - {movie.title_en} ({movie.year or '?'}) "
                            f"({reason}) - continuing"
                        )
                        if len(stats.samples_blocked) < 40:
                            stats.samples_blocked.append(
                                {
                                    "movie": movie.title_en,
                                    "year": movie.year,
                                    "reason": reason,
                                }
                            )
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="blocked",
                            reason=reason,
                        )
                        time.sleep(2.0)
                        continue

                    raw = outcome.candidates
                    if not raw:
                        stats.missing += 1
                        progress.counters["missing"] = stats.missing
                        print(f"  . no candidate - {movie.title_en} ({movie.year or '?'})")
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="skipped",
                            reason="no_candidate",
                        )
                        time.sleep(2.0)
                        continue

                    progress.set_phase("verifying")
                    best, all_results = pick_best(movie, raw)

                    for vr in all_results:
                        if vr.passed:
                            continue
                        stats.rejected += 1
                        progress.counters["rejected"] = stats.rejected
                        if len(stats.samples_rejected) < 40 and vr.candidate:
                            stats.samples_rejected.append(
                                {
                                    "movie": movie.title_en,
                                    "year": movie.year,
                                    "videoId": vr.candidate.video_id,
                                    "hitTitle": vr.candidate.title,
                                    "score": vr.score,
                                    "reason": vr.reason,
                                }
                            )

                    if not best or not best.candidate:
                        print(f"  x no verified match - {movie.title_en} ({movie.year or '?'})")
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="skipped",
                            reason="no_verified_match",
                        )
                        time.sleep(2.0)
                        continue

                    stats.verified += 1
                    progress.counters["verified"] = stats.verified
                    cand = best.candidate
                    print(
                        f"  OK verified {movie.title_en} -> {cand.video_id} "
                        f"score={best.score} ({best.reason})"
                    )
                    stats.samples_verified.append(
                        {
                            "movie": movie.title_en,
                            "year": movie.year,
                            "videoId": cand.video_id,
                            "hitTitle": cand.title,
                            "score": best.score,
                            "reason": best.reason,
                        }
                    )

                    if dry_run:
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="verified",
                            reason=best.reason,
                            video_id=cand.video_id,
                        )
                        time.sleep(2.0)
                        continue

                    progress.set_phase("writing")
                    wr = insert_pending_full_movie(conn, movie, cand)
                    if wr.status == "written":
                        stats.written += 1
                        progress.counters["written"] = stats.written
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="verified",
                            reason="written_pending",
                            video_id=cand.video_id,
                        )
                    elif wr.status == "skipped_rejected":
                        stats.skipped_rejected += 1
                        progress.counters["skippedRejected"] = stats.skipped_rejected
                        print(f"    skip rejected URL for {movie.title_en}")
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="skipped",
                            reason="rejected_url",
                            video_id=cand.video_id,
                        )
                    elif wr.status == "skipped_existing":
                        stats.skipped_existing += 1
                        progress.counters["skippedExisting"] = stats.skipped_existing
                        print(f"    skip existing URL for {movie.title_en}")
                        progress.add_outcome(
                            movie=movie.title_en,
                            year=movie.year,
                            outcome="skipped",
                            reason="existing_url",
                            video_id=cand.video_id,
                        )

                    time.sleep(2.5)
                except Exception as ex:  # noqa: BLE001
                    stats.failed += 1
                    progress.counters["failed"] = stats.failed
                    stats.errors.append(f"{movie.title_en}: {ex}")
                    print(f"  FAIL {movie.title_en}: {ex}", file=sys.stderr)
                    progress.add_outcome(
                        movie=movie.title_en,
                        year=movie.year,
                        outcome="failed",
                        reason=str(ex)[:200],
                    )
                    time.sleep(2.0)
    finally:
        conn.close()

    final_status = "stopped" if stopped else "completed"
    progress.finish(final_status)

    path = write_report(
        stats,
        dry_run=dry_run,
        missing_only=missing_only,
        headed=headed,
        year=args.year,
        limit=args.limit,
        run_id=run_id,
        stopped=stopped,
    )

    print("")
    print("-- Summary --")
    print(
        f"Processed: {stats.processed} | verified: {stats.verified} | rejected: {stats.rejected} | "
        f"written: {stats.written} | no hit: {stats.missing} | blocked: {stats.blocked} | "
        f"failed: {stats.failed} | skipped rejected: {stats.skipped_rejected} | "
        f"skipped existing: {stats.skipped_existing}"
        f"{' | STOPPED' if stopped else ''}"
    )
    print(f"Report: {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
