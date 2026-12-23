# API Contract: Social Identity Intelligence

Base: `/api`

## Public

### GET `/people/:idOrSlug/social-accounts`

Returns publicly displayable accounts only.

**Response 200**

```json
{
  "data": [
    {
      "platform": "INSTAGRAM",
      "handle": "xyz",
      "profileUrl": "https://instagram.com/xyz",
      "verificationStatus": "VERIFIED_OFFICIAL",
      "confidenceScore": 96,
      "displayName": "Rishab Shetty",
      "officialBadge": true
    }
  ]
}
```

Rules:
- Include `VERIFIED_OFFICIAL` always (if `isActive`).
- Include `LIKELY_OFFICIAL` only when `publicDisplayApproved === true`.
- `officialBadge` true only for `VERIFIED_OFFICIAL`.
- Never include evidence, claims, or internal ids beyond optional account id if needed for keys.

## Admin (mounted under `/api/admin/social`)

Auth: deferred (same as current admin — no middleware yet).

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/accounts` | List/filter by status, platform, personId, q |
| GET | `/accounts/:id` | Detail + evidence summary + score |
| POST | `/accounts/:id/verify` | Manual VERIFIED_OFFICIAL |
| POST | `/accounts/:id/reject` | REJECTED + reason |
| POST | `/accounts/:id/request-review` | NEEDS_REVIEW |
| GET | `/accounts/:id/evidence` | Evidence list |
| POST | `/accounts/:id/evidence` | Attach evidence |
| GET | `/dashboard` | Status counts |
| GET | `/config` | Scoring config |
| PUT | `/config` | Update scoring config |
| POST | `/discovery/person/:personId` | Enqueue/run discovery |
| POST | `/reverify/person/:personId` | Re-score all candidates |
| POST | `/reverify/account/:accountId` | Re-validate + re-score one |
| GET | `/claims` | Profile claims (foundation) |
| POST | `/claims` | Create claim (foundation) |

### POST verify / reject body

```json
{ "reason": "string", "reviewedBy": "editor@example.com" }
```

### Dashboard response

```json
{
  "data": {
    "candidatesFound": 1245,
    "verifiedOfficial": 684,
    "likelyOfficial": 217,
    "needsReview": 102,
    "unverified": 189,
    "rejected": 53,
    "inactive": 27
  }
}
```

## Job names (AgentRun / future BullMQ)

`social-discovery`, `social-account-validation`, `social-evidence-collection`, `social-identity-resolution`, `social-verification`, `social-account-health`, `social-handle-change-detection`, `social-review-notification`
