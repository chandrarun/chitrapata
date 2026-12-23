# Data Model: Social Identity Intelligence

## Enums

### SocialPlatform
`INSTAGRAM | FACEBOOK | YOUTUBE | X | THREADS | WEBSITE`

### SocialAccountType
`PERSONAL | PROFESSIONAL | PRODUCTION | OFFICIAL_MOVIE | OTHER`

### SocialVerificationStatus
`VERIFIED_OFFICIAL | LIKELY_OFFICIAL | NEEDS_REVIEW | UNVERIFIED | REJECTED | INACTIVE`

### SocialEvidenceType
`OFFICIAL_WEBSITE_LINK | PERSON_CLAIM | OFFICIAL_PRODUCTION_HOUSE_LINK | OFFICIAL_MOVIE_ACCOUNT_LINK | OFFICIAL_DISTRIBUTOR_LINK | OFFICIAL_INDUSTRY_ORGANIZATION_LINK | CROSS_PLATFORM_REFERENCE | VERIFIED_PLATFORM_ACCOUNT | IDENTITY_MATCH | BIO_MATCH | PHOTO_MATCH | FILMOGRAPHY_MATCH | CONTACT_LINK | MEDIA_PUBLICATION_REFERENCE | SEARCH_DISCOVERY | FAN_PAGE_REFERENCE | STRUCTURED_DATABASE_REFERENCE | OTHER`

### SocialEvidenceSourceType
`PRIMARY | OFFICIAL | INDUSTRY | NEWS | STRUCTURED_DATABASE | SEARCH | COMMUNITY`

### ProfileClaimStatus
`PENDING | IDENTITY_VERIFICATION | UNDER_REVIEW | APPROVED | REJECTED | EXPIRED`

### AgentRunType (add)
`SOCIAL_DISCOVERY | SOCIAL_ACCOUNT_VALIDATION | SOCIAL_EVIDENCE_COLLECTION | SOCIAL_IDENTITY_RESOLUTION | SOCIAL_VERIFICATION | SOCIAL_ACCOUNT_HEALTH | SOCIAL_HANDLE_CHANGE_DETECTION | SOCIAL_REVIEW_NOTIFICATION`

### SourceType (add if missing)
`SEARCH_ENGINE | COMMUNITY` (others already present: OFFICIAL_PERSON, OFFICIAL_MOVIE, OFFICIAL_PRODUCTION, OFFICIAL_DISTRIBUTOR, OFFICIAL_SOCIAL, NEWS_PUBLICATION, STRUCTURED_DATABASE)

## Models

### PersonSocialAccount
- Identity: `id`, `personId` → Person, `platform`, `handle?`, `profileUrl`, `platformUserId?`
- Classification: `accountType`, `verificationStatus`, `confidenceScore?`
- Public metadata: `displayName?`, `bio?`, `profileImageUrl?`, `followersCount?`, `followingCount?`, `isPrivate`, `isActive`
- Editorial: `publicDisplayApproved` (bool, default false) for LIKELY publish
- Timestamps: `discoveredAt`, `lastVerifiedAt?`, `lastCheckedAt?`, `createdAt`, `updatedAt`
- Relations: evidence[], verificationHistory[], handleHistory[]
- Indexes: personId, platform, verificationStatus
- Uniques: `(platform, platformUserId)` when set; app-enforced normalized `(platform, profileUrl)`

### SocialAccountEvidence
- `socialAccountId`, `evidenceType`, `sourceType`, `sourceUrl?`, `sourceName?`, `evidenceDescription`, `evidenceStrength` (Decimal), `discoveredAt`, `verifiedAt?`, `createdAt`

### SocialAccountVerificationHistory
- Append-only: previous/new status & score, `reason`, `reviewedBy?`, `reviewedAt?`, `createdAt`

### SocialAccountHandleHistory
- `socialAccountId`, `oldHandle?`, `newHandle?`, `changedAt`, `source?`

### ProfileClaim
- `personId`, `claimantId?` (string until auth), `submittedAccounts` Json, `verificationMethod?`, `status`, `evidence?` Text, `reviewedBy?`, `reviewedAt?`, timestamps

### Person (extend)
- Relation `socialAccounts PersonSocialAccount[]`
- Keep `instagramUrl`, `twitterUrl`, … as mirrors synced from VERIFIED_OFFICIAL

## Scoring config (`IntelligenceConfig.key = social_verification`)

```json
{
  "weights": {
    "OFFICIAL_WEBSITE_LINK": 40,
    "PERSON_CLAIM": 40,
    "OFFICIAL_PRODUCTION_HOUSE_LINK": 20,
    "OFFICIAL_MOVIE_ACCOUNT_LINK": 20,
    "OFFICIAL_DISTRIBUTOR_LINK": 15,
    "CROSS_PLATFORM_REFERENCE": 15,
    "VERIFIED_PLATFORM_ACCOUNT": 10,
    "IDENTITY_MATCH": 10,
    "BIO_MATCH": 5,
    "PHOTO_MATCH": 5,
    "FILMOGRAPHY_MATCH": 5,
    "MEDIA_PUBLICATION_REFERENCE": 5,
    "STRUCTURED_DATABASE_REFERENCE": 5,
    "SEARCH_DISCOVERY": 2,
    "FAN_PAGE_REFERENCE": 1
  },
  "thresholds": {
    "verifiedOfficial": 90,
    "likelyOfficial": 70,
    "needsReview": 40
  },
  "requirePrimaryForVerified": true,
  "primarySourceTypes": ["PRIMARY", "OFFICIAL"]
}
```

## Status mapping rules

| Score + safeguards | Status |
|--------------------|--------|
| ≥90 AND ≥1 PRIMARY/OFFICIAL evidence | VERIFIED_OFFICIAL |
| 70–89 (or ≥90 without primary) | LIKELY_OFFICIAL or NEEDS_REVIEW |
| 40–69 | NEEDS_REVIEW |
| <40 | UNVERIFIED |
| Manual reject | REJECTED |
| Gone / broken | INACTIVE |

Weak-only accumulation never yields VERIFIED_OFFICIAL when `requirePrimaryForVerified` is true.

## Health intervals

| Status | Recheck |
|--------|---------|
| VERIFIED_OFFICIAL | 30 days |
| LIKELY_OFFICIAL | 14 days |
| NEEDS_REVIEW | 7 days |
| UNVERIFIED | on new evidence only |
