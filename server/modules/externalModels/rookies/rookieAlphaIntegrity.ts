import { createHash } from 'node:crypto';

// Consumer-owned expectations. Never derive a trusted digest from the runtime registry.
export const ALPHA_FILE = '2026_rookie_alpha_predraft_v0.json';
export const ALPHA_RESOURCE = 'exports/promoted/rookie-alpha/' + ALPHA_FILE;
export const REGISTRY_FILE = 'promoted_integrity_registry_v0.json';
const REGISTRY_SCHEMA = 'promoted-integrity-registry-v0.2.0';

const ALPHA_PINS = {
  current: {
    commit: '74df1862edca42e25de80b9da04e4bbdad6ba593',
    bytes: 170552,
    sha256: '8edeb2382438a77c09ecfa36389390f98133d9cbee2645156648b51631e7a0d0',
    registrySha256: 'f3a810d8496633989f14dc88a708f41a097b14c13972acbca56b8f8736aa1913',
  },
  // Base of TIBER-Rookies #321. Only this exact pair is known to be superseded.
  prior: {
    commit: 'c53b80c1421c1faf51a0919df247267684adfb45',
    bytes: 191496,
    sha256: '5a7c6c945ad477c1a54e61e7337e9f5bd6b5e69455669ca4700d7668fe9816e3',
    registrySha256: '6d7a2fe983752de764d3e4456d7370d42b1e475b2089cc3da22549fb19e18d62',
  },
};

export type RegistryEvidence = Buffer | 'registry_missing' | 'registry_unreadable' | 'resource_unmapped';

const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const nonempty = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;

// A narrow consumer check. Other families and the manifest remain the producer's responsibility.
function checkEntry(raw: Buffer, bytes: number, sha256: string) {
  let registry: unknown;
  try {
    registry = JSON.parse(raw.toString('utf8'));
  } catch {
    return 'registry_invalid';
  }
  if (!record(registry) || !Array.isArray(registry.families)) return 'registry_invalid';
  if (registry.schema_version !== REGISTRY_SCHEMA) return 'registry_schema_mismatch';

  const families = registry.families.filter(f => record(f) && f.family === 'rookie-alpha');
  if (!families.length) return 'family_missing';
  if (families.length !== 1) return 'family_duplicate';
  const entries: unknown = families[0].artifacts;
  if (!Array.isArray(entries)) return 'registry_invalid';

  const paths = new Set<string>();
  let result = 'entry_missing';
  for (const entry of entries) {
    if (!record(entry) || !nonempty(entry.path) ||
        /[\\:]/.test(entry.path) || entry.path.split('/').some(p => !p || p === '.' || p === '..') ||
        !Number.isSafeInteger(entry.bytes) || Number(entry.bytes) < 0 ||
        typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      return 'registry_invalid';
    }
    if (paths.has(entry.path)) return 'entry_duplicate';
    paths.add(entry.path);
    if (entry.path === ALPHA_FILE) {
      result = entry.bytes === bytes && entry.sha256 === sha256 ? 'match' : 'digest_mismatch';
    }
  }
  return result;
}

// The pre-draft payload declares a model version, no root schema_version.
// Explicit null and zero are different valid observations. Never rewrite either.
function checkShape(payload: unknown) {
  if (!record(payload)) return 'invalid_payload';
  if (payload.season !== 2026) return 'season_mismatch';
  const model = payload.model;
  if (!record(model) || model.name !== 'tiber-rookie-alpha' || model.stage !== 'pre-draft' ||
      model.model_version !== 'rookie-alpha-predraft-v0.5.0') return 'model_mismatch';
  if (!Array.isArray(payload.players) || !payload.players.length) return 'invalid_rows';

  const ids = new Set<string>();
  for (const row of payload.players) {
    if (!record(row) || !nonempty(row.player_id) || !nonempty(row.player_name) ||
        !nonempty(row.position) || ids.has(row.player_id)) return 'invalid_identity';
    ids.add(row.player_id);
    if (!record(row.scores)) return 'invalid_score';
    const score = row.scores.rookie_alpha_0_100;
    if (score !== null && (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100)) {
      return 'invalid_score';
    }
    const rank = row.rookie_alpha_rank;
    if (rank !== null && (!Number.isSafeInteger(rank) || Number(rank) < 1)) return 'invalid_rank';
  }
  return 'match';
}

export function assessRookieAlpha(
  raw: Buffer, payload: unknown, registry: RegistryEvidence, pins = ALPHA_PINS,
) {
  const bytes = raw.length;
  const sha256 = hash(raw);
  const registrySha256 = Buffer.isBuffer(registry) ? hash(registry) : null;
  const entry = Buffer.isBuffer(registry) ? checkEntry(registry, bytes, sha256) : registry;
  const fileMatches = bytes === pins.current.bytes && sha256 === pins.current.sha256;
  const registryMatches = registrySha256 === null ? null : registrySha256 === pins.current.registrySha256;

  function fileStatus() {
    if (entry !== 'match') return entry;
    if (fileMatches && registryMatches) return 'match';
    if (bytes === pins.prior.bytes && sha256 === pins.prior.sha256 &&
        registrySha256 === pins.prior.registrySha256) return 'superseded';
    return fileMatches ? 'registry_changed' : 'unreviewed_pair';
  }

  return {
    resource: ALPHA_RESOURCE, season: 2026, expected: { ...pins.current },
    observed: { bytes, sha256, registrySha256, checkoutCommit: null },
    fileMatches, registryMatches, entry, status: fileStatus(), shape: checkShape(payload),
  };
}
