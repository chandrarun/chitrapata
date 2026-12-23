# Database

Prisma schema: `packages/database/prisma/schema.prisma`

Key models: Movie, Person, PersonRole, MovieCast, MovieCrew, ProductionCompany, NewsArticle, Source, Gallery, GalleryImage, CalendarEvent, MovieEvent, Video, Genre, ProductionTimelineItem, AdminUser (reserved).

MovieStatus enum covers announced → OTT lifecycle.

Migrations: `pnpm db:migrate`  
Seed (demo data, `isDemo: true`): `pnpm db:seed`
