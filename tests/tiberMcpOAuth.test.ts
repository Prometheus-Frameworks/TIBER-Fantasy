// Run: node --import ./tests/support/cloudflareWorkersStub.mjs --import tsx --test tests/tiberMcpOAuth.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { getOAuthApi } from '@cloudflare/workers-oauth-provider';
import { providerOptions } from '../server/mcp/tiberMcpWorker';
import { readConfig, redirectUriAllowed } from '../server/mcp/tiberMcp/config';
import { createLeagueTools } from '../server/modules/leagueMcp/tools';
import { ROLE_TOOL } from '../server/modules/roleEvidence/roleHistory';
import { ACCOUNTS, CHATGPT_REDIRECT, CLAUDE_REDIRECT, HOST, RESOURCE, authorizeUrl, bearer, callTool, connect, exchange, makeEnv, mcp,
  reason, register, rpc, send, signIn, stubNetwork, type Flow, type Network, type TestEnv } from './support/tiberMcpHarness';
import { memoryKv } from './support/memoryKv';

const ROS = 'tiber_get_ros_schedule_strength';
const withNetwork = (fn: (network: Network) => Promise<void>) => async () => {
  const network = stubNetwork();
  try { await fn(network); } finally { network.restore(); }
};
const noNetwork = (fn: () => Promise<void>) => async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => { throw new Error('a refused request must not reach any source'); }) as typeof fetch;
  try { await fn(); } finally { globalThis.fetch = original; }
};
const grants = (env: TestEnv) => [...env.OAUTH_KV.entries.keys()].filter(key => key.startsWith('grant:'));
const toolNames = async (env: TestEnv, token: string) => {
  const response = await mcp(env, rpc('tools/list'), bearer(token));
  assert.equal(response.status, 200);
  return ((await response.json()) as { result: { tools: { name: string; annotations: Record<string, boolean> }[] } }).result.tools;
};
const newFlow = async (env: TestEnv, redirectUri = CLAUDE_REDIRECT): Promise<Flow> =>
  ({ clientId: await register(env, redirectUri), redirectUri, verifier: 'v'.repeat(43), state: 'synthetic-state' });

// ---------- Settings: every decision that is Joe's must be made explicitly ----------

test('closed by default: each unset or malformed setting refuses every route with a named reason', noNetwork(async () => {
  const cases: [Record<string, unknown>, string][] = [
    [{ TIBER_MCP_ADMISSION: undefined }, 'mcp_admission_disabled'], [{ TIBER_MCP_ADMISSION: 'disabled' }, 'mcp_admission_disabled'],
    [{ TIBER_MCP_ADMISSION: 'static-api-key-v1' }, 'mcp_admission_disabled'],
    [{ TIBER_MCP_PUBLIC_URL: undefined }, 'public_url_unconfigured'], [{ TIBER_MCP_PUBLIC_URL: 'http://tiber-mcp.example/mcp' }, 'public_url_unconfigured'],
    [{ TIBER_MCP_PUBLIC_URL: HOST }, 'public_url_unconfigured'], [{ TIBER_MCP_PUBLIC_URL: `${HOST}/mcp/` }, 'public_url_unconfigured'],
    [{ TIBER_MCP_PUBLIC_URL: 'https://TIBER-MCP.example/mcp' }, 'public_url_unconfigured'],
    [{ TIBER_MCP_SIGN_IN: undefined }, 'sign_in_provider_unconfigured'], [{ TIBER_MCP_SIGN_IN: 'facebook' }, 'sign_in_provider_unconfigured'],
    [{ TIBER_MCP_SIGN_IN: 'github,github' }, 'sign_in_provider_unconfigured'],
    [{ TIBER_MCP_SIGN_IN: 'github,google' }, 'sign_in_provider_unconfigured'], // google chosen without its client
    [{ TIBER_GITHUB_CLIENT_SECRET: undefined }, 'sign_in_provider_unconfigured'], [{ TIBER_GITHUB_CLIENT_ID: ' ' }, 'sign_in_provider_unconfigured'],
    [{ TIBER_MCP_ACCOUNTS: undefined }, 'accounts_unconfigured'], [{ TIBER_MCP_ACCOUNTS: '{}' }, 'accounts_unconfigured'],
    [{ TIBER_MCP_ACCOUNTS: 'not json' }, 'accounts_unconfigured'],
    [{ TIBER_MCP_ACCOUNTS: JSON.stringify({ 'github:1001': { sleeperUserId: '111' } }) }, 'accounts_unconfigured'],
    [{ TIBER_MCP_ACCOUNTS: JSON.stringify({ 'github-1001': { sleeperUserId: 'joe' } }) }, 'accounts_unconfigured'],
    [{ TIBER_MCP_ACCOUNTS: JSON.stringify({ 'github-1001': { sleeperUserId: '111', extra: true } }) }, 'accounts_unconfigured'],
    [{ TIBER_MCP_ACCOUNTS: JSON.stringify({ 'google-5': { sleeperUserId: '111' } }) }, 'accounts_unconfigured'], // provider not switched on
    [{ TIBER_MCP_ROS_TOOL: undefined }, 'ros_tool_undecided'], [{ TIBER_MCP_ROS_TOOL: 'yes' }, 'ros_tool_undecided'],
    [{ TIBER_MCP_ROS_TOOL: '' }, 'ros_tool_undecided'],
    [{ TIBER_MCP_EXTRA_REDIRECT_URIS: 'http://example.com/cb' }, 'extra_redirect_uris_invalid'],
    [{ OAUTH_KV: undefined }, 'token_store_unconfigured'],
  ];
  for (const [override, expected] of cases) {
    const env = makeEnv(override);
    for (const request of [new Request(`${HOST}/mcp`, { method: 'POST', body: '{}' }), new Request(`${HOST}/`),
      new Request(`${HOST}/.well-known/oauth-authorization-server`), new Request(`${HOST}/authorize?client_id=x`)]) {
      const response = await send(env, request);
      assert.equal(response.status, 503, JSON.stringify(override));
      assert.equal(await reason(response), expected, JSON.stringify(override));
      assert.equal(response.headers.get('WWW-Authenticate'), null, 'a closed Worker must not start sign-in');
    }
  }
}));

