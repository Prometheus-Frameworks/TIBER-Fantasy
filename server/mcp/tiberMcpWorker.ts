/**
 * TIBER MCP v1: one OAuth-protected MCP server for Claude and ChatGPT (candidate, not deployed).
 * Spec: docs/mcp/tiber-mcp-oauth-v1-spec.md. Runbook: docs/mcp/tiber-mcp-oauth-v1-runbook.md.
 *
 * This Worker is its own OAuth 2.1 authorization server (via `@cloudflare/workers-oauth-provider`)
 * and its only protected resource is `<TIBER_MCP_PUBLIC_URL>`, which must end in `/mcp`.
 *
 * Request order (fail closed; each step refuses before the next runs):
 *   1. settings: admission switch, public URL, sign-in provider, accounts and the ROS decision
 *      must all be explicitly set, otherwise 503 with the name of what is missing
 *   2. the request host must be the configured public host, otherwise 421
 *   3. the library serves discovery, registration and the token endpoint, and for `/mcp` accepts
 *      only a live access token it issued for this resource; anything else gets `401` with the
 *      `resource_metadata` pointer that starts sign-in in Claude and ChatGPT
 *   4. `api.ts` maps the token's subject to that person's account and runs the read-only tools
 *
 * The Sites reader (`leagueReaderWorker.ts`) and the #428 Claude adapter are not used or changed.
 * The frozen ROP input is never bundled: the companion build script refuses it.
 */
import { OAuthProvider, type OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import { readConfig, redirectUriAllowed, type Config, type RawEnv } from './tiberMcp/config';
import { handleDefault, SCOPE } from './tiberMcp/authorize';
import { handleApi, type ApiContext } from './tiberMcp/api';

type Env = RawEnv & { OAUTH_KV?: unknown; OAUTH_PROVIDER?: OAuthHelpers };
/** The part of the Workers execution context this entry passes through; no Workers type package is installed. */
export type WorkerContext = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void; props?: unknown };
const json = (status: number, reason: string) => Response.json({ error: reason }, { status, headers: { 'Cache-Control': 'no-store' } });
const config = (env: Env): Config => {
  const result = readConfig(env);
  if (!result.ok) throw new Error(result.reason); // unreachable: checked before the provider runs
  return result.config;
};

export const ACCESS_TOKEN_TTL_SECONDS = 3600;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 3600;

export function providerOptions(settings: Pick<Config, 'resource' | 'issuer' | 'extraRedirectUris'>) {
  return {
    apiRoute: settings.resource,
    apiHandler: { fetch: (request: Request, env: Env, ctx: WorkerContext) => handleApi(request, config(env), ctx as unknown as ApiContext) },
    defaultHandler: { fetch: (request: Request, env: Env) => handleDefault(request, env.OAUTH_PROVIDER!, config(env)) },
    authorizeEndpoint: `${settings.issuer}/authorize`,
    tokenEndpoint: `${settings.issuer}/oauth/token`,
    clientRegistrationEndpoint: `${settings.issuer}/oauth/register`,
    // One read scope. No OIDC scopes are advertised: ChatGPT requests any that are, and this
    // server issues no ID tokens. Refresh tokens are issued without `offline_access`.
    scopesSupported: [SCOPE],
    requiredScopes: [SCOPE],
    resourceMetadata: { resource: settings.resource, authorization_servers: [settings.issuer], resource_name: 'TIBER League Context' },
    accessTokenTTL: ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenTTL: REFRESH_TOKEN_TTL_SECONDS,
    // Dynamic registration is open to anyone, so a client may only name redirect URIs that belong
    // to Claude, ChatGPT or a local Claude Code. The consent page repeats the check.
    clientRegistrationCallback: ({ clientMetadata }: { clientMetadata: Record<string, unknown> }) => {
      const uris = clientMetadata.redirect_uris;
      if (!Array.isArray(uris) || !uris.length || uris.length > 8
        || !uris.every(uri => typeof uri === 'string' && redirectUriAllowed(uri, settings.extraRedirectUris))) {
        const hosts = Array.isArray(uris) ? uris.slice(0, 8).map(uri => { try { return new URL(String(uri)).host; } catch { return 'unparseable'; } }) : [];
        console.warn(JSON.stringify({ event: 'tiber_mcp_registration_refused', redirectHosts: hosts }));
        return { code: 'invalid_redirect_uri', description: 'Only Claude and ChatGPT redirect URIs can be registered.' };
      }
      return undefined;
    },
  };
}

let cached: { key: string; provider: OAuthProvider<Env> } | undefined;

export default {
  async fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
    const result = readConfig(env);
    if (!result.ok) return json(503, result.reason);
    if (!env.OAUTH_KV) return json(503, 'token_store_unconfigured');
    // Tokens are issued for one URL. A second hostname for the same Worker is not that URL.
    if (new URL(request.url).origin !== result.config.issuer) return json(421, 'wrong_host');
    const key = JSON.stringify([result.config.resource, result.config.extraRedirectUris]);
    if (!cached || cached.key !== key) cached = { key, provider: new OAuthProvider<Env>(providerOptions(result.config) as never) };
    // OpenAI's auth doc shows the protected-resource document at the root well-known path; the
    // library serves it at the path-suffixed one Claude probes first. Answer both with one document.
    const url = new URL(request.url);
    if (url.pathname === '/.well-known/oauth-protected-resource' && (request.method === 'GET' || request.method === 'HEAD')) {
      return cached.provider.fetch(new Request(`${result.config.issuer}/.well-known/oauth-protected-resource/mcp`, request), env, ctx as never);
    }
    return cached.provider.fetch(request, env, ctx as never);
  },
};
