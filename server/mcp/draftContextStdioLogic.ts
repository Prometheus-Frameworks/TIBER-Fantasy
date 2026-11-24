import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { TRAILING_PRODUCTION_CACHE_PATH, type TrailingProductionArtifact } from './draftContextTrailingVor';

export const TRAILING_PRODUCTION_SOURCE_REFERENCE = {
  repository: 'Prometheus-Frameworks/TIBER-Data',
  commit_sha: 'cc2b7842b99e1184c04a605a1860c5ab25267ae8',
  path: 'exports/promoted/nfl/player_season_coverage_v0.json',
  blob_sha: 'f7b2918b978d842cd8753a7f3dedd3836934859b',
  artifact_id: 'player_season_coverage_v0',
  source_status: 'promoted_governed_artifact',
} as const;

export function isExpectedTrailingProductionArtifact(value: unknown): value is TrailingProductionArtifact {
  if (!value || typeof value !== 'object') return false;

  const artifact = value as Partial<TrailingProductionArtifact>;
  const source = artifact.source;
  return (
    artifact.schema_version === 'draft_trailing_production_v0' &&
    artifact.authority === 'promoted_governed_historical_evidence' &&
    artifact.season === 2025 &&
    artifact.scoring === 'ppr' &&
    source?.repository === TRAILING_PRODUCTION_SOURCE_REFERENCE.repository &&
    source.commit_sha === TRAILING_PRODUCTION_SOURCE_REFERENCE.commit_sha &&
    source.path === TRAILING_PRODUCTION_SOURCE_REFERENCE.path &&
    source.blob_sha === TRAILING_PRODUCTION_SOURCE_REFERENCE.blob_sha &&
    source.artifact_id === TRAILING_PRODUCTION_SOURCE_REFERENCE.artifact_id &&
    source.source_status === TRAILING_PRODUCTION_SOURCE_REFERENCE.source_status &&
    Array.isArray(artifact.players) &&
    artifact.player_count === artifact.players.length
  );
}

const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

// Match key for player names: case, accents, punctuation, spacing, and a trailing generational
// suffix (Jr, Jr., Sr, II-V) are ignored. "D.J. Moore" and "DJ Moore" share a key, as do
// "Marvin Harrison Jr." and "Marvin Harrison".
export function normalizePlayerName(name: string): string {
  const tokens = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length > 1 && NAME_SUFFIXES.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join('');
}

export class CandidateNamesValidationError extends Error {
  constructor(
    message: string,
    readonly invalidNames: string[],
  ) {
    super(message);
    this.name = 'CandidateNamesValidationError';
  }
}

// An omitted list means "no filter". An empty list, or a name with nothing left to match after
// normalization, is a caller error: it is never read as zero players or as the full board.
export function validateCandidateNames(candidateNames: string[] | undefined): void {
  if (candidateNames === undefined) return;
  if (candidateNames.length === 0) {
    throw new CandidateNamesValidationError('candidateNames must be omitted or contain at least one name', []);
  }
  const invalid = candidateNames.filter((name) => normalizePlayerName(name) === '');
  if (invalid.length > 0) {
    throw new CandidateNamesValidationError('candidateNames contains names with no matchable characters', invalid);
  }
}

export class AmbiguousCandidateNamesError extends Error {
  constructor(readonly matches: Array<{ requested_name: string; matching_names: string[] }>) {
    super('Candidate names match multiple snapshot rows');
    this.name = 'AmbiguousCandidateNamesError';
  }
}

export function selectAdpCandidates<T extends { name: string }>(
  allPlayers: T[],
  candidateNames: string[] | undefined,
  limit: number,
) {
  validateCandidateNames(candidateNames);
  const wanted = candidateNames?.map((name) => ({ raw: name, key: normalizePlayerName(name) }));
  const wantedKeys = new Set(wanted?.map(({ key }) => key));
  const allMatches = allPlayers.filter((player) => !wanted || wantedKeys.has(normalizePlayerName(player.name)));
  const matchesByKey = new Map<string, string[]>();
  for (const player of allMatches) {
    const key = normalizePlayerName(player.name);
    const names = matchesByKey.get(key) ?? [];
    names.push(player.name);
    matchesByKey.set(key, names);
  }
  const ambiguous = (wanted ?? []).flatMap(({ raw, key }) => {
    const names = matchesByKey.get(key);
    return names && names.length > 1 ? [{ requested_name: raw, matching_names: names }] : [];
  });
  if (ambiguous.length > 0) throw new AmbiguousCandidateNamesError(ambiguous);
  const unmatchedCandidates = wanted?.filter(({ key }) => !matchesByKey.has(key)).map(({ raw }) => raw) ?? [];

  return {
    players: allMatches.slice(0, limit),
    unmatchedCandidates,
    totalMatched: allMatches.length,
    truncated: allMatches.length > limit,
  };
}

type InsufficientPopulationCalculation = {
  status: 'insufficient_population';
  position: string;
  requested_replacement_rank: number;
  eligible_player_count: number;
};

export function unavailableInsufficientPopulation(calculation: InsufficientPopulationCalculation) {
  return {
    ...calculation,
    status: 'unavailable_insufficient_population' as const,
  };
}

// repoRoot must be the repository root (resolved from the module location by the caller), never process.cwd().
export async function loadTrailingProduction(
  repoRoot: string,
): Promise<{ path: string; artifact: TrailingProductionArtifact } | null> {
  const path = TRAILING_PRODUCTION_CACHE_PATH;
  try {
    const text = await readFile(resolve(repoRoot, path), 'utf8');
    const artifact: unknown = JSON.parse(text);
    if (!isExpectedTrailingProductionArtifact(artifact)) {
      throw new Error('local trailing-production cache failed shape/authority validation');
    }
    return { path, artifact };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
