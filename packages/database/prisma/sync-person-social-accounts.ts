/**
 * Sync Person flat URL columns → PersonSocialAccount rows so public/admin UIs can show them.
 *
 *   pnpm --filter @chitrapata/database sync:person-social-accounts
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient, type SocialPlatform } from '@prisma/client';
import { randomUUID } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function normalizeProfileUrl(raw: string, platform: SocialPlatform): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const url = new URL(s);
    url.hash = '';
    url.search = '';
    let host = url.hostname.replace(/^www\./i, '').toLowerCase();
    const pathName = url.pathname.replace(/\/+$/, '') || '';
    if (platform === 'INSTAGRAM') host = 'instagram.com';
    else if (platform === 'X') host = 'x.com';
    else if (platform === 'WEBSITE' && /wikipedia\.org/i.test(host)) {
      /* keep wikipedia host */
    }
    return `https://${host}${pathName}`.toLowerCase();
  } catch {
    return null;
  }
}

function extractHandle(url: string, platform: SocialPlatform): string | null {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    if (platform === 'WEBSITE') return u.hostname.replace(/^www\./, '');
    return parts[0]?.replace(/^@/, '') ?? null;
  } catch {
    return null;
  }
}

async function main() {
  const people = await prisma.person.findMany({
    where: {
      OR: [
        { instagramUrl: { not: null } },
        { twitterUrl: { not: null } },
        { wikipediaUrl: { not: null } },
      ],
    },
    select: {
      id: true,
      nameEn: true,
      instagramUrl: true,
      twitterUrl: true,
      wikipediaUrl: true,
    },
  });

  let upserted = 0;
  let published = 0;

  for (const person of people) {
    const links: { platform: SocialPlatform; url: string; label: string }[] = [];
    if (person.instagramUrl) links.push({ platform: 'INSTAGRAM', url: person.instagramUrl, label: 'instagramUrl' });
    if (person.twitterUrl) links.push({ platform: 'X', url: person.twitterUrl, label: 'twitterUrl' });
    if (person.wikipediaUrl) links.push({ platform: 'WEBSITE', url: person.wikipediaUrl, label: 'wikipediaUrl' });

    for (const link of links) {
      const profileUrl = normalizeProfileUrl(link.url, link.platform);
      if (!profileUrl) continue;

      let account = await prisma.personSocialAccount.findUnique({
        where: { platform_profileUrl: { platform: link.platform, profileUrl } },
      });

      if (!account) {
        account = await prisma.personSocialAccount.create({
          data: {
            id: randomUUID(),
            personId: person.id,
            platform: link.platform,
            profileUrl,
            handle: extractHandle(profileUrl, link.platform),
            displayName: person.nameEn,
            verificationStatus: 'UNVERIFIED',
          },
        });
      }

      const existingEvidence = await prisma.socialAccountEvidence.findFirst({
        where: {
          socialAccountId: account.id,
          evidenceType: 'STRUCTURED_DATABASE_REFERENCE',
        },
      });
      if (!existingEvidence) {
        await prisma.socialAccountEvidence.create({
          data: {
            id: randomUUID(),
            socialAccountId: account.id,
            evidenceType: 'STRUCTURED_DATABASE_REFERENCE',
            sourceType: 'STRUCTURED_DATABASE',
            sourceUrl: link.url,
            sourceName: `Person.${link.label}`,
            evidenceDescription: `Synced from Person.${link.label} (Wikidata/research) for ${person.nameEn}`,
            evidenceStrength: 5,
          },
        });
      }

      // Structured DB alone ≠ VERIFIED_OFFICIAL; publish as likely so Profiles section can show it
      if (
        account.verificationStatus === 'UNVERIFIED' ||
        account.verificationStatus === 'NEEDS_REVIEW'
      ) {
        await prisma.socialAccountVerificationHistory.create({
          data: {
            id: randomUUID(),
            socialAccountId: account.id,
            previousStatus: account.verificationStatus,
            newStatus: 'LIKELY_OFFICIAL',
            previousScore: account.confidenceScore,
            newScore: 55,
            reason: 'Synced from researched Person URL columns. Structured database only — not auto official.',
          },
        });
      }

      await prisma.personSocialAccount.update({
        where: { id: account.id },
        data: {
          verificationStatus: 'LIKELY_OFFICIAL',
          confidenceScore: 55,
          publicDisplayApproved: true,
          lastVerifiedAt: new Date(),
        },
      });

      upserted += 1;
      published += 1;
    }
  }

  console.log(JSON.stringify({ people: people.length, upserted, published }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
