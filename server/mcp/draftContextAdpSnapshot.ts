import { readFile } from 'fs/promises';
import { resolve } from 'path';

export const STALE_AFTER_DAYS = 3;

export const SNAPSHOTS: Record<string, string> = {
  'ppr:10': 'data/adp/adp_snapshot_latest_ppr_10tm.json',
  'ppr:12': 'data/adp/adp_snapshot_latest_ppr_12tm.json',
  'half-ppr:10': 'data/adp/adp_snapshot_latest_half-ppr_10tm.json',
};

export type AdpPlayer = {
  name: string;
  position: string;
  team: string;
  adp: number;
  adp_formatted?: string;
  times_drafted?: number;
  high?: number;
  low?: number;
  stdev?: number;
  bye?: number;
};

export type AdpSnapshot = {
  schema_version: string;
  source: { name: string; url: string; fetched_at: string };
  params: { format: string; teams: number; year: number };
  ffc_meta?: Record<string, unknown>;
  player_count: number;
  players: AdpPlayer[];
};

export function supportedSnapshotShapes() {
  return Object.keys(SNAPSHOTS).map((key) => {
    const [format, teams] = key.split(':');
    return { format, teams: Number(teams) };
  });
}

// ISO-8601 date-time with an explicit zone. Date.parse alone accepts inputs such as "1".
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export type SnapshotFreshness =
  | { age_days: number; freshness: 'stale' | 'current_within_pilot_threshold'; freshness_reason: null }
  | {
      age_days: null;
      freshness: 'unknown_invalid_fetched_at';
      freshness_reason: 'missing_fetched_at' | 'unparseable_fetched_at' | 'future_fetched_at';
    };

function invalidFreshness(
  reason: 'missing_fetched_at' | 'unparseable_fetched_at' | 'future_fetched_at',
): SnapshotFreshness {
  return { age_days: null, freshness: 'unknown_invalid_fetched_at', freshness_reason: reason };
}

// Fails closed: a missing, unparseable, or future fetched_at is never reported as current.
export function assessSnapshotFreshness(fetchedAt: unknown, nowMs: number = Date.now()): SnapshotFreshness {
  if (typeof fetchedAt !== 'string' || fetchedAt.trim() === '') return invalidFreshness('missing_fetched_at');
  const fetchedMs = Date.parse(fetchedAt);
  if (!ISO_DATE_TIME.test(fetchedAt) || Number.isNaN(fetchedMs)) return invalidFreshness('unparseable_fetched_at');
  const ms = nowMs - fetchedMs;
  if (ms < 0) return invalidFreshness('future_fetched_at');
  const ageDays = Math.floor(ms / 86_400_000);
  return {
    age_days: ageDays,
    freshness: ageDays > STALE_AFTER_DAYS ? 'stale' : 'current_within_pilot_threshold',
    freshness_reason: null,
  };
}

export type AdpSnapshotLoadResult =
  | { status: 'ok'; path: string; snapshot: AdpSnapshot }
  | {
      status: 'unsupported_configuration';
      requested: { format: string; teams: number };
      supported: Array<{ format: string; teams: number }>;
      substitution_performed: false;
    }
  | {
      status: 'snapshot_unreadable' | 'snapshot_invalid_json' | 'snapshot_invalid_shape';
      requested: { format: string; teams: number };
      artifact_path: string;
      reason: string;
      substitution_performed: false;
    }
  | {
      status: 'snapshot_params_mismatch';
      requested: { format: string; teams: number };
      artifact_path: string;
      artifact_params: { format: unknown; teams: unknown };
      substitution_performed: false;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function shapeProblem(value: unknown): string | null {
  if (!isRecord(value)) return 'artifact root is not an object';
  if (!isRecord(value.source)) return 'source is missing or not an object';
  if (!isRecord(value.params)) return 'params is missing or not an object';
  if (!Array.isArray(value.players)) return 'players is missing or not an array';
  if (!value.players.every((player) => isRecord(player) && typeof player.name === 'string')) {
    return 'players contains an entry without a string name';
  }
  return null;
}

// repoRoot must be the repository root (resolved from the module location by the caller),
// never process.cwd(): the MCP client may launch the server from any directory.
export async function loadAdpSnapshot(format: string, teams: number, repoRoot: string): Promise<AdpSnapshotLoadResult> {
  const requested = { format, teams };
  const path = SNAPSHOTS[`${format}:${teams}`];
  if (!path) {
    return { status: 'unsupported_configuration', requested, supported: supportedSnapshotShapes(), substitution_performed: false };
  }
  const failure = (status: 'snapshot_unreadable' | 'snapshot_invalid_json' | 'snapshot_invalid_shape', reason: string) =>
    ({ status, requested, artifact_path: path, reason, substitution_performed: false }) as const;

  let text: string;
  try {
    text = await readFile(resolve(repoRoot, path), 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return failure('snapshot_unreadable', code ? `read failed (${code})` : 'read failed');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return failure('snapshot_invalid_json', error instanceof Error ? error.message : 'JSON parse failed');
  }

  const problem = shapeProblem(parsed);
  if (problem) return failure('snapshot_invalid_shape', problem);

  const snapshot = parsed as AdpSnapshot;
  if (snapshot.params.format !== format || snapshot.params.teams !== teams) {
    return {
      status: 'snapshot_params_mismatch',
      requested,
      artifact_path: path,
      artifact_params: { format: snapshot.params.format, teams: snapshot.params.teams },
      substitution_performed: false,
    };
  }

  return { status: 'ok', path, snapshot };
}