test('sign-in provider and ROS tool are settings: github, google or both; ROS only on an explicit "on"', () => {
  const google = { TIBER_GOOGLE_CLIENT_ID: 'synthetic-google-client', TIBER_GOOGLE_CLIENT_SECRET: 'synthetic-google-secret' };
  const base = makeEnv();
  const names = (extra: Record<string, unknown>) => { const r = readConfig({ ...base, ...extra } as never); return r.ok ? r.config.providers.map(p => p.name) : r.reason; };
  assert.deepEqual(names({}), ['github']);
  assert.deepEqual(names({ ...google, TIBER_MCP_SIGN_IN: 'google', TIBER_MCP_ACCOUNTS: JSON.stringify({ 'google-123': { sleeperUserId: '111' } }) }), ['google']);
  assert.deepEqual(names({ ...google, TIBER_MCP_SIGN_IN: 'github,google' }), ['github', 'google']);
  const withheld = (value: string) => { const r = readConfig({ ...base, TIBER_MCP_ROS_TOOL: value } as never); return r.ok ? r.config.withheldTools : r.reason; };
  assert.deepEqual(withheld('off'), [ROS]);
  assert.deepEqual(withheld('on'), []);
});

test('a second hostname for the same Worker is refused: tokens belong to one URL', noNetwork(async () => {
  const response = await send(makeEnv(), new Request('https://tiber-mcp.someone.workers.dev/mcp', { method: 'POST', body: '{}' }));
  assert.equal(response.status, 421); assert.equal(await reason(response), 'wrong_host');
}));

// ---------- What Claude and ChatGPT read before sign-in ----------

test('unauthenticated MCP calls get 401 with the resource_metadata pointer and never reach a tool', noNetwork(async () => {
  const env = makeEnv();
  const spoofed: Record<string, string>[] = [{}, { 'oai-authenticated-user-id': 'joe' }, { 'x-api-key': 'synthetic-key-0123456789abcdefghijklmnop' },
    { Cookie: 'session=github-1001' }, { Authorization: 'Basic Z2l0aHViLTEwMDE6eA==' }, { Authorization: 'Bearer' }, { 'x-tiber-subject': 'github-1001' }];
  for (const headers of spoofed) for (const method of ['initialize', 'tools/list', 'tools/call']) {
    const response = await mcp(env, rpc(method, method === 'tools/call' ? { name: 'tiber_get_my_leagues', arguments: {} } : {}), headers);
    assert.equal(response.status, 401, `${method} ${JSON.stringify(headers)}`);
    const challenge = response.headers.get('WWW-Authenticate') ?? '';
    assert.match(challenge, /^Bearer /);
    assert.ok(challenge.includes(`resource_metadata="${HOST}/.well-known/oauth-protected-resource/mcp"`), challenge);
    assert.ok(challenge.includes('scope="tiber:read"'), challenge);
  }
}));

test('metadata documents carry what the Claude and ChatGPT auth docs require', noNetwork(async () => {
  const env = makeEnv();
  const resource = await send(env, new Request(`${HOST}/.well-known/oauth-protected-resource/mcp`));
  assert.equal(resource.status, 200);
  const prm = await resource.json() as Record<string, unknown>;
  assert.equal(prm.resource, RESOURCE, 'Claude: resource equals the URL exactly as entered, path included');
  assert.deepEqual(prm.authorization_servers, [HOST], 'Claude uses only the first entry');
  assert.deepEqual(prm.scopes_supported, ['tiber:read']);
  const root = await send(env, new Request(`${HOST}/.well-known/oauth-protected-resource`));
  assert.equal(root.status, 200, 'ChatGPT doc shows the root well-known path');
  assert.deepEqual(await root.json(), prm, 'both paths serve the same document');

  const server = await send(env, new Request(`${HOST}/.well-known/oauth-authorization-server`));
  assert.equal(server.status, 200);
  const as = await server.json() as Record<string, any>;
  assert.equal(as.issuer, HOST);
  assert.equal(as.authorization_endpoint, `${HOST}/authorize`);
  assert.equal(as.token_endpoint, `${HOST}/oauth/token`);
  assert.equal(as.registration_endpoint, `${HOST}/oauth/register`, 'DCR for both clients');
  assert.deepEqual(as.code_challenge_methods_supported, ['S256'], 'ChatGPT refuses a server that omits S256; plain is never offered');
  assert.ok(as.token_endpoint_auth_methods_supported.includes('none'), 'public clients');
  assert.equal(as.authorization_response_iss_parameter_supported, true, 'RFC 9207: ChatGPT stable redirect URI');
  assert.deepEqual(as.response_types_supported, ['code']);
  assert.deepEqual(as.grant_types_supported, ['authorization_code', 'refresh_token'], 'no client_credentials, no implicit');
  // ChatGPT requests any advertised OIDC scope by default; Claude appends offline_access when listed.
  assert.deepEqual(as.scopes_supported, ['tiber:read']);
}));

