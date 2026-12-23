# Data Model: Filmmaking Learning Hub MVP

**Feature**: `008-filmmaking-learning-hub`  
**Storage**: PostgreSQL via Prisma  
**Note**: No learner difficulty / skill-level fields. No progress / LMS tables in MVP. Topics are primarily an **internal** classification taxonomy; public UI must not depend on exposing the full topic set.

## Enums

### `LearningLanguage`
`ENGLISH | KANNADA | HINDI | TELUGU | TAMIL | MALAYALAM | OTHER`

### `VideoPlatform`
`YOUTUBE | VIMEO | OTHER`

### `VideoContentType`
`TUTORIAL | MASTERCLASS | WORKSHOP | LECTURE | COURSE | BREAKDOWN | SCENE_ANALYSIS | CASE_STUDY | INTERVIEW | DOCUMENTARY | OTHER`

### `FilmmakingVideoStatus`
`DISCOVERED | PENDING_REVIEW | APPROVED | REJECTED | UNAVAILABLE | ARCHIVED`

### `FilmmakingSourceType` (category)
`OFFICIAL_INDUSTRY | FILM_SCHOOL | OFFICIAL_SOFTWARE_TRAINING | EDUCATIONAL_PLATFORM | ESTABLISHED_FILMMAKING_EDUCATOR | PROFESSIONAL_CREATOR | OPEN_EDUCATIONAL_RESOURCE | GENERAL_SOURCE`

### `AgentRunStatus`
Reuse existing Intelligence pattern or local: `RUNNING | COMPLETED | FAILED | CANCELLED`

### Evidence type (string constants)
`SOURCE_METADATA | CHANNEL_METADATA | LANGUAGE_EVIDENCE | EDUCATIONAL_EVIDENCE | DEPARTMENT_EVIDENCE | TOPIC_EVIDENCE | QUALITY_EVIDENCE`

## Entities

### FilmmakingDepartment
| Field | Type | Notes |
|-------|------|-------|
| id | uuid PK | |
| code | string unique | e.g. `SCRIPT_WRITING` |
| slug | string unique | e.g. `script-writing` |
| nameEn | string | |
| nameKn | string? | |
| descriptionEn | string? | Short craft-focused public copy |
| descriptionKn | string? | |
| icon | string? | |
| displayOrder | int | default 0 |
| isActive | boolean | default true |
| createdAt / updatedAt | datetime | |

**Seed (MVP active)**: SCRIPT_WRITING, DIRECTION, CINEMATOGRAPHY, MUSIC_COMPOSITION only.

**Public API**: MAY include computed `approvedCount` (approved + available videos for that department) for hub cards — not a stored column required.

### FilmmakingTopic
| Field | Type | Notes |
|-------|------|-------|
| id | uuid PK | |
| departmentId | FK → Department | |
| slug | string | unique per department |
| nameEn | string | |
| nameKn | string? | |
| descriptionEn / descriptionKn | string? | |
| displayOrder | int | |
| isActive | boolean | |
| createdAt / updatedAt | datetime | |

**Seed**: Initial topic lists from product brief per department (Script Writing, Direction, Cinematography, Music Composition).

**Usage**: Agent classification, admin, search filters. Public department pages MUST NOT treat the full topic list as the primary navigation metaphor (prefer Recommended / Latest + search).

### FilmmakingSourcePriority (config)
| Field | Type | Notes |
|-------|------|-------|
| id | uuid PK | |
| category | FilmmakingSourceType unique | |
| priorityScore | int | higher = preferred |
| label | string? | |

**Seed examples**: OFFICIAL_INDUSTRY 100 … UNKNOWN-equivalent GENERAL_SOURCE lower. Do not hard-code these ints in scorer business logic — read from DB/cache.

### FilmmakingEducationalSource
| Field | Type | Notes |
|-------|------|-------|
| id | uuid PK | |
| name | string | |
| websiteUrl | string | |
| sourceType | FilmmakingSourceType | |
| authorityLevel | int | may mirror priority seed |
| official | boolean | |
| languageSupport | string[] | |
| departments | string[] | department codes |
| youtubeChannelId | string? | for API channel search |
| apiSupported / embeddingSupported | boolean | |
| active | boolean | |
| reliabilityScore | decimal? | |
| lastCheckedAt | datetime? | |
| createdAt / updatedAt | datetime | |

