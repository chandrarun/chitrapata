/**
 * Dry-run: discover Kannada films in production this year via Google News (+ optional CSE).
 *
 *   pnpm --filter @chitrapata/intelligence discover:google
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { discoverInProductionFromGoogle, googleProductionQueries } from './discovery/google.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../database/.env') });

const year = Number(process.argv.find((a) => a.startsWith('--year='))?.split('=')[1]) || new Date().getFullYear();

console.log(`Google production discovery for ${year}`);
console.log('Queries:', googleProductionQueries(year).join(' | '));
console.log(
  process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX
    ? 'CSE: enabled'
    : 'CSE: off (News RSS only — set GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX for web search)',
);
console.log('');

const result = await discoverInProductionFromGoogle({ year });
for (const err of result.errors) console.warn('!', err);
for (const c of result.candidates) {
  console.log(
    `+ ${c.title}${c.productionStatusHint ? ` [${c.productionStatusHint}]` : ''} — ${c.sourceName}`,
  );
  console.log(`  ${c.discoveryUrl}`);
}
console.log(`\n${result.candidates.length} candidate(s) from ${result.sourcesChecked} source adapter(s).`);
