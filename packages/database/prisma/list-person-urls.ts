/**
 * List Person profile URLs (flat columns + PersonSocialAccount).
 *
 *   pnpm --filter @chitrapata/database list:person-urls
 *   pnpm --filter @chitrapata/database list:person-urls -- --json-out=docs/person-urls.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function argFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function argValue(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit?.slice(name.length + 3);
}

async function main() {
  const people = await prisma.person.findMany({
    where: {
      OR: [
        { instagramUrl: { not: null } },
        { twitterUrl: { not: null } },
        { wikipediaUrl: { not: null } },
        { imdbUrl: { not: null } },
        { socialAccounts: { some: {} } },
      ],
    },
    select: {
      id: true,
      slug: true,
      nameEn: true,
      nameKn: true,
      instagramUrl: true,
      twitterUrl: true,
      wikipediaUrl: true,
      imdbUrl: true,
      socialAccounts: {
        select: {
          id: true,
          platform: true,
          handle: true,
          profileUrl: true,
          verificationStatus: true,
          confidenceScore: true,
        },
        orderBy: { platform: 'asc' },
      },
    },
    orderBy: { nameEn: 'asc' },
  });

  const summary = {
    totalPeopleWithUrls: people.length,
    flatColumns: {
      instagram: people.filter((p) => p.instagramUrl).length,
      twitter: people.filter((p) => p.twitterUrl).length,
      wikipedia: people.filter((p) => p.wikipediaUrl).length,
      imdb: people.filter((p) => p.imdbUrl).length,
    },
    socialAccounts: people.reduce((n, p) => n + p.socialAccounts.length, 0),
  };

  const payload = { summary, people };

  const out = argValue('json-out');
  if (out) {
    const repoRoot = path.resolve(__dirname, '../../..');
    const dest = path.isAbsolute(out) ? out : path.resolve(repoRoot, out);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`Wrote ${people.length} people → ${dest}`);
  } else {
    console.log(JSON.stringify(payload, null, 2));
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
