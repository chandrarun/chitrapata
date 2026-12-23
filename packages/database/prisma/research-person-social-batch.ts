/**
 * Batch social research for people missing profile URLs (Wikidata-first).
 *
 *   pnpm --filter @chitrapata/database research:person-social:batch -- --all --apply
 *   pnpm --filter @chitrapata/database research:person-social:batch -- --limit=50 --apply
 *   pnpm --filter @chitrapata/database research:person-social:batch -- --all --apply --missing-only
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import { PrismaClient, type Prisma } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function argFlag(name: string) {
  return process.argv.includes(`--${name}`);
}
function argNum(name: string): number | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!raw) return undefined;
  const n = Number(raw.split('=')[1]);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function runResearch(id: string, apply: boolean): Promise<{ ok: boolean; stdout: string }> {
  return new Promise((resolve) => {
    const args = ['tsx', 'prisma/research-person-social.ts', `--id=${id}`];
    if (apply) args.push('--apply');
    const child = spawn('npx', args, {
      cwd: path.resolve(__dirname, '..'),
      env: process.env,
      shell: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += String(d);
    });
    child.stderr.on('data', (d) => {
      stderr += String(d);
    });
    child.on('close', (code) => {
      resolve({ ok: code === 0, stdout: stdout || stderr });
    });
  });
}

async function main() {
  const apply = argFlag('apply');
  const all = argFlag('all');
  const missingOnly = argFlag('missing-only') || all; // --all implies skip people who already have all URL cols
  const limit = all ? undefined : (argNum('limit') ?? 50);

  const where: Prisma.PersonWhereInput = missingOnly
    ? {
        OR: [
          { instagramUrl: null },
          { twitterUrl: null },
          { wikipediaUrl: null },
          { imdbUrl: null },
        ],
      }
    : {};

  const people = await prisma.person.findMany({
    where,
    select: {
      id: true,
      nameEn: true,
      featured: true,
      _count: { select: { castCredits: true } },
    },
    orderBy: [{ featured: 'desc' }, { castCredits: { _count: 'desc' } }, { nameEn: 'asc' }],
    ...(limit != null ? { take: limit } : {}),
  });

  console.log(
    `Batch social research: ${people.length} people (apply=${apply}, all=${all}, missingOnly=${missingOnly})`,
  );
  console.log(`Started at ${new Date().toISOString()}`);

  const results: {
    id: string;
    nameEn: string;
    ok: boolean;
    officialProfiles: number;
    applied?: boolean;
  }[] = [];

  let i = 0;
  for (const person of people) {
    i += 1;
    process.stdout.write(`[${i}/${people.length}] → ${person.nameEn}… `);
    const { ok, stdout } = await runResearch(person.id, apply);
    let officialProfiles = 0;
    let applied = false;
    try {
      const report = JSON.parse(stdout);
      officialProfiles = (report.socialProfiles ?? []).filter(
        (p: { isOfficial?: boolean }) => p.isOfficial,
      ).length;
      applied = Boolean(report.applyResult?.applied);
    } catch {
      /* ignore parse */
    }
    console.log(ok ? `ok (official=${officialProfiles}${applied ? ', applied' : ''})` : 'FAIL');
    results.push({ id: person.id, nameEn: person.nameEn, ok, officialProfiles, applied });

    // Persist progress every 25 people so a long run is recoverable
    if (i % 25 === 0 || i === people.length) {
      const outPath = path.resolve(__dirname, '../../../docs/person-social-batch.json');
      fs.writeFileSync(
        outPath,
        JSON.stringify(
          {
            at: new Date().toISOString(),
            apply,
            all,
            limit: limit ?? null,
            progress: `${i}/${people.length}`,
            results,
            officialHits: results.filter((r) => r.officialProfiles > 0).length,
          },
          null,
          2,
        ),
        'utf8',
      );
    }

    await new Promise((r) => setTimeout(r, 600));
  }

  const outPath = path.resolve(__dirname, '../../../docs/person-social-batch.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        at: new Date().toISOString(),
        apply,
        all,
        limit: limit ?? null,
        progress: `${people.length}/${people.length}`,
        results,
        officialHits: results.filter((r) => r.officialProfiles > 0).length,
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log(`\nDone. Official hits: ${results.filter((r) => r.officialProfiles > 0).length}/${results.length}`);
  console.log(`Report: ${outPath}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
