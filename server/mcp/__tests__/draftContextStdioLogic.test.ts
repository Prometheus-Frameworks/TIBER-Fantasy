import {
  AmbiguousCandidateNamesError,
  CandidateNamesValidationError,
  isExpectedTrailingProductionArtifact,
  selectAdpCandidates,
  TRAILING_PRODUCTION_SOURCE_REFERENCE,
  unavailableInsufficientPopulation,
} from '../draftContextStdioLogic';
import type { TrailingProductionArtifact } from '../draftContextTrailingVor';

function validArtifact(): TrailingProductionArtifact {
  return {
    schema_version: 'draft_trailing_production_v0',
    authority: 'promoted_governed_historical_evidence',
    season: 2025,
    scoring: 'ppr',
    source: {
      ...TRAILING_PRODUCTION_SOURCE_REFERENCE,
      promotion_review: 'TIBER-Data#202',
      promoted_at: '2026-07-06T00:00:00Z',
    },
    player_count: 0,
    players: [],
  };
}

describe('draft-context stdio pure logic', () => {
  test('accepts only the exact source identity pinned by the cache builder', () => {
    expect(isExpectedTrailingProductionArtifact(validArtifact())).toBe(true);

    const sourceFields = ['repository', 'commit_sha', 'path', 'blob_sha', 'artifact_id', 'source_status'] as const;
    for (const field of sourceFields) {
      const artifact = validArtifact();
      artifact.source[field] = `wrong-${field}`;
      expect(isExpectedTrailingProductionArtifact(artifact)).toBe(false);
    }
  });

  test('computes unmatched candidates from every match before limiting returned rows', () => {
    const result = selectAdpCandidates(
      [{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Gamma' }],
      ['Alpha', 'Beta', 'Gamma', 'Missing'],
      2,
    );

    expect(result.players).toEqual([{ name: 'Alpha' }, { name: 'Beta' }]);
    expect(result.unmatchedCandidates).toEqual(['Missing']);
  });

  test('preserves the adapter unavailable status for insufficient populations', () => {
    expect(
      unavailableInsufficientPopulation({
        status: 'insufficient_population',
        position: 'QB',
        requested_replacement_rank: 3,
        eligible_player_count: 2,
      }),
    ).toEqual({
      status: 'unavailable_insufficient_population',
      position: 'QB',
      requested_replacement_rank: 3,
      eligible_player_count: 2,
    });
  });

  test.each([
    ['Marvin Harrison Jr', 'Marvin Harrison Jr.'],
    ['marvin harrison', 'Marvin Harrison Jr.'],
    ['Kenneth Walker', 'Kenneth Walker III'],
    ['DJ Moore', 'D.J. Moore'],
    ['JaMarr Chase', "Ja'Marr Chase"],
    ['Amon Ra St Brown', 'Amon-Ra St. Brown'],
    ['  Puka   Nacua ', 'Puka Nacua'],
    ['Jose Nunez', 'José Núñez'],
  ])('matches requested %p to snapshot name %p after normalization', (requested, snapshotName) => {
    const result = selectAdpCandidates([{ name: snapshotName }, { name: 'Someone Else' }], [requested], 50);
    expect(result.players).toEqual([{ name: snapshotName }]);
    expect(result.unmatchedCandidates).toEqual([]);
  });

  test('reports names that match nothing using the caller-supplied spelling', () => {
    const result = selectAdpCandidates([{ name: 'Puka Nacua' }], ['Puka Nacua', 'Not A Player'], 50);
    expect(result.players).toEqual([{ name: 'Puka Nacua' }]);
    expect(result.unmatchedCandidates).toEqual(['Not A Player']);
  });

  test.each([
    ['an empty list', []],
    ['a blank name', ['Puka Nacua', '   ']],
    ['a punctuation-only name', ['.']],
  ])('treats %s as a validation error, not zero players or the full board', (_label, names) => {
    expect(() => selectAdpCandidates([{ name: 'Puka Nacua' }], names, 50)).toThrow(CandidateNamesValidationError);
  });

  test('leaves an omitted candidate list as the full board', () => {
    const result = selectAdpCandidates([{ name: 'Alpha' }, { name: 'Beta' }], undefined, 50);
    expect(result.players).toEqual([{ name: 'Alpha' }, { name: 'Beta' }]);
  });

  test('rejects a normalized name collision before applying the result limit', () => {
    const board = [{ name: 'Alex Example Jr.' }, { name: 'Alex Example' }];
    expect(() => selectAdpCandidates(board, ['Alex Example'], 1)).toThrow(AmbiguousCandidateNamesError);
    expect(selectAdpCandidates(board, undefined, 1).players).toEqual([board[0]]);
  });

  test('flags truncation and reports the total match count when the limit cuts results', () => {
    const board = [{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Gamma' }];

    const truncated = selectAdpCandidates(board, ['Alpha', 'Beta', 'Gamma'], 2);
    expect(truncated.players).toHaveLength(2);
    expect(truncated.totalMatched).toBe(3);
    expect(truncated.truncated).toBe(true);

    const complete = selectAdpCandidates(board, undefined, 3);
    expect(complete.totalMatched).toBe(3);
    expect(complete.truncated).toBe(false);
  });
});