test('registration accepts only Claude, ChatGPT and loopback redirect URIs', noNetwork(async () => {
  const allowed = [CLAUDE_REDIRECT, CHATGPT_REDIRECT, 'https://chatgpt.com/connector/oauth/abc_DEF-123',
    'http://localhost/callback', 'http://localhost:3118/callback', 'http://127.0.0.1:49152/callback'];
  const refused = ['https://evil.example/api/mcp/auth_callback', 'https://claude.ai.evil.example/api/mcp/auth_callback',
    'https://claude.ai/api/mcp/auth_callback/../x', 'https://claude.ai/other', 'http://claude.ai/api/mcp/auth_callback',
    'https://chatgpt.com/connector/oauth/', 'https://chatgpt.com/connector/oauth/a/b', 'https://chatgpt.com/connector/oauth/a?next=x',
    'https://user@chatgpt.com/connector_platform_oauth_redirect', 'http://localhost:3118/other', 'http://192.168.1.5/callback',
    'https://localhost/callback', 'javascript:alert(1)', 'not a url', ''];
  for (const uri of allowed) assert.equal(redirectUriAllowed(uri), true, uri);
  for (const uri of refused) assert.equal(redirectUriAllowed(uri), false, uri);
  assert.equal(redirectUriAllowed('https://example.com/cb', ['https://example.com/cb']), true, 'explicit extra entry');
  assert.equal(redirectUriAllowed('https://example.com/cb2', ['https://example.com/cb']), false);

  const env = makeEnv();
  const original = console.warn; console.warn = () => {};
  try {
    for (const uris of [['https://evil.example/cb'], [CLAUDE_REDIRECT, 'https://evil.example/cb'], [], undefined]) {
      const response = await send(env, new Request(`${HOST}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ redirect_uris: uris, token_endpoint_auth_method: 'none' }) }));
      assert.equal(response.status, 400, JSON.stringify(uris));
    }
  } finally { console.warn = original; }
  assert.equal([...env.OAUTH_KV.entries.keys()].filter(key => key.startsWith('client:')).length, 0, 'no client stored on refusal');
}));

// ---------- The connection itself ----------

test('slice 1 and 2: Claude and ChatGPT each connect to the same URL and read the same account', withNetwork(async network => {
  const env = makeEnv();
  for (const redirect of [CLAUDE_REDIRECT, CHATGPT_REDIRECT, 'https://chatgpt.com/connector/oauth/cb_123']) {
    const tokens = await connect(env, network, 1001, redirect);
    assert.equal(tokens.token_type.toLowerCase(), 'bearer');
    assert.equal(tokens.expires_in, 3600);
    assert.ok(tokens.refresh_token, 'refresh token issued without offline_access');
    const init = await mcp(env, rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '0' } }), bearer(tokens.access_token));
    assert.equal(init.status, 200);
    const tools = await toolNames(env, tokens.access_token);
    assert.deepEqual(tools.map(tool => tool.name), ['tiber_league_capabilities', 'tiber_list_leagues', 'tiber_list_league_rosters',
      'tiber_get_roster_context', 'tiber_get_weekly_matchups', 'tiber_get_my_leagues', 'tiber_get_lineup_context']);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, true, `${tool.name} is read-only`);
      assert.equal(tool.annotations.destructiveHint, false);
    }
    const leagues = await callTool(env, tokens.access_token, 'tiber_get_my_leagues', { season: '2026' });
    assert.equal(leagues.structuredContent.account.userId, '111');
  }
}));

test('hard limit: no write, save, ROP, Forecast or Fantasy Points tool is offered, whatever the settings', withNetwork(async network => {
  for (const ros of ['off', 'on']) {
    const env = makeEnv({ TIBER_MCP_ROS_TOOL: ros, TIBER_ROP_SOURCE: 'private-frozen-w01-w05-v2' });
    const tokens = await connect(env, network, 1001);
    const names = (await toolNames(env, tokens.access_token)).map(tool => tool.name);
    assert.equal(names.length, ros === 'on' ? 8 : 7);
    for (const name of names) assert.doesNotMatch(name, /save|append|write|submit|claim|bid|trade|rop|role|forecast|entity|draft|research|fantasy_points|fpd/i);
    const blocked = await callTool(env, tokens.access_token, 'tiber_league_capabilities');
    assert.ok(!names.includes(ROLE_TOOL) && !blocked.structuredContent.tools.includes(ROLE_TOOL));
    assert.equal(blocked.structuredContent.families, undefined, 'no ROP family is described');
    assert.ok(blocked.structuredContent.withheld.includes('ROP'));
  }
}));

test('ROS tool is a setting: withheld when off (not listed, not described, not callable), offered when on', withNetwork(async network => {
  const off = makeEnv({ TIBER_MCP_ROS_TOOL: 'off' });
  const offTokens = await connect(off, network, 1001);
  assert.ok(!(await toolNames(off, offTokens.access_token)).some(tool => tool.name === ROS));
  const capabilities = (await callTool(off, offTokens.access_token, 'tiber_league_capabilities')).structuredContent;
  assert.ok(!capabilities.tools.includes(ROS));
  assert.ok(capabilities.withheld.includes('ROS schedule strength'), 'the withheld tool is named as withheld, not silently absent');
  assert.ok(!capabilities.instructions.includes(ROS));
  network.reads.length = 0;
  const direct = await mcp(off, rpc('tools/call', { name: ROS, arguments: { subject: 'KC', window: 'next3' } }), bearer(offTokens.access_token));
  const body = await direct.text();
  assert.ok(direct.status !== 200 || /not found|unknown|isError":true|"error"/i.test(body), body.slice(0, 200));
  assert.deepEqual(network.reads, [], 'a withheld tool reads nothing');

  const on = makeEnv({ TIBER_MCP_ROS_TOOL: 'on' });
  const onTokens = await connect(on, network, 1001);
  assert.ok((await toolNames(on, onTokens.access_token)).some(tool => tool.name === ROS));
  const onCapabilities = (await callTool(on, onTokens.access_token, 'tiber_league_capabilities')).structuredContent;
  assert.ok(onCapabilities.tools.includes(ROS) && onCapabilities.instructions.includes(ROS));
  assert.ok(!onCapabilities.withheld.includes('ROS schedule strength'));
}));

test('existing hosts are unchanged: the default tool layer still offers all eight tools with the same text', async () => {
  const call = createLeagueTools(null);
  const capabilities = await call('tiber_league_capabilities', {});
  assert.equal((capabilities.tools as string[]).length, 8);
  assert.ok((capabilities.tools as string[]).includes(ROS));
  assert.ok((capabilities.instructions as string).endsWith('ROS/playoff windows need an explicit finalWeek, and lock state is unknown.'));
  assert.deepEqual(capabilities.withheld, ['ROP', 'TTS', 'Forecast', 'private account state', 'transactions', 'saved classifications', 'best-ball matchup results', 'playoff results']);
  const withheld = createLeagueTools(null, 30000, false, [ROS]);
  assert.deepEqual(await withheld(ROS, { subject: 'KC', window: 'next3' }), { status: 'unavailable', reason: 'unknown_tool' });
});

// ---------- Token validation: each refusal happens before any tool runs ----------

test('missing, malformed, foreign-issuer and wrong-audience tokens are refused', withNetwork(async network => {
  const env = makeEnv();
  const good = await connect(env, network, 1001);

  // Wrong issuer: a token from another deployment (own URL, own token store).
  const elsewhereEnv = { ...makeEnv({ TIBER_MCP_PUBLIC_URL: 'https://other-issuer.example/mcp' }) };
  // Wrong audience: this deployment's own token store, but a token issued for a different resource URL.
  const otherResource = 'https://tiber-mcp.example.other/mcp';
  const oauth = getOAuthApi(providerOptions({ resource: otherResource, issuer: 'https://tiber-mcp.example.other', extraRedirectUris: [] }) as never, env as never);
  const client = await oauth.createClient({ redirectUris: [CLAUDE_REDIRECT], tokenEndpointAuthMethod: 'none', clientName: 'other' });
  const otherAudience = await oauth.completeAuthorization({ userId: 'github-1001', metadata: {}, scope: ['tiber:read'], props: { subject: 'github-1001' },
    request: { responseType: 'code', clientId: client.clientId, redirectUri: CLAUDE_REDIRECT, scope: ['tiber:read'], state: 's',
      codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', codeChallengeMethod: 'S256', resource: otherResource } });
  const otherCode = new URL(otherAudience.redirectTo).searchParams.get('code')!;
  const minted = await getOAuthApi(providerOptions({ resource: otherResource, issuer: 'https://tiber-mcp.example.other', extraRedirectUris: [] }) as never, env as never)
    .unwrapToken(good.access_token);
  assert.equal(minted?.audience, RESOURCE, 'the good token is bound to this resource');

  network.reads.length = 0;
  const [user, grant, secret] = good.access_token.split(':');
  const refused: Record<string, string> = {
    empty: '', garbage: 'not-a-token', 'right shape, wrong secret': `${user}:${grant}:${'0'.repeat(secret.length)}`,
    'another user id on a real secret': `github-2002:${grant}:${secret}`, 'truncated': good.access_token.slice(0, -1),
    'refresh token used as access token': good.refresh_token, 'authorization code used as access token': otherCode,
  };
  for (const [label, token] of Object.entries(refused)) {
    const response = await mcp(env, rpc('tools/call', { name: 'tiber_get_my_leagues', arguments: { season: '2026' } }), bearer(token));
    assert.equal(response.status, 401, label);
    assert.match(response.headers.get('WWW-Authenticate') ?? '', /resource_metadata=/, label);
  }
  // A token that is live in this deployment is unknown to the other issuer.
  const foreign = await mcp(elsewhereEnv as TestEnv, rpc('tools/list'), bearer(good.access_token), 'https://other-issuer.example');
  assert.equal(foreign.status, 401, 'wrong issuer');
  // And one accepted here is refused for a different resource even with the same token store.
  const audienceEnv = { ...env, TIBER_MCP_PUBLIC_URL: otherResource };
  const wrongAudience = await mcp(audienceEnv as TestEnv, rpc('tools/list'), bearer(good.access_token), 'https://tiber-mcp.example.other');
  assert.equal(wrongAudience.status, 401, 'wrong audience');
  assert.deepEqual(network.reads, [], 'no refused token reached a source');
  // Control: the good token still works here.
  assert.equal((await mcp(env, rpc('tools/list'), bearer(good.access_token))).status, 200);
}));

test('an expired access token is refused, and refresh then restores access', async t => {
  const network = stubNetwork();
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-11T12:00:00Z') });
  try {
    const env = makeEnv();
    const tokens = await connect(env, network, 1001);
    t.mock.timers.tick(3599_000);
    assert.equal((await mcp(env, rpc('tools/list'), bearer(tokens.access_token))).status, 200, 'still valid just before expiry');
    t.mock.timers.tick(2_000);
    network.reads.length = 0;
    const expired = await mcp(env, rpc('tools/call', { name: 'tiber_get_my_leagues', arguments: { season: '2026' } }), bearer(tokens.access_token));
    assert.equal(expired.status, 401);
    assert.deepEqual(network.reads, []);
    const refreshed = await exchange(env, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: tokens.flow.clientId });
    assert.equal(refreshed.status, 200);
    const next = await refreshed.json() as { access_token: string; refresh_token: string };
    assert.notEqual(next.refresh_token, tokens.refresh_token, 'refresh tokens rotate for public clients');
    assert.equal((await mcp(env, rpc('tools/list'), bearer(next.access_token))).status, 200);
    // After 30 days without use the refresh token is dead too.
    t.mock.timers.tick(31 * 24 * 3600_000);
    const dead = await exchange(env, { grant_type: 'refresh_token', refresh_token: next.refresh_token, client_id: tokens.flow.clientId });
    assert.equal(dead.status, 400); assert.equal(await reason(dead), 'invalid_grant');
  } finally { network.restore(); }
});

test('a revoked grant is refused at once, for its access token and its refresh token', withNetwork(async network => {
  const env = makeEnv();
  const tokens = await connect(env, network, 1001);
  const other = await connect(env, network, 2002);
  const oauth = getOAuthApi(providerOptions({ resource: RESOURCE, issuer: HOST, extraRedirectUris: [] }) as never, env as never);
  const list = await oauth.listUserGrants('github-1001');
  assert.equal(list.items.length, 1);
  await oauth.revokeGrant(list.items[0].id, 'github-1001');
  network.reads.length = 0;
  const response = await mcp(env, rpc('tools/call', { name: 'tiber_get_my_leagues', arguments: { season: '2026' } }), bearer(tokens.access_token));
  assert.equal(response.status, 401);
  assert.deepEqual(network.reads, []);
  const refresh = await exchange(env, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: tokens.flow.clientId });
  assert.equal(refresh.status, 400); assert.equal(await reason(refresh), 'invalid_grant', 'Claude needs invalid_grant for a dead refresh token');
  assert.equal((await mcp(env, rpc('tools/list'), bearer(other.access_token))).status, 200, 'another person is unaffected');
}));

test('removing an account from settings closes its live token without waiting for expiry', withNetwork(async network => {
  const env = makeEnv();
  const tokens = await connect(env, network, 1001);
  env.TIBER_MCP_ACCOUNTS = JSON.stringify({ 'github-2002': ACCOUNTS['github-2002'] });
  network.reads.length = 0;
  for (const method of ['initialize', 'tools/list', 'tools/call']) {
    const response = await mcp(env, rpc(method, { name: 'tiber_get_my_leagues', arguments: {} }), bearer(tokens.access_token));
    assert.equal(response.status, 403, method); assert.equal(await reason(response), 'account_not_admitted');
  }
  assert.deepEqual(network.reads, []);
}));

test('refresh: dead and reused-after-rotation tokens return invalid_grant; the token endpoint is form-encoded only', withNetwork(async network => {
  const env = makeEnv();
  const tokens = await connect(env, network, 1001);
  const first = await (await exchange(env, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: tokens.flow.clientId })).json() as { refresh_token: string };
  const second = await (await exchange(env, { grant_type: 'refresh_token', refresh_token: first.refresh_token, client_id: tokens.flow.clientId })).json() as { refresh_token: string };
  assert.ok(second.refresh_token);
  // Using the newer token retired the original one.
  const stale = await exchange(env, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: tokens.flow.clientId });
  assert.equal(stale.status, 400); assert.equal(await reason(stale), 'invalid_grant');
  const unknown = await exchange(env, { grant_type: 'refresh_token', refresh_token: 'github-1001:nope:nope', client_id: tokens.flow.clientId });
  assert.equal(unknown.status, 400); assert.equal(await reason(unknown), 'invalid_grant');
  const json = await send(env, new Request(`${HOST}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: second.refresh_token, client_id: tokens.flow.clientId }) }));
  assert.ok(json.status >= 400 && json.status < 500);
  const machine = await exchange(env, { grant_type: 'client_credentials', client_id: tokens.flow.clientId });
  assert.equal(machine.status, 400); assert.equal(await reason(machine), 'unsupported_grant_type');
}));

