# Chitrapata API — runs from TypeScript source with tsx (same as local dev).
# Build from the repo root:  docker build -t chitrapata-api .
FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app
COPY . .

# Install only what the API needs (plus workspace packages it depends on)
RUN pnpm install --frozen-lockfile --filter "@chitrapata/api..." \
  && pnpm --filter @chitrapata/database generate

ENV NODE_ENV=production
ENV API_PORT=3001
# Mount a persistent volume here so admin uploads survive redeploys
ENV UPLOADS_DIR=/data/uploads
EXPOSE 3001

# Apply pending DB migrations, then start the API
CMD ["sh", "-c", "pnpm --filter @chitrapata/database migrate:deploy && pnpm --filter @chitrapata/api exec tsx src/main.ts"]
