import { describe, expect, it } from 'vitest';
import { matchesSegment, normalizeSegmentFilters } from './segments';

const NOW = new Date('2026-12-24T00:00:00Z');
const TAG = '11111111-1111-4111-8111-111111111111';
const STAGE = '22222222-2222-4222-8222-222222222222';

describe('normalizeSegmentFilters', () => {
  it('drops non-uuid ids and dedupes', () => {
    const f = normalizeSegmentFilters({ tagIds: [TAG, TAG, 'nope', 5] });
    expect(f.tagIds).toEqual([TAG]);
  });
  it('nulls activity when days missing/invalid', () => {
    expect(normalizeSegmentFilters({ activityMode: 'active_within' }).activityMode).toBeNull();
    expect(normalizeSegmentFilters({ activityMode: 'bogus', activityDays: 7 }).activityMode).toBeNull();
  });
  it('clamps activity days', () => {
    expect(normalizeSegmentFilters({ activityMode: 'inactive_for', activityDays: 99999 }).activityDays).toBe(3650);
  });
});

describe('matchesSegment', () => {
  const base = { tagIds: [TAG], stageIds: [STAGE], lastActivityAt: '2026-12-20T00:00:00Z' };
  it('empty filters match everyone', () => {
    expect(matchesSegment(base, normalizeSegmentFilters({}), NOW)).toBe(true);
  });
  it('ANDs across groups', () => {
    const f = normalizeSegmentFilters({ tagIds: [TAG], stageIds: ['33333333-3333-4333-8333-333333333333'] });
    expect(matchesSegment(base, f, NOW)).toBe(false);
  });
  it('active_within excludes stale and never-active', () => {
    const f = normalizeSegmentFilters({ activityMode: 'active_within', activityDays: 7 });
    expect(matchesSegment(base, f, NOW)).toBe(true);
    expect(matchesSegment({ ...base, lastActivityAt: '2026-12-01T00:00:00Z' }, f, NOW)).toBe(false);
    expect(matchesSegment({ ...base, lastActivityAt: null }, f, NOW)).toBe(false);
  });
  it('inactive_for includes never-active, excludes recent', () => {
    const f = normalizeSegmentFilters({ activityMode: 'inactive_for', activityDays: 7 });
    expect(matchesSegment({ ...base, lastActivityAt: null }, f, NOW)).toBe(true);
    expect(matchesSegment(base, f, NOW)).toBe(false);
  });
});
