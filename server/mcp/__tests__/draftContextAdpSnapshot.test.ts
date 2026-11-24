import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { assessSnapshotFreshness, loadAdpSnapshot, SNAPSHOTS } from '../draftContextAdpSnapshot';
import { loadTrailingProduction } from '../draftContextStdioLogic';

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

describe('draft-context ADP snapshot loading', () => {
  let repoRoot: string;

  function writeSnapshot(relativePath: string, body: string) {
    const full = join(repoRoot, relativePath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, body, 'utf8');
  }

  function validSnapshot(overrides: Record<string, unknown> = {}) {
    return JSON.stringify({
      schema_version: 'test',
      source: { name: 'FFC', url: 'https://example.invalid', fetched_at: '2026-08-07T00:00:00Z' },
      params: { format: 'ppr', teams: 12, year: 2026 },
      player_count: 1,
      players: [{ name: 'Sentinel Player', position: 'WR', team: 'TST', adp: 1 }],
      ...overrides,
    });
  }

  beforeEach(() => {
    repoRoot = mkdtempSync(join(tmpdir(), 'draft-mcp-snapshot-'));
  });

  afterEach(() => {
    rmSync(repoRoot, { recursive: true, force: true });
  });

  test('resolves the artifact against the given repo root, not the process cwd', async () => {
    writeSnapshot(SNAPSHOTS['ppr:12'], validSnapshot());
    const result = await loadAdpSnapshot('ppr', 12, repoRoot);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.snapshot.players.map((player) => player.name)).toEqual(['Sentinel Player']);
  });

  test('returns unsupported_configuration for a shape with no committed snapshot', async () => {
    await expect(loadAdpSnapshot('ppr', 14, repoRoot)).resolves.toMatchObject({
      status: 'unsupported_configuration',
    });
  });

  test('returns a structured error when the artifact cannot be read', async () => {
    await expect(loadAdpSnapshot('ppr', 12, repoRoot)).resolves.toMatchObject({
      status: 'snapshot_unreadable',
      artifact_path: SNAPSHOTS['ppr:12'],
    });
  });

  test('returns a structured error when the artifact is not valid JSON', async () => {
    writeSnapshot(SNAPSHOTS['ppr:12'], '{ not json');
    await expect(loadAdpSnapshot('ppr', 12, repoRoot)).resolves.toMatchObject({
      status: 'snapshot_invalid_json',
    });
  });

  test.each([
    ['source is missing', { source: undefined }],
    ['source is not an object', { source: 'FFC' }],
    ['params is missing', { params: undefined }],
    ['players is not an array', { players: {} }],
  ])('rejects the artifact when %s', async (_label, overrides) => {
    writeSnapshot(SNAPSHOTS['ppr:12'], validSnapshot(overrides));
    await expect(loadAdpSnapshot('ppr', 12, repoRoot)).resolves.toMatchObject({
      status: 'snapshot_invalid_shape',
    });
  });

  test.each([
    ['team count', { params: { format: 'ppr', teams: 10, year: 2026 } }],
    ['format', { params: { format: 'half-ppr', teams: 12, year: 2026 } }],
  ])('rejects an artifact whose %s does not match the request', async (_label, overrides) => {
    writeSnapshot(SNAPSHOTS['ppr:12'], validSnapshot(overrides));
    await expect(loadAdpSnapshot('ppr', 12, repoRoot)).resolves.toMatchObject({
      status: 'snapshot_params_mismatch',
      requested: { format: 'ppr', teams: 12 },
      substitution_performed: false,
    });
  });
});

describe('draft-context trailing production cache loading', () => {
  test('resolves the cache against the given repo root and reports absence as null', async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'draft-mcp-cache-'));
    try {
      await expect(loadTrailingProduction(repoRoot)).resolves.toBeNull();
    } finally {
      rmSync(repoRoot, { recursive: true, force: true });
    }
  });
});
