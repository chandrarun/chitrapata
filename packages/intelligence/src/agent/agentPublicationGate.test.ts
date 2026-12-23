import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

/**
 * Agent-created movies must set publicationStatus PENDING_REVIEW (schema default is PUBLIC).
 * Source-level gate so daily/monthly/catalogue create paths cannot silently omit the field.
 */
describe('agent movie publication gate', () => {
  const dir = dirname(fileURLToPath(import.meta.url));

  function sourceHasPendingCreate(file: string): boolean {
    const src = readFileSync(join(dir, file), 'utf8');
    return /movie\.create\([\s\S]*?publicationStatus:\s*'PENDING_REVIEW'/.test(src);
  }

  it('dailyRunner creates with PENDING_REVIEW', () => {
    assert.equal(sourceHasPendingCreate('dailyRunner.ts'), true);
  });

  it('monthly runner creates with PENDING_REVIEW', () => {
    assert.equal(sourceHasPendingCreate('runner.ts'), true);
  });

  it('catalogueEnrichment creates with PENDING_REVIEW', () => {
    assert.equal(sourceHasPendingCreate('catalogueEnrichment.ts'), true);
  });
});