**Note**: Entries inspired by trusted educators (e.g. StudioBinder-class channels) are registry/reference for discovery priority — never a license to store or republish their articles/curriculum text.

### FilmmakingVideo
| Field | Type | Notes |
|-------|------|-------|
| id | uuid PK | |
| title | string | primary display |
| titleEn / titleKn | string? | |
| slug | string unique | |
| description / descriptionEn / descriptionKn | string? | |
| platform | VideoPlatform | |
| externalVideoId | string | |
| videoUrl | string | canonical watch URL |
| embedUrl | string? | allowlisted template only |
| thumbnailUrl | string? | remote provider URL |
| channelName / channelUrl / channelId | string? | |
| language | LearningLanguage | |
| languageConfidence | decimal? | |
| durationSeconds | int? | |
| publishedAt | datetime? | |
| contentType | VideoContentType | |
| qualityScore / relevanceScore | decimal? | Admin/agent only; **omit from public cards** |
| isEducational | boolean | |
| status | FilmmakingVideoStatus | default PENDING_REVIEW |
| sourceId | FK? → EducationalSource | |
| sourceUrl | string? | |
| discoveredAt / lastCheckedAt | datetime? | |
| classificationReason | string? | AI/rule reason |
| createdAt / updatedAt | datetime | |

**Uniqueness**: `@@unique([platform, externalVideoId])`

**Explicitly excluded**: difficulty / skill level; learner progress / completion flags.

### FilmmakingVideoDepartment
| Field | Notes |
|-------|-------|
| videoId, departmentId | unique pair |
| confidenceScore | decimal? |

### FilmmakingVideoTopic
| Field | Notes |
|-------|-------|
| videoId, topicId | unique pair |
| confidenceScore | decimal? |

### FilmmakingVideoEvidence
| Field | Notes |
|-------|-------|
| videoId | FK |
| evidenceType | string |
| sourceUrl | string? |
| evidenceText | string? |
| confidenceScore | decimal? |
| retrievedAt | datetime |

### FilmmakingAgentRun
| Field | Notes |
|-------|-------|
| startedAt / completedAt | |
| status | AgentRunStatus |
| runType | string? | discovery / classification / availability / revalidate |
| configJson | json? | language, departments, date range, trustedSourcesOnly |
| queryCount, discoveredCount, educationalCount, duplicateCount, approvedCount, rejectedCount, reviewCount | ints |
| errorMessage | string? |

## Relationships

```text
Department 1──* Topic
Department *──* Video (via FilmmakingVideoDepartment)
Topic *──* Video (via FilmmakingVideoTopic)
Source 1──* Video (optional)
Video 1──* Evidence
AgentRun (standalone audit; optional link later)
```

## State transitions (`FilmmakingVideo.status`)

```text
(discovery/manual) → DISCOVERED → PENDING_REVIEW
PENDING_REVIEW → APPROVED | REJECTED | ARCHIVED
APPROVED → UNAVAILABLE (availability check) | ARCHIVED
UNAVAILABLE → APPROVED (recheck restores) | ARCHIVED
REJECTED → PENDING_REVIEW (recheck/edit) | ARCHIVED
```

Public read: `status = APPROVED` AND not treated as unavailable (status ≠ UNAVAILABLE). Prefer explicit `APPROVED` only; unavailable is its own status (leave APPROVED history via evidence/timestamps if needed — MVP: set status to UNAVAILABLE).

## Validation rules

- Public APIs return only `APPROVED` videos.
- Public list cards MUST NOT include difficulty, qualityScore, relevanceScore, AI confidence, or evidence.
- Embed URL must match allowlisted host+path pattern for platform.
- Slug unique; generate from title with collision suffix.
- Manual submit: reject non-allowlisted hosts; reject duplicate platform+externalVideoId.
- MVP seeds: exactly four `isActive` departments with the four codes above.
- No difficulty enum or column.
- No learner progress / enrollment tables in MVP.
- Quality catalogue targets (~20–40 / ~15–30 approved per department family) are **operational** guidance for discovery/review — not hard DB CHECK constraints.

## Future LMS hook (not implemented)

Stable `FilmmakingVideo.id` / topic ids can later attach to Path → Course → Module → Lesson without rewriting the library schema. Progress tracking remains explicitly out of MVP.
