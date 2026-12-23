# API

Base: `http://localhost:3001/api`

| Method | Path | Notes |
|--------|------|-------|
| GET | /health | Liveness |
| GET | /stats/cinema-today | Home snapshot counts |
| GET | /movies | filters: status, genre, year, q, page, pageSize |
| GET | /movies/:slug | Full movie graph |
| GET | /people | profession, q, pagination |
| GET | /people/:slug | Profile + filmography |
| GET | /news | category, q |
| GET | /news/:slug | Article + source |
| GET | /gallery | category |
| GET | /gallery/:slug | Images |
| GET | /calendar | month=YYYY-MM |
| GET | /search | q |
| GET | /admin/ping | Placeholder |

List responses: `{ data, pagination: { page, pageSize, total, totalPages } }`
