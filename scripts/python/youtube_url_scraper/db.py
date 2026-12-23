"""Postgres access: eligible movies + PENDING FULL_MOVIE writes."""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import psycopg
from dotenv import load_dotenv

from models import CatalogueMovie, WriteResult, YoutubeCandidate

ROOT = Path(__file__).resolve().parents[3]  # repo root
LOCAL_DIR = Path(__file__).resolve().parent


def load_env() -> None:
    load_dotenv(ROOT / ".env")
    load_dotenv(LOCAL_DIR / ".env", override=True)


def require_database_url() -> str:
    load_env()
    url = (os.getenv("DATABASE_URL") or "").strip()
    if not url:
        raise SystemExit(
            "DATABASE_URL is required. Set it in the repo-root .env "
            "(same value Prisma uses)."
        )
    # psycopg does not understand Prisma's ?schema= query param the same way;
    # strip it for the connection string while keeping the rest.
    if "?" in url:
        base, _, query = url.partition("?")
        parts = [p for p in query.split("&") if not p.startswith("schema=")]
        url = base if not parts else f"{base}?{'&'.join(parts)}"
    return url


def connect() -> psycopg.Connection:
    dsn = require_database_url()
    try:
        return psycopg.connect(dsn)
    except Exception as exc:  # noqa: BLE001
        raise SystemExit(f"Failed to connect to Postgres: {exc}") from exc


def fetch_eligible_movies(
    conn: psycopg.Connection,
    *,
    missing_only: bool = True,
    year: Optional[int] = None,
    limit: Optional[int] = None,
) -> list[CatalogueMovie]:
    clauses = ['m."industry" = \'KANNADA_CINEMA\'']
    params: list = []

    if year is not None:
        clauses.append('m."year" = %s')
        params.append(year)

    if missing_only:
        clauses.append(
            """
            NOT EXISTS (
              SELECT 1 FROM "Video" v
              WHERE v."movieId" = m."id"
                AND v."type" = 'FULL_MOVIE'
                AND v."reviewStatus" IN ('APPROVED', 'PENDING')
            )
            """
        )

    sql = f"""
        SELECT m."id", m."titleEn", m."titleKn", m."year"
        FROM "Movie" m
        WHERE {' AND '.join(clauses)}
        ORDER BY m."year" DESC NULLS LAST, m."titleEn" ASC
    """
    if limit is not None:
        sql += " LIMIT %s"
        params.append(limit)

    rows: list[CatalogueMovie] = []
    with conn.cursor() as cur:
        cur.execute(sql, params)
        for r in cur.fetchall():
            rows.append(
                CatalogueMovie(
                    id=str(r[0]),
                    title_en=r[1],
                    title_kn=r[2],
                    year=r[3],
                )
            )
    return rows


def find_existing_full_movie(
    conn: psycopg.Connection,
    movie_id: str,
    url: str,
) -> Optional[str]:
    """Return reviewStatus if a FULL_MOVIE row exists for this movie+url."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT "reviewStatus" FROM "Video"
            WHERE "movieId" = %s AND "type" = 'FULL_MOVIE' AND "url" = %s
            LIMIT 1
            """,
            (movie_id, url),
        )
        row = cur.fetchone()
        return str(row[0]) if row else None


def insert_pending_full_movie(
    conn: psycopg.Connection,
    movie: CatalogueMovie,
    candidate: YoutubeCandidate,
) -> WriteResult:
    existing = find_existing_full_movie(conn, movie.id, candidate.url)
    if existing == "REJECTED":
        return WriteResult(status="skipped_rejected", video_id=candidate.video_id)
    if existing in ("PENDING", "APPROVED"):
        return WriteResult(status="skipped_existing", video_id=candidate.video_id)

    title = (candidate.title or f"{movie.title_en} Full Movie")[:200]
    thumb = f"https://img.youtube.com/vi/{candidate.video_id}/hqdefault.jpg"
    now = datetime.now(timezone.utc)
    video_uuid = str(uuid.uuid4())

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO "Video" (
              "id", "titleEn", "type", "thumbnailUrl", "url", "movieId",
              "reviewStatus", "channelTitle", "durationSeconds", "discoveredAt", "createdAt"
            ) VALUES (
              %s, %s, 'FULL_MOVIE', %s, %s, %s,
              'PENDING', %s, %s, %s, %s
            )
            """,
            (
                video_uuid,
                title,
                thumb,
                candidate.url,
                movie.id,
                candidate.channel,
                candidate.duration_seconds,
                now,
                now,
            ),
        )
    conn.commit()
    return WriteResult(status="written", video_id=candidate.video_id)