// ---------- One person's data never reaches another ----------

test('two subjects get two profiles, and no tool argument or header can switch profiles', withNetwork(async network => {
  const env = makeEnv();
  const joe = await connect(env, network, 1001);
  const pat = await connect(env, network, 2002);

  network.reads.length = 0;
  const joeLeagues = await callTool(env, joe.access_token, 'tiber_get_my_leagues', { season: '2026' });
  assert.equal(joeLeagues.structuredContent.account.userId, '111');
  assert.ok(network.reads.length > 0 && network.reads.every(url => !url.includes('/user/222')), network.reads.join(' '));

  network.reads.length = 0;
  const patLeagues = await callTool(env, pat.access_token, 'tiber_get_my_leagues', { season: '2026' });
  assert.equal(patLeagues.structuredContent.account.userId, '222');
  assert.ok(network.reads.length > 0 && network.reads.every(url => !url.includes('/user/111')), network.reads.join(' '));

  // Pat tries to become Joe through arguments. The strict schemas refuse every extra field.
  for (const [tool, args] of [
    ['tiber_get_my_leagues', { season: '2026', userId: '111' }], ['tiber_get_my_leagues', { season: '2026', account: '111' }],
    ['tiber_get_my_leagues', { season: '2026', subject: 'github-1001' }], ['tiber_get_my_leagues', { season: '2026', sleeperUserId: '111' }],
    ['tiber_get_lineup_context', { userId: '111' }], ['tiber_get_lineup_context', { accountUserId: '111', leagueId: '9001' }],
  ] as [string, Record<string, unknown>][]) {
    network.reads.length = 0;
    const response = await mcp(env, rpc('tools/call', { name: tool, arguments: args }), bearer(pat.access_token));
    const text = await response.text();
    assert.ok(!text.includes('"userId":"111"') && !text.includes('Synthetic 111'), `${tool} ${JSON.stringify(args)}: ${text.slice(0, 200)}`);
    assert.ok(network.reads.every(url => !url.includes('/user/111')), `${tool} ${JSON.stringify(args)} read ${network.reads.join(' ')}`);
  }
  // Nor through headers, including the Sites identity header and a forged props-like header.
  network.reads.length = 0;
  const viaHeaders = await mcp(env, rpc('tools/call', { name: 'tiber_get_my_leagues', arguments: { season: '2026' } }),
    { ...bearer(pat.access_token), 'oai-authenticated-user-id': 'github-1001', 'x-tiber-subject': 'github-1001', 'x-api-key': 'github-1001' });
  assert.equal(((await viaHeaders.json()) as any).result.structuredContent.account.userId, '222');
  // Joe's default league is Joe's alone: Pat has none configured and is told to choose.
  const patLineup = await callTool(env, pat.access_token, 'tiber_get_lineup_context', {});
  assert.equal(patLineup.structuredContent.reason, 'league_and_season_required');
  assert.ok(network.reads.every(url => !url.includes('9001')));
}));

