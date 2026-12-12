// Async loader hooks for Node versions without `module.registerHooks` (Core Build runs Node 20).
// Same behaviour as the synchronous hooks in cloudflareWorkersStub.mjs.
const URL_ID = 'tiber-test:cloudflare-workers';
const source = 'export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'cloudflare:workers') return { url: URL_ID, shortCircuit: true };
  return nextResolve(specifier, context);
}
export async function load(url, context, nextLoad) {
  if (url === URL_ID) return { format: 'module', source, shortCircuit: true };
  return nextLoad(url, context);
}
