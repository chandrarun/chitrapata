import type { PrismaClient, AgentRunType } from '@prisma/client';
import { AGENT_ID, AGENT_NAME, SAFE_AUTO_APPROVE_FIELDS } from '../config/sourceWeights.js';
import { detectChanges, detectConflicts } from '../services/changeDetection.js';
import { canAutoApprove, evidenceHash, scoreConfidence } from '../services/confidence.js';
import { decideReleaseDateUpdate } from '../services/releaseDateAuthority.js';
import { matchMovieEntity } from '../services/entityResolution.js';
import { classifyKannadaFilm } from '../services/kannadaClassifier.js';
import { currentTargetPeriod, slugify } from '../utils/normalize.js';
import { discoverFromPublications, discoverFromTmdb, ensureTmdbSource } from '../discovery/tmdb.js';
import {
  discoverFromToiKannadaMovies,
  ensureToiKannadaMoviesSource,
} from '../discovery/toiKannadaMovies.js';
import {
  discoverInProductionFromGoogle,
  ensureGoogleSources,
} from '../discovery/google.js';
import { buildMonthlyReport } from './report.js';
import { AGENT_IDS } from './agentRegistry.js';
import { assertAgentExecutionAllowed } from './agentExecutionGuard.js';

export type RunOptions = {
  runType?: AgentRunType;
  targetYear?: number;
  targetMonth?: number;
  movieId?: string;
  /** How this run was triggered (for skip audit). */
  triggerType?: string;
};

type RunError = { source?: string; message: string };

/**
 * ChitrapataCinemaIntelligenceAgent — monthly reconciliation runner.
 * In-process Phase 1 (BullMQ optional later). Never fabricates film data.
 */