// ---------- Sign-in page: consent before any provider redirect ----------

test('consent page names the client and destination, escapes client text and cannot be framed', withNetwork(async () => {
  const env = makeEnv({ TIBER_MCP_SIGN_IN: 'github,google', TIBER_GOOGLE_CLIENT_ID: 'synthetic-google-client', TIBER_GOOGLE_CLIENT_SECRET: 'synthetic-google-secret' });
  const clientId = await register(env, CLAUDE_REDIRECT, '<script>alert(1)</script>"Claude"');
  const page = await send(env, new Request(authorizeUrl({ clientId, redirectUri: CLAUDE_REDIRECT, verifier: 'v'.repeat(43), state: 's' })));
  assert.equal(page.status, 200);
  const text = await page.text();
  assert.ok(!text.includes('<script>alert(1)'), 'client name is escaped');
  assert.ok(text.includes('claude.ai'), 'redirect host is shown');
  assert.ok(text.includes('Continue with GitHub') && text.includes('Continue with Google'), 'one button per configured provider');
  assert.match(page.headers.get('Content-Security-Policy') ?? '', /frame-ancestors 'none'/);
  assert.equal(page.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  assert.ok(page.headers.getSetCookie().some(cookie => /^__Host-/.test(cookie) && /HttpOnly/i.test(cookie) && /Secure/i.test(cookie)));
}));

test('authorization requests are refused without S256 PKCE, for unknown clients and unregistered redirects', withNetwork(async network => {
  const env = makeEnv();
  const flow = await newFlow(env);
  const bad: Record<string, string | null>[] = [{ code_challenge: null, code_challenge_method: null }, { code_challenge_method: 'plain' },
    { client_id: 'unknown-client' }, { redirect_uri: 'https://evil.example/cb' }, { redirect_uri: CHATGPT_REDIRECT },
    { response_type: 'token' }, { resource: 'https://elsewhere.example/mcp' }];
  for (const overrides of bad) {
    const response = await send(env, new Request(authorizeUrl(flow, overrides)));
    const location = response.headers.get('Location');
    if (response.status === 302) {
      // Only ever back to the registered redirect URI, and only with an error.
      assert.ok(location!.startsWith(`${CLAUDE_REDIRECT}?`) && new URL(location!).searchParams.get('error'), JSON.stringify(overrides));
      assert.equal(new URL(location!).searchParams.get('code'), null);
    } else {
      assert.equal(response.status, 400, JSON.stringify(overrides));
      assert.ok(!(await response.text()).includes('name="handle"'), 'no consent form for a refused request');
    }
  }
  assert.deepEqual(network.reads, []); assert.deepEqual(grants(env), []);
}));

test('a forged or replayed approval never reaches the sign-in provider', withNetwork(async network => {
  const env = makeEnv();
  const flow = await newFlow(env);
  const consent = await send(env, new Request(authorizeUrl(flow)));
  const handle = (await consent.text()).match(/name="handle" value="([^"]+)"/)![1];
  const cookie = consent.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const post = (headers: Record<string, string>, form: Record<string, string>) => {
    const body = new URLSearchParams(form).toString();
    return send(env, new Request(`${HOST}/authorize`, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': String(body.length), ...headers } }));
  };
  // Another site has the handle but not this browser's cookie.
  const forged = await post({}, { handle, provider: 'github' });
  assert.equal(forged.status, 400); assert.equal(forged.headers.get('Location'), null);
  const wrongHandle = await post({ Cookie: cookie }, { handle: 'x'.repeat(handle.length), provider: 'github' });
  assert.equal(wrongHandle.status, 400);
  // The real browser approves once...
  const approved = await post({ Cookie: cookie }, { handle, provider: 'github' });
  assert.equal(approved.status, 302);
  const upstream = new URL(approved.headers.get('Location')!);
  assert.equal(upstream.origin + upstream.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(upstream.searchParams.get('redirect_uri'), `${HOST}/callback/github`);
  assert.equal(upstream.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(upstream.searchParams.get('scope'), null, 'GitHub: no scope beyond public identity');
  assert.ok(!upstream.href.includes('synthetic-github-secret'));
  // ...and the same handle does not work twice.
  const replay = await post({ Cookie: cookie }, { handle, provider: 'github' });
  assert.equal(replay.status, 400);
  // A provider callback in a browser without the binding cookie is refused before any exchange.
  const state = upstream.searchParams.get('state')!;
  network.upstreamUser.stolen = { id: 1001 };
  const stolen = await send(env, new Request(`${HOST}/callback/github?code=stolen&state=${encodeURIComponent(state)}`));
  assert.equal(stolen.status, 400);
  const invented = await send(env, new Request(`${HOST}/callback/github?code=stolen&state=invented`, { headers: { Cookie: cookie } }));
  assert.equal(invented.status, 400);
  assert.deepEqual(network.reads, []); assert.deepEqual(grants(env), []);
}));

test('cancel, provider error, wrong provider path and unlisted accounts all end in access_denied with no grant', withNetwork(async network => {
  const env = makeEnv();
  const original = console.warn; const warnings: string[] = []; console.warn = (line: unknown) => { warnings.push(String(line)); };
  try {
    // Unlisted account: a real GitHub user who is not in TIBER_MCP_ACCOUNTS.
    for (const user of [{ id: 3003 }, { id: '1001' }, { id: 1001.5 }, { id: -1 }, { login: 'joe' }, {}, { id: null }, { sub: '1001' }]) {
      const done = await signIn(env, network, await newFlow(env), user);
      assert.equal(done.status, 302, JSON.stringify(user));
      const back = new URL(done.headers.get('Location')!);
      assert.equal(back.origin + back.pathname, CLAUDE_REDIRECT);
      assert.equal(back.searchParams.get('error'), 'access_denied', JSON.stringify(user));
      assert.equal(back.searchParams.get('code'), null);
      assert.equal(back.searchParams.get('iss'), HOST);
    }
    assert.ok(warnings.some(line => line.includes('account_not_admitted')));
    assert.ok(warnings.every(line => !line.includes('3003') && !line.includes('upstream-token')), 'refusal logs carry no account ID or token');
  } finally { console.warn = original; }

  // The provider reports an error, or the callback arrives on another provider's path.
  for (const tail of [(state: string) => `/callback/github?error=access_denied&state=${state}`, (state: string) => `/callback/github?state=${state}`,
    (state: string) => `/callback/google?code=valid&state=${state}`, (state: string) => `/callback/github?code=${'x'.repeat(2049)}&state=${state}`]) {
    const started = await newFlow(env);
    const page = await send(env, new Request(authorizeUrl(started)));
    const body = new URLSearchParams({ handle: (await page.text()).match(/name="handle" value="([^"]+)"/)![1], provider: 'github' }).toString();
    const approved = await send(env, new Request(`${HOST}/authorize`, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': String(body.length), Cookie: page.headers.getSetCookie().map(c => c.split(';')[0]).join('; ') } }));
    const state = encodeURIComponent(new URL(approved.headers.get('Location')!).searchParams.get('state')!);
    network.upstreamUser.valid = { id: 1001 };
    network.reads.length = 0;
    const done = await send(env, new Request(`${HOST}${tail(state)}`, { headers: { Cookie: approved.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => !c.endsWith('=')).join('; ') } }));
    assert.equal(done.status, 302, tail('…'));
    assert.equal(new URL(done.headers.get('Location')!).searchParams.get('error'), 'access_denied', tail('…'));
    assert.deepEqual(network.reads, [], 'no provider exchange for a refused callback');
  }

  // Cancel on the consent page.
  const flow = await newFlow(env);
  const consent = await send(env, new Request(authorizeUrl(flow)));
  const handle = (await consent.text()).match(/name="handle" value="([^"]+)"/)![1];
  const cookie = consent.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const post = (form: Record<string, string>) => { const body = new URLSearchParams(form).toString();
    return send(env, new Request(`${HOST}/authorize`, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': String(body.length), Cookie: cookie } })); };
  network.reads.length = 0;
  const cancelled = await post({ handle, decision: 'deny' });
  assert.equal(new URL(cancelled.headers.get('Location')!).searchParams.get('error'), 'access_denied');
  // A provider that is not switched on cannot be chosen from the form.
  const flow2 = await newFlow(env);
  const consent2 = await send(env, new Request(authorizeUrl(flow2)));
  const handle2 = (await consent2.text()).match(/name="handle" value="([^"]+)"/)![1];
  const body2 = new URLSearchParams({ handle: handle2, provider: 'google' }).toString();
  const unconfigured = await send(env, new Request(`${HOST}/authorize`, { method: 'POST', body: body2, headers: { 'Content-Type': 'application/x-www-form-urlencoded',
    'Content-Length': String(body2.length), Cookie: consent2.headers.getSetCookie().map(c => c.split(';')[0]).join('; ') } }));
  assert.equal(new URL(unconfigured.headers.get('Location')!).searchParams.get('error'), 'access_denied');
  assert.deepEqual(network.reads, [], 'cancel and unknown provider never call a provider');
  assert.deepEqual(grants(env), [], 'no refusal left a grant behind');
}));

test('sign-in with Google resolves a google subject and is isolated from the github subject with the same number', withNetwork(async network => {
  const env = makeEnv({ TIBER_MCP_SIGN_IN: 'github,google', TIBER_GOOGLE_CLIENT_ID: 'synthetic-google-client', TIBER_GOOGLE_CLIENT_SECRET: 'synthetic-google-secret',
    TIBER_MCP_ACCOUNTS: JSON.stringify({ 'github-1001': { sleeperUserId: '111' }, 'google-1001': { sleeperUserId: '222' } }) });
  const flow = await newFlow(env);
  const done = await signIn(env, network, flow, { sub: '1001', email: 'ignored@example.com' }, 'google');
  const back = new URL(done.headers.get('Location')!);
  assert.ok(back.searchParams.get('code'), back.href);
  assert.ok(network.reads.includes('https://oauth2.googleapis.com/token') && network.reads.includes('https://openidconnect.googleapis.com/v1/userinfo'));
  const token = await (await exchange(env, { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: flow.redirectUri,
    client_id: flow.clientId, code_verifier: flow.verifier, resource: RESOURCE })).json() as { access_token: string };
  assert.equal((await callTool(env, token.access_token, 'tiber_get_my_leagues', { season: '2026' })).structuredContent.account.userId, '222');
  assert.deepEqual(grants(env).map(key => key.split(':')[1]), ['google-1001']);
  // Nothing from the provider but the subject is stored: no email, token or name in the token store.
  const stored = [...env.OAUTH_KV.entries.values()].map(entry => entry.value).join('\n');
  assert.ok(!stored.includes('ignored@example.com') && !stored.includes('upstream-token-for'));
}));

test('code exchange enforces PKCE, single use and the registered redirect URI', withNetwork(async network => {
  const env = makeEnv();
  const attempt = async (mutate: (form: Record<string, string>) => void) => {
    const flow = await newFlow(env);
    const back = new URL((await signIn(env, network, flow, { id: 1001 })).headers.get('Location')!);
    const form = { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: flow.redirectUri,
      client_id: flow.clientId, code_verifier: flow.verifier, resource: RESOURCE };
    mutate(form);
    return { response: await exchange(env, form), form };
  };
  for (const mutate of [(f: Record<string, string>) => { f.code_verifier = 'w'.repeat(43); }, (f: Record<string, string>) => { delete f.code_verifier; },
    (f: Record<string, string>) => { f.redirect_uri = CHATGPT_REDIRECT; }, (f: Record<string, string>) => { f.client_id = 'someone-else'; },
    (f: Record<string, string>) => { f.resource = 'https://elsewhere.example/mcp'; }]) {
    const { response } = await attempt(mutate);
    assert.ok(response.status === 400 || response.status === 401, String(response.status));
    assert.equal(((await response.json()) as Record<string, unknown>).access_token, undefined);
  }
  const { response, form } = await attempt(() => {});
  assert.equal(response.status, 200);
  const replay = await exchange(env, form);
  assert.equal(replay.status, 400); assert.equal(await reason(replay), 'invalid_grant');
}));

// ---------- Existing bounds, plus the per-user limit ----------

test('request bounds hold after authentication: size, shape, method, origin and path', withNetwork(async network => {
  const env = makeEnv();
  const { access_token: token } = await connect(env, network, 1001);
  network.reads.length = 0;
  const big = await mcp(env, JSON.stringify(rpc('tools/list', { pad: 'x'.repeat(17_000) })), bearer(token));
  assert.equal(big.status, 413); assert.equal(await reason(big), 'invalid_or_oversized_request');
  const args = await mcp(env, rpc('tools/call', { name: 'tiber_get_lineup_context', arguments: { candidates: ['x'.repeat(2100)] } }), bearer(token));
  assert.equal(args.status, 413); assert.equal(await reason(args), 'tool_arguments_too_large');
  const batch = await mcp(env, [rpc('tools/list'), rpc('tools/list')], bearer(token));
  assert.equal(batch.status, 400); assert.equal(await reason(batch), 'single_request_required');
  assert.equal((await mcp(env, 'not json', bearer(token))).status, 413);
  const get = await send(env, new Request(`${HOST}/mcp`, { headers: bearer(token) }));
  assert.equal(get.status, 405); assert.equal(get.headers.get('Allow'), 'POST');
  const foreign = await mcp(env, rpc('tools/list'), { ...bearer(token), Origin: 'https://evil.example' });
  assert.equal(foreign.status, 403); assert.equal(await reason(foreign), 'origin_not_allowed');
  for (const origin of ['https://claude.ai', 'https://chatgpt.com', HOST]) {
    assert.equal((await mcp(env, rpc('tools/list'), { ...bearer(token), Origin: origin })).status, 200, origin);
  }
  const child = await send(env, new Request(`${HOST}/mcp/other`, { method: 'POST', body: '{}', headers: bearer(token) }));
  assert.equal(child.status, 404);
  assert.deepEqual(network.reads, []);
  const ok = await mcp(env, rpc('tools/list'), bearer(token));
  assert.equal(ok.headers.get('Cache-Control'), 'no-store');
}));

test('source switch off: authenticated calls say source_disabled and read nothing', withNetwork(async network => {
  const env = makeEnv({ TIBER_LEAGUE_SOURCE: 'disabled' });
  const { access_token: token } = await connect(env, network, 1001);
  network.reads.length = 0;
  const result = await callTool(env, token, 'tiber_get_my_leagues', { season: '2026' });
  assert.deepEqual(result.structuredContent, { status: 'unavailable', reason: 'source_disabled' });
  assert.equal(result.isError, true);
  assert.deepEqual(network.reads, []);
}));

test('per-user rate limit: one person hitting the limit does not block another', withNetwork(async network => {
  const env = makeEnv();
  const joe = await connect(env, network, 1001);
  const pat = await connect(env, network, 2002);
  const call = (token: string) => mcp(env, rpc('tools/call', { name: 'tiber_league_capabilities', arguments: {} }), bearer(token));
  for (let i = 0; i < 30; i++) assert.equal((await call(joe.access_token)).status, 200, `call ${i + 1}`);
  const limited = await call(joe.access_token);
  assert.equal(limited.status, 429); assert.equal(await reason(limited), 'user_read_rate_limit');
  assert.equal(limited.headers.get('Retry-After'), '60');
  assert.equal((await call(pat.access_token)).status, 200, 'another person still gets through');
  assert.equal((await mcp(env, rpc('tools/list'), bearer(joe.access_token))).status, 200, 'discovery is not rate limited');
}));

test('the token store holds hashes and encrypted props, never a usable token', withNetwork(async network => {
  const env = makeEnv({ OAUTH_KV: memoryKv() });
  const tokens = await connect(env, network, 1001);
  const stored = [...env.OAUTH_KV.entries].map(([key, entry]) => `${key}\n${entry.value}`).join('\n');
  for (const secret of [tokens.access_token, tokens.refresh_token, tokens.access_token.split(':')[2], tokens.refresh_token.split(':')[2],
    'synthetic-github-secret', '"subject"']) {
    assert.ok(!stored.includes(secret), 'token store must not contain a usable secret or readable props');
  }
}));
