import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import worker from '../../server/mcp/tiberMcpWorker';
import { resetApiStateForTests } from '../../server/mcp/tiberMcp/api';
import { memoryKv } from './memoryKv';

/** Shared harness for the TIBER MCP OAuth Worker tests. Every value here is synthetic. */
export const HOST = 'https://tiber-mcp.example';
export const RESOURCE = `${HOST}/mcp`;
export const CLAUDE_REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
export const CHATGPT_REDIRECT = 'https://chatgpt.com/connector_platform_oauth_redirect';
// Two people: provider account 1001 is linked to Sleeper user 111, account 2002 to Sleeper user 222.
export const ACCOUNTS = { 'github-1001': { sleeperUserId: '111', defaultLeagueId: '9001' }, 'github-2002': { sleeperUserId: '222' } };

export type TestEnv = Record<string, unknown> & { OAUTH_KV: ReturnType<typeof memoryKv> };
export const makeEnv = (extra: Record<string, unknown> = {}): TestEnv => ({
  TIBER_MCP_ADMISSION: 'oauth-v1', TIBER_MCP_PUBLIC_URL: RESOURCE, TIBER_MCP_SIGN_IN: 'github',
  TIBER_GITHUB_CLIENT_ID: 'synthetic-github-client', TIBER_GITHUB_CLIENT_SECRET: 'synthetic-github-secret',
  TIBER_MCP_ACCOUNTS: JSON.stringify(ACCOUNTS), TIBER_MCP_ROS_TOOL: 'off', TIBER_LEAGUE_SOURCE: 'public-sleeper',
  OAUTH_KV: memoryKv(), ...extra,
});
const ctx = () => ({ waitUntil() {}, passThroughOnException() {}, props: {} });
export const send = (env: TestEnv, request: Request) => worker.fetch(request, env as never, ctx());
export const reason = async (response: Response) => ((await response.json()) as { error?: string }).error;

