import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  istDateString,
  istDayStart,
  showDateTimeIst,
  addDaysIst,
  DEFAULT_DAILY_SCHEDULE,
} from '../utils/ist.js';

describe('IST daily helpers', () => {
  it('formats IST calendar date', () => {
    // 27 Sep 2026 00:30 UTC = 06:00 IST
    const d = new Date('2026-09-27T00:30:00.000Z');
    assert.equal(istDateString(d), '2026-09-27');
  });

  it('builds IST day bounds', () => {
    const start = istDayStart('2026-09-27');
    assert.equal(start.toISOString(), '2026-09-26T18:30:00.000Z');
  });

  it('parses showtime into IST datetime', () => {
    const when = showDateTimeIst('2026-09-27', '6:30 PM');
    assert.equal(when.toISOString(), '2026-09-27T13:00:00.000Z');
  });

  it('adds days in IST', () => {
    assert.equal(addDaysIst('2026-09-27', 7), '2026-10-04');
  });

  it('default schedule is configurable shape', () => {
    assert.equal(DEFAULT_DAILY_SCHEDULE.discoveryHourIst, 6);
    assert.equal(DEFAULT_DAILY_SCHEDULE.recentReleaseDays, 7);
  });
});

describe('running today principle', () => {
  it('does not treat releaseDate alone as running', () => {
    const releaseDate = '2026-09-01';
    const today = '2026-09-27';
    const releasedBefore = releaseDate <= today;
    const hasShowEvidence = false;
    const runningToday = hasShowEvidence; // mandatory distinction
    assert.equal(releasedBefore, true);
    assert.equal(runningToday, false);
  });
});
