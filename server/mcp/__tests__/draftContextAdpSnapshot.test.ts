import { assessSnapshotFreshness } from '../draftContextAdpSnapshot';

const NOW = Date.parse('2026-08-10T12:00:00Z');

describe('draft-context ADP snapshot freshness', () => {
  test('reports a recent valid timestamp as current and an old one as stale', () => {
    expect(assessSnapshotFreshness('2026-08-09T12:00:00Z', NOW)).toEqual({
      age_days: 1,
      freshness: 'current_within_pilot_threshold',
      freshness_reason: null,
    });
    expect(assessSnapshotFreshness('2026-08-01T12:00:00.000Z', NOW)).toEqual({
      age_days: 9,
      freshness: 'stale',
      freshness_reason: null,
    });
  });

  test.each([
    ['missing (undefined)', undefined, 'missing_fetched_at'],
    ['missing (empty string)', '', 'missing_fetched_at'],
    ['non-string', 1723291200000, 'missing_fetched_at'],
    ['unparseable', 'not-a-date', 'unparseable_fetched_at'],
    ['not ISO-8601 with time and zone', '1', 'unparseable_fetched_at'],
    ['in the future', '2026-08-11T12:00:00Z', 'future_fetched_at'],
  ])('fails closed when fetched_at is %s', (_label, fetchedAt, reason) => {
    const result = assessSnapshotFreshness(fetchedAt as unknown, NOW);
    expect(result).toEqual({ age_days: null, freshness: 'unknown_invalid_fetched_at', freshness_reason: reason });
    expect(result.freshness).not.toBe('current_within_pilot_threshold');
  });
});