export const rpc = (method: string, params: unknown = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
export const mcp = (env: TestEnv, body: unknown, headers: Record<string, string> = {}, host = HOST) =>
  send(env, new Request(`${host}/mcp`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-11-25', ...headers } }));
export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
export const callTool = async (env: TestEnv, token: string, name: string, args: unknown = {}) => {
  const response = await mcp(env, rpc('tools/call', { name, arguments: args }), bearer(token));
  assert.equal(response.status, 200, `tools/call ${name} HTTP status`);
  return ((await response.json()) as { result: { structuredContent: Record<string, any>; isError?: boolean } }).result;
};

/**
 * Deny-by-default network stub. Sign-in provider calls are answered from `upstreamUser`
 * (keyed by the code the test sent); Sleeper calls are recorded and answered with empty
 * synthetic league data. Anything else fails the test.
 */
export type Network = { reads: string[]; upstreamUser: Record<string, unknown>; restore: () => void };
export function stubNetwork(): Network {
  const original = globalThis.fetch;
  const network: Network = { reads: [], upstreamUser: {}, restore: () => { globalThis.fetch = original; } };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    network.reads.push(url);
    assert.equal(init?.redirect, 'manual', `redirects must not be followed: ${url}`);
    if (url === 'https://github.com/login/oauth/access_token' || url === 'https://oauth2.googleapis.com/token') {
      const form = new URLSearchParams(String(init?.body));
      assert.ok(form.get('code_verifier'), 'upstream exchange carries its PKCE verifier');
      return Response.json({ access_token: `upstream-token-for:${form.get('code')}`, token_type: 'bearer' });
    }
    if (url === 'https://api.github.com/user' || url === 'https://openidconnect.googleapis.com/v1/userinfo') {
      const code = String(new Headers(init?.headers).get('authorization')).replace('Bearer upstream-token-for:', '');
      return code in network.upstreamUser ? Response.json(network.upstreamUser[code]) : new Response('no', { status: 401 });
    }
    const user = url.match(/^https:\/\/api\.sleeper\.app\/v1\/user\/(\d+)$/);
    if (user) return Response.json({ user_id: user[1], username: `synthetic${user[1]}`, display_name: `Synthetic ${user[1]}` });
    if (/^https:\/\/api\.sleeper\.app\/v1\/user\/\d+\/leagues\/nfl\/\d{4}$/.test(url)) return Response.json([]);
    if (url === 'https://api.sleeper.app/v1/state/nfl') return Response.json({ season: '2026', season_type: 'regular', leg: 14 });
    throw new Error(`Unexpected network read in test: ${url}`);
  }) as typeof fetch;
  return network;
}

const cookiesOf = (response: Response) => response.headers.getSetCookie().map(cookie => cookie.split(';')[0]).filter(cookie => !cookie.endsWith('=')).join('; ');
const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

export async function register(env: TestEnv, redirectUri = CLAUDE_REDIRECT, name = 'Claude'): Promise<string> {
  const response = await send(env, new Request(`${HOST}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: name, redirect_uris: [redirectUri], grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'], token_endpoint_auth_method: 'none' }) }));
  assert.equal(response.status, 201, 'dynamic client registration');
  return ((await response.json()) as { client_id: string }).client_id;
}

export type Flow = { clientId: string; redirectUri: string; verifier: string; state: string };
export function authorizeUrl(flow: Flow, overrides: Record<string, string | null> = {}): string {
  const url = new URL(`${HOST}/authorize`);
  const params: Record<string, string | null> = { response_type: 'code', client_id: flow.clientId, redirect_uri: flow.redirectUri,
    state: flow.state, code_challenge: s256(flow.verifier), code_challenge_method: 'S256', resource: RESOURCE, scope: 'tiber:read', ...overrides };
  for (const [key, value] of Object.entries(params)) if (value !== null) url.searchParams.set(key, value);
  return url.href;
}

/** Consent page → approve → sign-in provider → callback. Returns the final redirect to the client. */
export async function signIn(env: TestEnv, network: Network, flow: Flow, upstreamUser: unknown, provider = 'github'): Promise<Response> {
  const consent = await send(env, new Request(authorizeUrl(flow)));
  assert.equal(consent.status, 200, 'consent page');
  const handle = (await consent.text()).match(/name="handle" value="([^"]+)"/)?.[1];
  assert.ok(handle, 'consent page carries a handle');
  const form = new URLSearchParams({ handle, provider }).toString();
  const approved = await send(env, new Request(`${HOST}/authorize`, { method: 'POST', body: form,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': String(form.length), Cookie: cookiesOf(consent) } }));
  assert.equal(approved.status, 302, 'approval redirects to the sign-in provider');
  const upstream = new URL(approved.headers.get('Location')!);
  const code = `code-${randomBytes(6).toString('hex')}`;
  network.upstreamUser[code] = upstreamUser;
  return send(env, new Request(`${HOST}/callback/${provider}?code=${code}&state=${encodeURIComponent(upstream.searchParams.get('state')!)}`,
    { headers: { Cookie: cookiesOf(approved) } }));
}

export type Tokens = { access_token: string; refresh_token: string; expires_in: number; token_type: string; scope?: string };
export async function exchange(env: TestEnv, form: Record<string, string>): Promise<Response> {
  return send(env, new Request(`${HOST}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString() }));
}

/** The whole connection as Claude or ChatGPT performs it, ending with tokens for `upstreamId`. */
export async function connect(env: TestEnv, network: Network, upstreamId: number, redirectUri = CLAUDE_REDIRECT): Promise<Tokens & { flow: Flow }> {
  resetApiStateForTests();
  const flow: Flow = { clientId: await register(env, redirectUri), redirectUri, verifier: randomBytes(32).toString('base64url'), state: randomBytes(8).toString('hex') };
  const done = await signIn(env, network, flow, { id: upstreamId, login: 'synthetic' });
  assert.equal(done.status, 302, 'callback redirects to the client');
  const back = new URL(done.headers.get('Location')!);
  assert.equal(back.origin + back.pathname, redirectUri);
  assert.equal(back.searchParams.get('state'), flow.state);
  assert.equal(back.searchParams.get('iss'), HOST, 'RFC 9207 issuer on the authorization response');
  const token = await exchange(env, { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: redirectUri,
    client_id: flow.clientId, code_verifier: flow.verifier, resource: RESOURCE });
  assert.equal(token.status, 200, 'code exchange');
  return { ...((await token.json()) as Tokens), flow };
}
