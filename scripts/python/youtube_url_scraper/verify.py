"""Score / verify YouTube candidates against catalogue movie details."""

from __future__ import annotations

import re
from typing import Optional

from models import CatalogueMovie, VerificationResult, YoutubeCandidate

ACCEPT_THRESHOLD = 48
STOPWORDS = frozenset({"the", "a", "an", "of", "and", "or", "from", "to", "in", "on", "for", "with"})
PENALTY_RE = re.compile(
    r"trailer|teaser|promo|song|lyric|audio|juke|interview|making|review|reaction|shorts|clip|scene|mashup",
    re.I,
)
FULL_MOVIE_RE = re.compile(r"full\s*movie|complete\s*movie|full\s*film", re.I)
KANNADA_SCRIPT_RE = re.compile(r"[\u0C80-\u0CFF]")


def normalize(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", s.lower())).strip()


def title_tokens(title: str) -> list[str]:
    return [w for w in normalize(title).split() if len(w) > 2 and w not in STOPWORDS]


def score_candidate(movie: CatalogueMovie, candidate: YoutubeCandidate) -> tuple[int, str]:
    title = candidate.title or ""
    desc = candidate.description or ""
    blob = f"{title} {desc}"
    t = title.lower()
    m = normalize(movie.title_en)
    score = 0
    reasons: list[str] = []
    title_hits = 0
    title_exact = False

    if FULL_MOVIE_RE.search(title):
        score += 50
        reasons.append("full_movie_phrase")
    if "official" in t:
        score += 10
    if "kannada" in t or "sandalwood" in t or KANNADA_SCRIPT_RE.search(title):
        score += 20
        reasons.append("kannada_signal")
    if movie.title_kn and movie.title_kn.strip() and movie.title_kn in title:
        score += 25
        reasons.append("title_kn_match")
        title_hits += 1

    if m and m in normalize(title):
        score += 50
        reasons.append("title_exactish")
        title_exact = True
        title_hits += 1
    else:
        tokens = title_tokens(movie.title_en)
        hits = sum(1 for tok in tokens if tok in normalize(title))
        title_hits = hits
        if tokens:
            score += min(40, hits * 10)
            if hits:
                reasons.append(f"title_tokens:{hits}/{len(tokens)}")

    if movie.year and (str(movie.year) in title or str(movie.year) in desc):
        score += 12
        reasons.append("year_match")

    if PENALTY_RE.search(blob):
        score -= 60
        reasons.append("trailer_or_short_penalty")

    dur = candidate.duration_seconds
    if dur is not None:
        if dur >= 3600:
            score += 25
            reasons.append("duration_60m+")
        elif dur >= 2700:
            score += 15
            reasons.append("duration_45m+")
        elif dur >= 1200:
            score += 5
        elif dur < 1200:
            score -= 40
            reasons.append("duration_short")

    # Strong trailer penalty without long duration → hard reject label
    if "trailer_or_short_penalty" in reasons and (dur is None or dur < 2700):
        return score, "rejected_trailer_like:" + ",".join(reasons)

    # Require meaningful title overlap (ignore stopwords like "from")
    tokens = title_tokens(movie.title_en)
    if tokens:
        need = 1 if len(tokens) == 1 else max(2, (len(tokens) + 1) // 2)
    else:
        need = 0
    if not title_exact and title_hits < need and "title_kn_match" not in reasons:
        return score, "rejected_title_mismatch:" + (",".join(reasons) or "no_title_overlap")

    if score >= ACCEPT_THRESHOLD:
        return score, "accepted:" + (",".join(reasons) or "score_ok")
    return score, "rejected_low_score:" + (",".join(reasons) or "insufficient_match")


def verify_candidate(movie: CatalogueMovie, candidate: YoutubeCandidate) -> VerificationResult:
    score, reason = score_candidate(movie, candidate)
    passed = reason.startswith("accepted:")
    return VerificationResult(
        passed=passed,
        score=score,
        reason=reason,
        movie=movie,
        candidate=candidate,
    )


def pick_best(
    movie: CatalogueMovie,
    candidates: list[YoutubeCandidate],
) -> tuple[Optional[VerificationResult], list[VerificationResult]]:
    """Return best passing result (or None) and all verification attempts."""
    results: list[VerificationResult] = []
    best: Optional[VerificationResult] = None
    for c in candidates:
        vr = verify_candidate(movie, c)
        results.append(vr)
        if vr.passed and (best is None or vr.score > best.score):
            best = vr
    return best, results
