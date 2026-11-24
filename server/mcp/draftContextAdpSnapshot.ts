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

export async function loadAdpSnapshot(
  format: string,
  teams: number,
): Promise<{ path: string; snapshot: AdpSnapshot } | null> {
  const path = SNAPSHOTS[`${format}:${teams}`];
  if (!path) return null;
  const text = await readFile(resolve(process.cwd(), path), 'utf8');
  return { path, snapshot: JSON.parse(text) as AdpSnapshot };
}
