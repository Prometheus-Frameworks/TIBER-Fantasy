// Test-only stand-in for the Workers runtime module the OAuth library imports. Node has no
// `cloudflare:workers`; the library needs only the WorkerEntrypoint base class from it.
// Use: node --import ./tests/support/cloudflareWorkersStub.mjs --import tsx --test ...
import * as nodeModule from 'node:module';

const source = 'export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
// Node 22.15+ has synchronous hooks; Node 20 (Core Build) gets the same hooks through `register`.
if (typeof nodeModule.registerHooks !== 'function') {
  nodeModule.register(new URL('./cloudflareWorkersHooks.mjs', import.meta.url));
} else nodeModule.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'cloudflare:workers') return { url: 'tiber-test:cloudflare-workers', shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'tiber-test:cloudflare-workers') return { format: 'module', source, shortCircuit: true };
    return nextLoad(url, context);
  },
});
// The library warns at import that CIMD is off without a Workers compatibility flag. CIMD is not
// used by this Worker; keep that one line out of test output and leave every other warning alone.
const warn = console.warn;
console.warn = (...args) => { if (!String(args[0]).startsWith('CIMD (Client ID Metadata Document) is disabled')) warn(...args); };
