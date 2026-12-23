import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { routeEvidenceInput, summarizeRouteEvidence } from '../server/mcp/routeEvidence';

const tool = 'tiber_get_route_evidence';
// TIBER-Research #45, comments 7551232880 and 7993846288. Public reports, test inputs only.
// The study calculated the W13 percentages. Only enter the cited counts here.
const weekly = {
  publisher: 'RotoWire', observedOn: '2026-12-09',
  sourceUrl: 'https://www.rotowire.com/football/article/nfl-box-score-breakdown-week-13-recap-usage-stats-150430',
  routes: 11, targets: 3, routeParticipationPct: null,
};
const hunter = {
  player: 'Travis Hunter', season: 2026, week: 13,
  reports: [weekly, {
    ...weekly,
    sourceUrl: 'https://www.rotowire.com/football/headlines/travis-hunter-news-no-grabs-on-three-targets-in-loss-651961',
    routes: 12,
  }],
};
const houston = {
  publisher: 'FantasyPros (NFL Pro)', observedOn: '2026-12-23',
  sourceUrl: 'https://www.fantasypros.com/2026/12/beyond-the-waiver-wire-fantasy-football-moves-to-make-week-16-2/',
  routes: null, targets: 0, routeParticipationPct: 4.2,
};
const thomas = { player: 'Brian Thomas Jr.', season: 2026, week: 15,
  reports: [{ ...houston, targets: 2, routeParticipationPct: 45.8 }] };

test('Hunter W13 keeps both estimates and the same publisher without selecting a winner', () => {
  const result = summarizeRouteEvidence(routeEvidenceInput.parse(hunter));
  assert.deepEqual(result.reports, [
    { ...hunter.reports[0], untargetedRoutes: 8 },
    { ...hunter.reports[1], untargetedRoutes: 9 },
  ]);
  assert.deepEqual(result.disagreements, ['routes', 'untargetedRoutes']);
  assert.equal(result.readOrder, null);
});

test('Hunter W15 retains zero targets, unknown route count and unknown progression', () => {
  const result = summarizeRouteEvidence(routeEvidenceInput.parse({ ...hunter, week: 15, reports: [houston] }));
  assert.deepEqual(result.reports, [{ ...houston, untargetedRoutes: null }]);
  assert.equal(result.readOrder, null);
});

test('synthetic partial reports cannot be joined and actual zero counts survive', () => {
  const sample = { publisher: 'Example', observedOn: '2026-01-01', routeParticipationPct: null };
  const result = summarizeRouteEvidence(routeEvidenceInput.parse({
    player: 'Example', season: 2025, week: 1, reports: [
      { ...sample, sourceUrl: 'https://example.org/a', routes: 7, targets: null },
      { ...sample, sourceUrl: 'https://example.org/b', routes: null, targets: 2 },
      { ...sample, sourceUrl: 'https://example.org/c', routes: 0, targets: 0 },
    ],
  }));
  assert.deepEqual(result.reports.map(r => r.untargetedRoutes), [null, null, 0]);
  assert.deepEqual(result.disagreements, ['routes', 'targets']);
});

test('rejects incoherent, missing, out-of-bounds or unexpected input', () => {
  for (const change of [
    { routes: 2 }, { routes: -1 }, { targets: 0.5 }, { routes: '11' },
    { routes: null, targets: null, routeParticipationPct: null }, { routeParticipationPct: 101 },
    { sourceUrl: 'file:///tmp/input' }, { observedOn: '2026-02-30' }, { readOrder: 2 },
  ]) {
    assert.equal(routeEvidenceInput.safeParse({ ...hunter, reports: [{ ...weekly, ...change }] }).success, false);
  }
  for (const change of [{ week: 19 }, { reports: [] }, { reports: Array(9).fill(weekly) }, { player: ' ' }]) {
    assert.equal(routeEvidenceInput.safeParse({ ...hunter, ...change }).success, false);
  }
});

async function freshClient(run: (client: Client) => Promise<void>) {
  const client = new Client({ name: 'route-evidence-test', version: '1' });
  const transport = new StdioClientTransport({
    command: process.execPath, args: ['--import', 'tsx', 'server/mcp/routeEvidenceStdioServer.ts'],
    stderr: 'inherit',
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(item => item.name), [tool]);
    assert.equal(tools[0].annotations?.readOnlyHint, true);
    assert.equal(tools[0].annotations?.openWorldHint, false);
    assert.equal(tools[0].inputSchema.additionalProperties, false);
    // A client validating JSON Schema must also be able to compile the exported URL pattern.
    const validate = new AjvJsonSchemaValidator().getValidator(tools[0].inputSchema);
    assert.equal(validate(hunter).valid, true);
    assert.equal(validate({ ...hunter, reports: [{ ...weekly, sourceUrl: 'http://example.org' }] }).valid, false);
    await run(client);
  } finally {
    await client.close();
  }
}

test('two independent stdio sessions discover and use the pilot without sharing state', async () => {
  await freshClient(async client => {
    const result = await client.callTool({ name: tool, arguments: hunter });
    assert.equal(result.isError, false);
    assert.deepEqual(result.structuredContent, summarizeRouteEvidence(hunter));
    assert.deepEqual(result.content, [{ type: 'text', text: JSON.stringify(result.structuredContent) }]);
    for (const args of [{ ...hunter, save: true }, { ...hunter, reports: [{ ...weekly, targets: 20 }] }]) {
      assert.equal((await client.callTool({ name: tool, arguments: args })).isError, true);
    }
  });
  await freshClient(async client => {
    const result = await client.callTool({ name: tool, arguments: thomas });
    assert.equal(result.isError, false);
    assert.deepEqual(result.structuredContent, summarizeRouteEvidence(thomas));
    assert.deepEqual(result.structuredContent?.reports, [{ ...thomas.reports[0], untargetedRoutes: null }]);
  });
});
