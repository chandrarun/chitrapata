# Verification

## Kannada classification

A film is Kannada cinema only when evidence supports:

- `originalLanguage = kn`, and/or
- multiple independent signals (never a Kannada website listing alone)

`classifyKannadaFilm()` returns `industry`, confidence, and `verified`.

Uncertain → candidate `CONFLICTED` / movie `verificationStatus = CONFLICTED`. Do not publish as confirmed Kannada.

## Release date

Chitrapata owns the canonical release date (`verifiedReleaseDate`). TMDB, IMDb, news, and booking platforms contribute **evidence only**.

- Imports/syncs may set provisional `releaseDate` when empty; they never write `verifiedReleaseDate`.
- Public **Released Today** requires `verifiedReleaseDate` + theatrical verification (`qualifiesAsReleasedToday`).
- Conflicts with an existing canonical date always go to editorial review — never silent overwrite.

See `docs/source-hierarchy.md` and `decideReleaseDateUpdate()`.

## Production status

Controlled statuses only. Every status change requires `Evidence`. Never move `SHOOTING` → `SHOOTING_COMPLETED` without evidence.

## Before auto-update

Check identity, language, industry, source reliability, evidence, confidence, duplicate status, conflict status.