export async function runMonthlyIntelligence(
  prisma: PrismaClient,
  options: RunOptions = {},
): Promise<{ runId: string; status: string }> {
  await assertAgentExecutionAllowed(prisma, AGENT_IDS.CINEMA_MONTHLY, {
    triggerType: options.triggerType ?? 'scheduled',
  });

  const period = {
    targetYear: options.targetYear ?? currentTargetPeriod().targetYear,
    targetMonth: options.targetMonth ?? currentTargetPeriod().targetMonth,
  };

  const run = await prisma.agentRun.create({
    data: {
      runType: options.runType ?? 'MONTHLY_FILM_INTELLIGENCE_RUN',
      targetMonth: period.targetMonth,
      targetYear: period.targetYear,
      movieId: options.movieId,
      status: 'RUNNING',
    },
  });

  const errors: RunError[] = [];
  let sourcesChecked = 0;
  let candidatesFound = 0;
  let moviesCreated = 0;
  let moviesUpdated = 0;
  let changesDetected = 0;
  let conflictsDetected = 0;
  let updatesProposed = 0;
  let updatesAutoApproved = 0;

  try {
    const tmdbSource = await ensureTmdbSource(prisma);
    await ensureGoogleSources(prisma);
    await ensureToiKannadaMoviesSource(prisma);
    sourcesChecked += 1;

    // ── Discovery ──────────────────────────────────────────────────────────
    let discovered: Awaited<ReturnType<typeof discoverFromTmdb>> = [];
    try {
      if (process.env.TMDB_API_KEY?.trim()) {
        discovered = await discoverFromTmdb(period);
      } else {
        errors.push({ source: 'TMDB', message: 'TMDB_API_KEY not configured — skipping structured discovery' });
      }
    } catch (e) {
      errors.push({ source: 'TMDB', message: e instanceof Error ? e.message : String(e) });
    }

    const pubResult = await discoverFromPublications(prisma);
    sourcesChecked += pubResult.sourcesChecked;
    discovered = [...discovered, ...pubResult.candidates];
    for (const err of pubResult.errors) errors.push({ source: 'PUBLICATION', message: err });

    // Times of India — Latest Kannada Movies (titles + listed release dates)
    try {
      const toiResult = await discoverFromToiKannadaMovies();
      sourcesChecked += toiResult.sourcesChecked;
      discovered = [...discovered, ...toiResult.candidates];
      for (const err of toiResult.errors) {
        errors.push({ source: 'Times of India Kannada', message: err });
      }
    } catch (e) {
      errors.push({
        source: 'Times of India Kannada',
        message: e instanceof Error ? e.message : String(e),
      });
    }

    // Google — current-year films in production (News RSS + optional CSE)
    try {
      const googleResult = await discoverInProductionFromGoogle({
        year: period.targetYear,
      });
      sourcesChecked += googleResult.sourcesChecked;
      discovered = [...discovered, ...googleResult.candidates];
      for (const err of googleResult.errors) {
        errors.push({ source: 'Google', message: err });
      }
    } catch (e) {
      errors.push({
        source: 'Google',
        message: e instanceof Error ? e.message : String(e),
      });
    }

    candidatesFound = discovered.length;

    const existingMovies = await prisma.movie.findMany({
      select: { id: true, titleEn: true, titleKn: true, tmdbId: true, imdbId: true, slug: true },
    });
    const matchPool = existingMovies.map((m) => ({
      id: m.id,
      title: m.titleEn,
      alternateTitles: m.titleKn ? [m.titleKn] : [],
      tmdbId: m.tmdbId,
      imdbId: m.imdbId,
    }));

    for (const film of discovered) {
      try {
        const source =
          film.sourceName === 'TMDB'
            ? tmdbSource
            : await prisma.source.findFirst({ where: { name: film.sourceName } });

        const existingCandidate = film.tmdbId
          ? await prisma.filmCandidate.findFirst({
              where: {
                tmdbId: film.tmdbId,
                targetYear: period.targetYear,
                targetMonth: period.targetMonth,
              },
            })
          : await prisma.filmCandidate.findFirst({
              where: {
                title: film.title,
                targetYear: period.targetYear,
                targetMonth: period.targetMonth,
              },
            });

        const candidate = existingCandidate
          ? await prisma.filmCandidate.update({
              where: { id: existingCandidate.id },
              data: {
                agentRunId: run.id,
                status:
                  existingCandidate.status === 'REJECTED' ? existingCandidate.status : 'DISCOVERED',
              },
            })
          : await prisma.filmCandidate.create({
              data: {
                title: film.title,
                alternateTitles: film.alternateTitles,
                discoverySourceId: source?.id,
                discoveryUrl: film.discoveryUrl,
                targetMonth: period.targetMonth,
                targetYear: period.targetYear,
                status: 'DISCOVERED',
                tmdbId: film.tmdbId,
                imdbId: film.imdbId ?? undefined,
                agentRunId: run.id,
              },
            });

        // ── Kannada classification ─────────────────────────────────────────
        const classification = classifyKannadaFilm({
          originalLanguage: film.originalLanguage,
          titleEn: film.title,
          titleKn: film.alternateTitles.find((t) => /[\u0C80-\u0CFF]/.test(t)),
          industryHint:
            film.sourceType === 'DISCOVERY_ONLY' && /google/i.test(film.sourceName)
              ? 'KANNADA_CINEMA'
              : undefined,
          discoveryText: film.discoverySnippet ?? film.overview,
        });

        if (classification.industry !== 'KANNADA_CINEMA' && classification.verified) {
          await prisma.filmCandidate.update({
            where: { id: candidate.id },
            data: {
              status: 'REJECTED',
              rejectionReason: `Not Kannada cinema: ${classification.reasons.join(', ')}`,
            },
          });
          continue;
        }

        if (!classification.verified && classification.industry === 'UNKNOWN') {
          await prisma.filmCandidate.update({
            where: { id: candidate.id },
            data: { status: 'CONFLICTED' },
          });
          continue;
        }

        // ── Entity resolution ──────────────────────────────────────────────
        const match = matchMovieEntity(
          {
            title: film.title,
            alternateTitles: film.alternateTitles,
            tmdbId: film.tmdbId,
            imdbId: film.imdbId,
          },
          matchPool,
        );

        if (match.requiresHumanReview) {
          await prisma.filmCandidate.update({
            where: { id: candidate.id },
            data: { status: 'IDENTITY_CHECK', movieId: match.matchedId },
          });
          await prisma.aIUpdate.create({
            data: {
              entityType: 'FilmCandidate',
              entityId: candidate.id,
              field: 'movieId',
              currentValue: null,
              proposedValue: match.matchedId,
              reason: `Ambiguous entity match (${match.method}, confidence ${match.confidence.toFixed(2)}). Human review required before merge.`,
              confidenceScore: match.confidence,
              status: 'PENDING',
              agentRunId: run.id,
            },
          });
          updatesProposed += 1;
          continue;
        }

        let movieId = match.matchedId;

        // Google / discovery-only: propose production-status updates on known titles
        if (movieId && film.productionStatusHint && film.sourceType === 'DISCOVERY_ONLY') {
          const movie = await prisma.movie.findUnique({ where: { id: movieId } });
          if (movie && movie.status !== film.productionStatusHint) {
            const conf = scoreConfidence({ sourceType: film.sourceType });
            const evidence = await prisma.evidence.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                fieldName: 'status',
                oldValue: movie.status,
                proposedValue: film.productionStatusHint,
                sourceId: source?.id,
                sourceUrl: film.discoveryUrl,
                evidenceText:
                  film.discoverySnippet ?? film.overview ?? `Google discovery: ${film.title}`,
                evidenceHash: evidenceHash({
                  url: film.discoveryUrl,
                  field: 'status',
                  value: film.productionStatusHint,
                }),
                sourcePriority: source?.priority ?? 5,
                confidenceScore: conf,
                verificationStatus: 'REPORTED',
              },
            });
            await prisma.aIUpdate.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                field: 'status',
                currentValue: movie.status,
                proposedValue: film.productionStatusHint,
                reason: `Google production signal (${film.sourceName}). Discovery sources cannot auto-confirm status.`,
                confidenceScore: conf,
                status: 'PENDING',
                agentRunId: run.id,
                evidence: { connect: [{ id: evidence.id }] },
              },
            });
            updatesProposed += 1;
          }
        }

        // ── Create or update movie (evidence-backed) ───────────────────────
        if (!movieId) {
          const slugBase = slugify(film.title);
          let slug = slugBase;
          let n = 1;
          while (await prisma.movie.findUnique({ where: { slug } })) {
            slug = `${slugBase}-${++n}`;
          }

          const created = await prisma.movie.create({
            data: {
              slug,
              tmdbId: film.tmdbId,
              imdbId: film.imdbId ?? undefined,
              titleEn: film.title,
              titleKn: film.alternateTitles.find((t) => /[\u0C80-\u0CFF]/.test(t)) ?? null,
              synopsisEn: film.overview,
              posterUrl: film.posterUrl,
              backdropUrl: film.backdropUrl,
              releaseDate: film.releaseDate ? new Date(film.releaseDate) : null,
              year: film.releaseDate ? Number(film.releaseDate.slice(0, 4)) : period.targetYear,
              language: 'kn',
              industry: 'KANNADA_CINEMA',
              verificationStatus: classification.verified ? 'CONFIRMED' : 'REPORTED',
              confidenceScore: classification.confidence,
              isDemo: false,
              publicationStatus: 'PENDING_REVIEW',
              status:
                film.productionStatusHint &&
                ['SHOOTING', 'PRE_PRODUCTION', 'POST_PRODUCTION', 'SHOOTING_COMPLETED', 'ANNOUNCED'].includes(
                  film.productionStatusHint,
                )
                  ? (film.productionStatusHint as
                      | 'SHOOTING'
                      | 'PRE_PRODUCTION'
                      | 'POST_PRODUCTION'
                      | 'SHOOTING_COMPLETED'
                      | 'ANNOUNCED')
                  : film.releaseDate && new Date(film.releaseDate) <= new Date()
                    ? 'RELEASED'
                    : 'ANNOUNCED',
            },
          });
          movieId = created.id;
          moviesCreated += 1;
          matchPool.push({
            id: created.id,
            title: created.titleEn,
            alternateTitles: created.titleKn ? [created.titleKn] : [],
            tmdbId: created.tmdbId,
            imdbId: created.imdbId,
          });

          const hash = evidenceHash({
            url: film.discoveryUrl,
            field: 'movie.create',
            value: film.title,
            text: `Discovered via ${film.sourceName}`,
          });
          await prisma.evidence.create({
            data: {
              entityType: 'Movie',
              entityId: created.id,
              fieldName: 'canonicalTitle',
              proposedValue: film.title,
              sourceId: source?.id,
              sourceUrl: film.discoveryUrl,
              evidenceText: `Title discovered from ${film.sourceName}`,
              evidenceHash: hash,
              sourcePriority: source?.priority ?? 4,
              confidenceScore: scoreConfidence({ sourceType: film.sourceType }),
              verificationStatus: 'REPORTED',
            },
          });
        } else {
          const movie = await prisma.movie.findUnique({ where: { id: movieId } });
          if (!movie) continue;

          const previous: Record<string, string | null> = {
            titleEn: movie.titleEn,
            releaseDate: movie.releaseDate?.toISOString().slice(0, 10) ?? null,
            posterUrl: movie.posterUrl,
            synopsisEn: movie.synopsisEn,
            imdbId: movie.imdbId,
            tmdbId: movie.tmdbId != null ? String(movie.tmdbId) : null,
          };
          const discoveredState: Record<string, string | null> = {
            titleEn: film.title,
            releaseDate: film.releaseDate ?? null,
            posterUrl: film.posterUrl ?? null,
            synopsisEn: film.overview ?? null,
            imdbId: film.imdbId ?? null,
            tmdbId: film.tmdbId != null ? String(film.tmdbId) : null,
          };

          const changes = detectChanges(previous, discoveredState);
          const claims = [
            {
              field: 'releaseDate',
              value: previous.releaseDate ?? '',
              sourceId: 'db',
              sourceName: 'Database',
            },
            ...(film.releaseDate
              ? [
                  {
                    field: 'releaseDate',
                    value: film.releaseDate,
                    sourceId: source?.id,
                    sourceName: film.sourceName,
                  },
                ]
              : []),
          ].filter((c) => c.value);

          const conflicts = detectConflicts(claims);
          for (const conflict of conflicts) {
            conflictsDetected += 1;
            await prisma.conflict.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                field: conflict.field,
                values: conflict.values,
                sources: conflict.values.map((v) => ({ sourceId: v.sourceId, sourceName: v.sourceName })),
                severity: conflict.severity,
                status: 'OPEN',
                agentRunId: run.id,
                sourceId: source?.id,
              },
            });
            await prisma.aIUpdate.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                field: conflict.field,
                currentValue: previous[conflict.field] ?? null,
                proposedValue: conflict.values.map((v) => v.value).join(' | '),
                reason: 'Conflicting values across sources — never auto-approved.',
                confidenceScore: 0.5,
                status: 'CONFLICTED',
                agentRunId: run.id,
              },
            });
            updatesProposed += 1;
          }

          const conflictFields = new Set(conflicts.map((c) => c.field));

          // Release date: Chitrapata owns canonical; external sources are evidence only
          if (film.releaseDate && !conflictFields.has('releaseDate')) {
            const decision = decideReleaseDateUpdate({
              claim: {
                value: film.releaseDate,
                sourceType: film.sourceType,
                sourceId: source?.id,
                sourceName: film.sourceName,
                sourceUrl: film.discoveryUrl,
              },
              currentCanonical: movie.verifiedReleaseDate,
              currentProvisional: movie.releaseDate,
            });

            const releaseEvidence = await prisma.evidence.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                fieldName: 'releaseDate',
                oldValue: previous.releaseDate,
                proposedValue: film.releaseDate,
                sourceId: source?.id,
                sourceUrl: film.discoveryUrl,
                evidenceText: `${decision.reason} (${film.sourceName})`,
                evidenceHash: evidenceHash({
                  url: film.discoveryUrl,
                  field: 'releaseDate',
                  value: film.releaseDate,
                }),
                sourcePriority: source?.priority ?? 4,
                confidenceScore: decision.confidence,
                verificationStatus:
                  decision.action === 'set_canonical' || decision.action === 'set_provisional'
                    ? 'CONFIRMED'
                    : 'REPORTED',
              },
            });

            if (decision.action === 'set_provisional' && 'value' in decision) {
              await prisma.movie.update({
                where: { id: movieId },
                data: {
                  releaseDate: new Date(decision.value),
                  year: Number(decision.value.slice(0, 4)),
                },
              });
              moviesUpdated += 1;
              changesDetected += 1;
              await prisma.changeRecord.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  field: 'releaseDate',
                  oldValue: previous.releaseDate,
                  newValue: decision.value,
                  sourceId: source?.id,
                  confidenceScore: decision.confidence,
                  status: 'APPLIED',
                  agentRunId: run.id,
                },
              });
            } else if (decision.action === 'set_canonical' && 'value' in decision) {
              await prisma.movie.update({
                where: { id: movieId },
                data: {
                  verifiedReleaseDate: new Date(decision.value),
                  releaseDate: new Date(decision.value),
                  year: Number(decision.value.slice(0, 4)),
                  theatricalReleaseVerified: true,
                  verificationStatus: 'CONFIRMED',
                },
              });
              moviesUpdated += 1;
              changesDetected += 1;
              updatesAutoApproved += 1;
              await prisma.changeRecord.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  field: 'verifiedReleaseDate',
                  oldValue: movie.verifiedReleaseDate?.toISOString().slice(0, 10) ?? null,
                  newValue: decision.value,
                  sourceId: source?.id,
                  confidenceScore: decision.confidence,
                  status: 'APPLIED',
                  agentRunId: run.id,
                },
              });
            } else if (decision.action === 'propose' || decision.action === 'conflict') {
              changesDetected += 1;
              if (decision.action === 'conflict') conflictsDetected += 1;
              await prisma.changeRecord.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  field: 'releaseDate',
                  oldValue: previous.releaseDate,
                  newValue: 'value' in decision ? decision.value : film.releaseDate,
                  sourceId: source?.id,
                  confidenceScore: decision.confidence,
                  status: 'DETECTED',
                  agentRunId: run.id,
                },
              });
              await prisma.aIUpdate.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  field: decision.action === 'conflict' ? 'verifiedReleaseDate' : 'releaseDate',
                  currentValue:
                    movie.verifiedReleaseDate?.toISOString().slice(0, 10) ?? previous.releaseDate,
                  proposedValue: 'value' in decision ? decision.value : film.releaseDate,
                  reason: `${decision.reason} Evidence order for release dates: TMDB (primary), Times of India Kannada (second). Claim from ${film.sourceName}.`,
                  confidenceScore: decision.confidence,
                  status: decision.action === 'conflict' ? 'CONFLICTED' : 'PENDING',
                  agentRunId: run.id,
                  evidence: { connect: [{ id: releaseEvidence.id }] },
                },
              });
              updatesProposed += 1;
            }
            // action === 'ignore' → evidence stored only
            conflictFields.add('releaseDate'); // skip generic change loop
          }

          for (const change of changes) {
            if (conflictFields.has(change.field)) continue;
            changesDetected += 1;

            await prisma.changeRecord.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                field: change.field,
                oldValue: change.oldValue,
                newValue: change.newValue,
                sourceId: source?.id,
                confidenceScore: scoreConfidence({ sourceType: film.sourceType }),
                status: 'DETECTED',
                agentRunId: run.id,
              },
            });

            const conf = scoreConfidence({ sourceType: film.sourceType });
            const fillingEmpty = change.oldValue == null || change.oldValue === '';
            const auto = canAutoApprove(change.field, conf, false, { fillingEmpty });

            const evidence = await prisma.evidence.create({
              data: {
                entityType: 'Movie',
                entityId: movieId,
                fieldName: change.field,
                oldValue: change.oldValue,
                proposedValue: change.newValue,
                sourceId: source?.id,
                sourceUrl: film.discoveryUrl,
                evidenceText: `Change detected for ${change.field} from ${film.sourceName}`,
                evidenceHash: evidenceHash({
                  url: film.discoveryUrl,
                  field: change.field,
                  value: change.newValue,
                }),
                sourcePriority: source?.priority ?? 4,
                confidenceScore: conf,
                verificationStatus: auto ? 'CONFIRMED' : 'REPORTED',
              },
            });

            if (auto && SAFE_AUTO_APPROVE_FIELDS.has(change.field) && change.newValue != null) {
              const data: Record<string, unknown> = {};
              if (change.field === 'posterUrl') data.posterUrl = change.newValue;
              if (change.field === 'backdropUrl') data.backdropUrl = change.newValue;
              if (change.field === 'synopsisEn') data.synopsisEn = change.newValue;
              if (change.field === 'imdbId') data.imdbId = change.newValue;
              if (change.field === 'officialWebsite') data.officialWebsite = change.newValue;
              if (Object.keys(data).length) {
                await prisma.movie.update({ where: { id: movieId }, data });
                updatesAutoApproved += 1;
                moviesUpdated += 1;
                await prisma.changeRecord.updateMany({
                  where: {
                    entityId: movieId,
                    field: change.field,
                    agentRunId: run.id,
                  },
                  data: { status: 'APPLIED' },
                });
              }
            } else {
              await prisma.aIUpdate.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  field: change.field,
                  currentValue: change.oldValue,
                  proposedValue: change.newValue,
                  reason: `Detected change from ${film.sourceName}. Confidence ${conf}.`,
                  confidenceScore: conf,
                  status: 'PENDING',
                  agentRunId: run.id,
                  evidence: { connect: [{ id: evidence.id }] },
                },
              });
              updatesProposed += 1;
            }
          }

          if (classification.verified && movie.industry !== 'KANNADA_CINEMA') {
            await prisma.movie.update({
              where: { id: movieId },
              data: {
                industry: 'KANNADA_CINEMA',
                language: 'kn',
                verificationStatus: 'CONFIRMED',
                confidenceScore: classification.confidence,
              },
            });
            moviesUpdated += 1;
          }
        }

        await prisma.filmCandidate.update({
          where: { id: candidate.id },
          data: {
            status: match.matchedId ? 'DUPLICATE' : 'VERIFIED',
            movieId: movieId ?? undefined,
          },
        });

        if (movieId && film.title) {
          await prisma.entityAlias.upsert({
            where: {
              entityType_entityId_alias: {
                entityType: 'Movie',
                entityId: movieId,
                alias: film.title,
              },
            },
            create: {
              entityType: 'Movie',
              entityId: movieId,
              alias: film.title,
              language: 'en',
              sourceId: source?.id,
            },
            update: {},
          });
        }
      } catch (e) {
        errors.push({
          source: film.sourceName,
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }

    await prisma.source.update({
      where: { id: tmdbSource.id },
      data: { lastCheckedAt: new Date(), lastSuccessAt: errors.some((e) => e.source === 'TMDB') ? undefined : new Date() },
    });

    const report = await buildMonthlyReport(prisma, {
      runId: run.id,
      targetYear: period.targetYear,
      targetMonth: period.targetMonth,
      moviesCreated,
      moviesUpdated,
      changesDetected,
      conflictsDetected,
      updatesProposed,
      candidatesFound,
    });

    const status =
      errors.length === 0 ? 'COMPLETED' : candidatesFound > 0 || moviesCreated > 0 ? 'PARTIAL' : 'FAILED';

    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        completedAt: new Date(),
        sourcesChecked,
        candidatesFound,
        moviesCreated,
        moviesUpdated,
        changesDetected,
        conflictsDetected,
        updatesProposed,
        updatesAutoApproved,
        errorCount: errors.length,
        status,
        errors: errors.length ? errors : undefined,
        reportJson: report.json,
        reportMarkdown: report.markdown,
      },
    });

    console.log(`[${AGENT_ID}] ${AGENT_NAME} finished: ${status} (${run.id})`);
    return { runId: run.id, status };
  } catch (fatal) {
    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
        errorCount: errors.length + 1,
        errors: [...errors, { message: fatal instanceof Error ? fatal.message : String(fatal) }],
      },
    });
    throw fatal;
  }
}
