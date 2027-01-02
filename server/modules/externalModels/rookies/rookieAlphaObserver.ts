import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ALPHA_FILE, ALPHA_RESOURCE, REGISTRY_FILE, assessRookieAlpha, type RegistryEvidence } from './rookieAlphaIntegrity';

const LOG_INTERVAL_MS = 6 * 60 * 60 * 1000;

function resolveRegistry(sourcePath: string, registryPath?: string, resource?: string) {
  const source = path.resolve(sourcePath);
  if (resource && resource !== ALPHA_RESOURCE) return null;
  if (source.endsWith(path.sep + path.normalize(ALPHA_RESOURCE))) {
    return registryPath || path.resolve(path.dirname(source), '..', '..', REGISTRY_FILE);
  }
  // A detached copy needs an explicit binding. Never walk upward looking for a registry.
  return registryPath && resource === ALPHA_RESOURCE ? registryPath : null;
}

async function readRegistry(file: string | null): Promise<RegistryEvidence> {
  if (!file) return 'resource_unmapped';
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size > 1024 * 1024) return 'registry_unreadable';
    return await fs.readFile(file);
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? 'registry_missing' : 'registry_unreadable';
  }
}

// One resource per client. Keep warnings, recoveries and throttling local to that binding.
export function createRookieAlphaObserver(env = process.env) {
  if (env.ROOKIE_ALPHA_INTEGRITY_MODE !== 'warn') return undefined;
  const registryPath = env.ROOKIE_ALPHA_INTEGRITY_REGISTRY_PATH;
  const resource = env.ROOKIE_ALPHA_INTEGRITY_RESOURCE;
  let lastReason: string | undefined;
  let lastAt = 0;

  return async (sourcePath: string, season: number | undefined, raw: Buffer, payload: unknown) => {
    try {
      // An explicit file with no season keeps its identity across calendar years.
      if (season === undefined) {
        if (path.basename(sourcePath) !== ALPHA_FILE && resource !== ALPHA_RESOURCE) return;
      } else if (season !== 2026) return;

      const registry = await readRegistry(resolveRegistry(sourcePath, registryPath, resource));
      const result = assessRookieAlpha(raw, payload, registry);
      const ok = result.status === 'match' && result.shape === 'match';
      const reason = [result.status, result.shape, result.fileMatches, result.registryMatches].join('/');
      const now = Date.now();
      if (lastReason === reason && now - lastAt < LOG_INTERVAL_MS) return;

      const event = ok ? (lastReason && lastReason !== reason ? 'recovered' : 'match') : 'warning';
      const log = ok ? console.info : console.warn;
      log('[rookieAlphaIntegrity]', { mode: 'warn', event, checkedAt: new Date(now).toISOString(), ...result });
      lastReason = reason;
      lastAt = now;
    } catch {
      // Even an unavailable diagnostic sink must leave the original read or parse error intact.
    }
  };
}
