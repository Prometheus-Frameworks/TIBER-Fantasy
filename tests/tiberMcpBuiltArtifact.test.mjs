// Run: node --import ./tests/support/cloudflareWorkersStub.mjs --test tests/tiberMcpBuiltArtifact.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('built TIBER MCP Worker: league-only bundle, closed by default, challenges when configured', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tiber-mcp-worker-'));
  const output = join(dir, 'worker.mjs');
  const originalFetch = globalThis.fetch;
  try {
    const receipt = JSON.parse(execFileSync(process.execPath, ['scripts/buildTiberMcpWorker.mjs', output], { encoding: 'utf8' }).trim());
    assert.equal(receipt.status, 'built');
    assert.equal(receipt.privateInput, false);
    const bytes = await readFile(output);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), receipt.sha256);
    t.diagnostic(`TIBER MCP Worker build: ${JSON.stringify(receipt)}`);

    const inputs = Object.keys(JSON.parse(await readFile(`${output}.meta.json`, 'utf8')).inputs);
    for (const banned of [/historicalEvidence/, /server\/db/, /schema\.ts/, /dotenv/, /draftReviewService/, /privateRoleEvidence/,
      /leagueReaderWorker/, /claudeAdmissionWorker/, /contextEntity/, /draftContext/, /fantasy.?points/i]) {
      assert.deepEqual(inputs.filter(path => banned.test(path)), [], `bundle must not include ${banned}`);
    }
    const text = bytes.toString('utf8');
    for (const tool of ['tiber_save_entity_model', 'tiber_append_entity_observation']) {
      assert.ok(!text.includes(tool), `${tool} must not be in this bundle`);
    }
    assert.throws(() => execFileSync(process.execPath, ['scripts/buildTiberMcpWorker.mjs', output, '--owner-private'], { stdio: 'pipe' }), 'private flags are refused');

    globalThis.fetch = async () => { throw new Error('a closed or unauthenticated Worker must not read a source'); };
    const worker = (await import(pathToFileURL(output).href)).default;
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} };
    const request = () => new Request('https://tiber-mcp.example/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });

    const closed = await worker.fetch(request(), {}, ctx);
    assert.equal(closed.status, 503);
    assert.deepEqual(await closed.json(), { error: 'mcp_admission_disabled' });

    const store = new Map();
    const env = { TIBER_MCP_ADMISSION: 'oauth-v1', TIBER_MCP_PUBLIC_URL: 'https://tiber-mcp.example/mcp', TIBER_MCP_SIGN_IN: 'github',
      TIBER_GITHUB_CLIENT_ID: 'synthetic', TIBER_GITHUB_CLIENT_SECRET: 'synthetic', TIBER_MCP_ROS_TOOL: 'off',
      TIBER_MCP_ACCOUNTS: JSON.stringify({ 'github-1001': { sleeperUserId: '111' } }), TIBER_LEAGUE_SOURCE: 'public-sleeper',
      OAUTH_KV: { get: async key => store.get(key) ?? null, put: async (key, value) => { store.set(key, value); }, delete: async key => { store.delete(key); },
        list: async () => ({ keys: [], list_complete: true }) } };
    const challenged = await worker.fetch(request(), env, ctx);
    assert.equal(challenged.status, 401);
    assert.match(challenged.headers.get('WWW-Authenticate'), /resource_metadata="https:\/\/tiber-mcp\.example\/\.well-known\/oauth-protected-resource\/mcp"/);
    const metadata = await (await worker.fetch(new Request('https://tiber-mcp.example/.well-known/oauth-protected-resource/mcp'), env, ctx)).json();
    assert.equal(metadata.resource, 'https://tiber-mcp.example/mcp');
  } finally {
    globalThis.fetch = originalFetch;
    await rm(dir, { recursive: true, force: true });
  }
});
