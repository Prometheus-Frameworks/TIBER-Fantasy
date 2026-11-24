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

export function assessSnapshotFreshness(fetchedAt: string, nowMs: number = Date.now()) {
  const ms = nowMs - Date.parse(fetchedAt);
  const ageDays = Math.max(0, Math.floor(ms / 86_400_000));
  return {
    age_days: ageDays,
    freshness: ageDays > STALE_AFTER_DAYS ? 'stale' : 'current_within_pilot_threshold',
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
