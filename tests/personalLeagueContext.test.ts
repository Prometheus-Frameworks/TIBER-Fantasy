import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonalReaders } from '../server/modules/leagueMcp/personalContext';
import { createLeagueTools, publicReaders } from '../server/modules/leagueMcp/tools';
import { compileSchedule } from '../server/modules/leagueMcp/schedule';
import { readBoundedText } from '../server/integrations/boundedFetch';
import worker from '../server/mcp/leagueReaderWorker';
import { sleeperClient } from '../server/integrations/sleeperClient';
import { getSchedule } from '../server/modules/leagueMcp/schedule';

test('Worker-compatible fetch refuses redirects without following or parsing them', async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    assert.equal(init?.redirect, 'manual');
    calls.push(String(input));
    return new Response('redirect body must not be parsed', { status: 302, headers: { Location: 'https://untrusted.example/redirect' } });
  };
  try {
    await assert.rejects(sleeperClient.getManagerNflState());
    await assert.rejects(getSchedule('2026'));
    assert.equal(calls.length, 2);
    assert.equal(calls.some(url => url.includes('untrusted.example')), false);
  } finally { globalThis.fetch = original; }
});

function fixture() {
  const league = { league_id: '10', name: 'Synthetic PPR', sport: 'nfl', season: '2026', total_rosters: 2,
    roster_positions: ['TE', 'BN'], scoring_settings: { rec: 1, bonus_rec_te: 0 }, settings: { waiver_type: 2, waiver_budget: 100 } };
  const rosters = [
    { roster_id: 1, owner_id: '123', players: ['100', '101'], starters: ['100'], reserve: null, taxi: null, settings: { waiver_budget_used: 21 } },
    { roster_id: 2, owner_id: '456', players: ['103'], starters: ['103'] },
  ];
  const players = Object.fromEntries([
    ['100', 'Synthetic Starter', 'PIT'], ['101', 'Synthetic Bench', 'DET'],
    ['102', 'Synthetic Candidate', 'ATL'], ['103', 'Synthetic Rostered', 'BUF'],
  ].map(([player_id, full_name, team]) => [player_id, { player_id, full_name, team, position: 'TE', active: true, status: 'Active' }]));
  const calls = { league: 0, rosters: 0, directory: 0 };
  const sources = {
    getLeague: async () => { calls.league++; return league; },
    getLeagueRosters: async () => { calls.rosters++; return rosters; },
    getDirectory: async () => { calls.directory++; return { fetchedAt: Date.now(), players }; },
    getUser: async () => ({ user_id: '123', display_name: 'Synthetic', username: 'synthetic' }),
    getUserLeagues: async () => [league],
    getManagerNflState: async () => ({ season: '2026', season_type: 'regular', leg: 6 }),
    getSchedule: async (season: string) => ({ season, receivedAt: new Date().toISOString(), sourceUrl: 'https://example.com/synthetic.csv',
      contentHash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', hashConvention: 'sha256_hex_utf8_decoded_text_v1', byeWeeks: { PIT: 9, DET: 6, ATL: 7 }, teamWeeks: {} }),
  };
  return { sources, calls, rosters, players };
}
test('one personal call verifies membership and returns lineup, PPR, byes and candidate availability', async () => {
  const f = fixture();
  const personal = createPersonalReaders({ userId: '123', defaultLeagueId: '10' }, f.sources);
  const call = createLeagueTools({ ...publicReaders, ...personal });
  const result: any = await call('tiber_get_lineup_context', { candidates: ['Synthetic Candidate', '103', 'Synthetic Starter'] });
  assert.equal(result.schemaVersion, 'tiber_personal_lineup_context_v1');
  assert.equal(result.week, 6); assert.equal(result.league.scoring.rec, 1); assert.equal(result.league.scoring.bonus_rec_te, 0);
  assert.equal(result.lineup[0].slot, 'TE'); assert.equal(result.lineup[0].player.name, 'Synthetic Starter');
  assert.equal(result.roster.directory.find((p: any) => p.playerId === '101').onBye, true);
  assert.deepEqual(result.candidates.map((c: any) => c.availability), ['unrostered', 'rostered_elsewhere', 'on_selected_roster']);
  assert.equal(result.candidates[0].claimEligibility, 'unknown');
  assert.equal(result.waiverSettings.derived.faab_remaining, 79);
  assert.deepEqual(f.calls, { league: 1, rosters: 1, directory: 1 });
  assert.equal(JSON.stringify(result).includes('owner_id'), false);
  assert.deepEqual(result.roster.players, ['100', '101']);
  assert.equal((await personal.myLeagues({})).season, '2026');
});
test('strict personal selectors cannot override the configured account or source', async () => {
  const f = fixture(), personal = createPersonalReaders({ userId: '123', defaultLeagueId: '10' }, f.sources);
  const call = createLeagueTools({ ...publicReaders, ...personal });
  for (const args of [{ userId: '456' }, { url: 'https://example.com' }, { week: 6 }, { candidates: Array(6).fill('102') }]) {
    assert.equal((await call('tiber_get_lineup_context', args)).reason, 'invalid_input');
  }
  assert.deepEqual(f.calls, { league: 0, rosters: 0, directory: 0 });
  assert.equal((await personal.lineup({ rosterId: 2 })).reason, 'roster_selection_required');
  assert.equal(f.calls.directory, 0);
  f.rosters[1].owner_id = '123';
  assert.equal((await personal.lineup({})).reason, 'roster_selection_required');
});
test('missing or conflicting sources preserve roster facts without inventing byes or waiver status', async () => {
  const f = fixture();
  f.sources.getSchedule = async () => { throw Error('outage'); };
  let personal = createPersonalReaders({ userId: '123', defaultLeagueId: '10' }, f.sources);
  let result: any = await personal.lineup({ candidates: ['Unknown Player'] });
  assert.equal(result.roster.directory[0].onBye, null);
  assert.equal(result.observations.schedule.status, 'unavailable');
  assert.equal(result.candidates[0].reason, 'player_not_found');
  f.sources.getDirectory = async () => { throw Error('directory outage'); };
  personal = createPersonalReaders({ userId: '123', defaultLeagueId: '10' }, f.sources);
  result = await personal.lineup({ candidates: ['102'] });
  assert.equal(result.roster.players[0], '100'); assert.equal(result.roster.directory[0].name, null);
  assert.equal(result.candidates[0].status, 'unavailable'); assert.equal(result.waiverSettings, null);
});
test('historical season does not inherit the current NFL week, and ambiguous names require an ID', async () => {
  const f = fixture();
  f.sources.getLeague = async () => ({ ...await fixture().sources.getLeague(), season: '2025' });
  f.players['103'].full_name = 'Synthetic Candidate';
  const result: any = await createPersonalReaders({ userId: '123', defaultLeagueId: '10' }, f.sources).lineup({ season: '2025', candidates: ['Synthetic Candidate'] });
  assert.equal(result.week, null); assert.equal(result.roster.directory[0].onBye, null);
  assert.equal(result.candidates[0].reason, 'ambiguous_player');
});
function completeCsv() {
  const teams = 'ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LAC LAR LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS'.split(' ');
  const rows = ['game_id,season,game_type,week,gameday,home_team,away_team'];
  for (let week = 1; week <= 17; week++) for (let i = 0; i < 32; i += 2) rows.push(`SYNTHETIC_${week}_${i},2026,REG,${week},2026-10-01,${teams[i]},${teams[i + 1]}`);
  return rows;
}
test('bye derivation requires full 272-game, 32-team coverage and rejects missing/duplicate/team-week conflicts', () => {
  const rows = completeCsv();
  assert.equal(compileSchedule(rows.join('\n'), '2026', new Date().toISOString(), '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef').byeWeeks.DET, 18);
  for (const csv of [rows.slice(0, -1).join('\n'), [...rows.slice(0, -1), rows[1]].join('\n'), rows.join('\n').replace('SYNTHETIC_2_0,2026,REG,2', 'SYNTHETIC_2_0,2026,REG,1')]) {
    assert.throws(() => compileSchedule(csv, '2026', new Date().toISOString(), '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'));
  }
});
test('decoded body limits stop chunked upstream and inbound bodies before parsing', async () => {
  let canceled = false;
  const body = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(8)); c.enqueue(new Uint8Array(8)); }, cancel() { canceled = true; } });
  await assert.rejects(readBoundedText(new Response(body), 10)); assert.equal(canceled, true);
  await assert.rejects(readBoundedText(new Response('x', { headers: { 'Content-Length': '100' } }), 10));
});
test('hosted discovery contains no profile, data calls require identity, and disabled source never reads', async () => {
  const env = { TIBER_PROFILE_USER_ID: '123', TIBER_DEFAULT_LEAGUE_ID: '10' };
  const request = (body: unknown, headers = {}) => new Request('https://private.example/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) });
  const discovery = await worker.fetch(request({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), env);
  assert.equal(discovery.status, 200); const text = await discovery.text();
  assert.match(text, /tiber_get_lineup_context/); assert.equal(text.includes('"defaultLeagueId"'), false);
  const call = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'tiber_get_lineup_context', arguments: {} } };
  assert.equal((await worker.fetch(request(call), env)).status, 403);
  const disabled = await worker.fetch(request(call, { 'oai-authenticated-user-id': 'synthetic' }), env);
  assert.match(await disabled.text(), /source_disabled/);
  assert.equal((await worker.fetch(request(call, { Origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await worker.fetch(request([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }]), env)).status, 400);
  assert.equal((await worker.fetch(new Request('https://private.example/mcp', { method: 'POST', body: 'x'.repeat(17_000) }), env)).status, 413);
});

const pickTool = 'tiber_get_future_picks';
const pickArgs = { leagueId: '10', season: '2026' };
function pickFixture() {
  const f = fixture();
  const league = { league_id: '10', name: 'Synthetic', sport: 'nfl', season: '2026', total_rosters: 2,
    status: 'post_season', settings: { type: 2, draft_rounds: 3 }, previous_league_id: '9' };
  const picks = [
    { season: '2027', round: 1, roster_id: 1, owner_id: 2, previous_owner_id: 1 },
    { season: '2027', round: 1, roster_id: 2, owner_id: 1, previous_owner_id: 2 },
    { season: '2027', round: 2, roster_id: 1, owner_id: 1, previous_owner_id: 2 },
    { season: '2028', round: 1, roster_id: 2, owner_id: 2, previous_owner_id: 1 },
    { season: '2026', round: 2, roster_id: 2, owner_id: 1, previous_owner_id: 2 },
  ];
  const calls = { picks: 0 };
  const sources = {
    ...f.sources,
    getLeague: async () => { f.calls.league++; return league; },
    getTradedPicks: async (id: string) => { calls.picks++; assert.equal(id, '10'); return picks; },
  };
  const readers = { ...publicReaders, ...createPersonalReaders({ userId: '123' }, sources, { futurePicks: true }) };
  const dispatch = createLeagueTools(readers);
  return { ...f, sources, readers, league, picks, callsToLedger: calls,
    read: (args: object = pickArgs) => dispatch(pickTool, args) };
}

test('future picks reconcile swaps, returns and previous ownership without double-counting', async () => {
  const f = pickFixture();
  const r: any = await f.read();
  assert.equal(r.schemaVersion, 'tiber_future_picks_v1');
  assert.equal(r.inventoryComplete, false);
  assert.equal(r.sameSeasonTransfers, null);
  assert.deepEqual(r.seasons.map((s: any) => s.year), ['2027', '2028', '2029']);
  assert.deepEqual(r.seasons[0].observedHeld, [
    { round: 1, originalRosterId: 2, currentRosterId: 1, kind: 'acquired' },
    { round: 2, originalRosterId: 1, currentRosterId: 1, kind: 'own' },
  ]);
  assert.deepEqual(r.seasons[0].observedOwnTradedAway, [{ round: 1, originalRosterId: 1, currentRosterId: 2 }]);
  assert.deepEqual(r.seasons[0].inferredOwnRounds, [3]);
  assert.deepEqual(r.seasons[1].observedHeld, []);
  assert.deepEqual(r.seasons[1].inferredOwnRounds, [1, 2, 3]);
  assert.ok(Number.isFinite(Date.parse(r.observations.tradedPicksReceivedAt)));
  assert.deepEqual(f.calls, { league: 1, rosters: 1, directory: 0 });
  assert.equal(f.callsToLedger.picks, 1);
  assert.equal(JSON.stringify(r).includes('owner_id'), false);
});

test('future picks require verified selection before the ledger and never take a profile override', async () => {
  const f = pickFixture();
  for (const input of [{}, { ...pickArgs, userId: '456' }, { ...pickArgs, leagueId: '../10' },
    { ...pickArgs, url: 'https://example.invalid' }, { ...pickArgs, rosterId: 0 }]) {
    assert.equal((await f.read(input)).reason, 'invalid_input');
  }
  assert.equal(f.calls.league, 0);
  assert.equal((await f.read({ ...pickArgs, rosterId: 2 })).reason, 'roster_selection_required');
  assert.equal((await f.read({ ...pickArgs, season: '2025' })).status, 'unavailable');
  f.league.settings.type = 0;
  assert.equal((await f.read()).reason, 'dynasty_league_required');
  f.league.settings.type = 2;
  Object.assign(f.rosters[1], { co_owners: ['123'] });
  assert.deepEqual((await f.read()).rosterIds, [1, 2]);
  assert.equal(f.callsToLedger.picks, 0);
  const second: any = await f.read({ ...pickArgs, rosterId: 2 });
  assert.equal(second.membership, 'co_owner');
  assert.equal(second.seasons[0].observedHeld[0].originalRosterId, 1);
  f.rosters.pop();
  assert.equal((await f.read()).status, 'unavailable');
  assert.equal(f.callsToLedger.picks, 1);
});

test('future picks preserve unknown rounds, distinguish a real empty snapshot and handle renewal', async () => {
  const f = pickFixture();
  f.league.status = 'pre_draft';
  const r: any = await f.read();
  assert.deepEqual(r.seasons.map((s: any) => s.year), ['2027', '2028']);
  assert.equal(r.sameSeasonTransfers.reportedToRoster[0].round, 2);
  assert.equal(r.sameSeasonTransfers.unspent, null);
  assert.equal(r.sameSeasonTransfers.reason, 'draft_history_not_verified');
  assert.equal(r.sameSeasonTransfers.inferredOwnRounds, undefined);
  f.league.previous_league_id = '0';
  const startup: any = await f.read();
  assert.equal(startup.sameSeasonTransfers, null);
  assert.equal(startup.seasons[0].inferredOwnRounds, null);
  f.league.status = 'in_season';
  f.league.settings.draft_rounds = 1;
  const conflict: any = await f.read();
  assert.equal(conflict.seasons[0].inferredOwnRounds, null);
  assert.equal(conflict.seasons[0].observedHeld.length, 2);
  f.picks.length = 0;
  const empty: any = await f.read();
  assert.deepEqual(empty.seasons[0].inferredOwnRounds, [1]);
  for (const rounds of [0, 25, undefined, '4']) {
    Object.assign(f.league.settings, { draft_rounds: rounds });
    assert.equal(((await f.read()).seasons as any[])[0].inferredOwnRounds, null);
  }
});

test('future picks refuse conflicts, partial sources, bad scope and transport failures', async () => {
  for (const update of [{ owner_id: 3 }, { roster_id: 3 }, { league_id: '11' }, { season: '2030' },
    { season: 2027 }, { round: 0 }, { owner_id: '1' }]) {
    const f = pickFixture();
    Object.assign(f.picks[0], update);
    assert.equal((await f.read()).reason, 'invalid_pick_snapshot');
  }
  const f = pickFixture();
  f.picks.push({ ...f.picks[0], owner_id: 1 });
  assert.equal((await f.read()).reason, 'ambiguous_pick_snapshot');
  f.sources.getTradedPicks = async () => { throw Error('private upstream message'); };
  assert.deepEqual(await f.read(), { status: 'unavailable', reason: 'source_unavailable' });
  Object.assign(f.sources, { getTradedPicks: async () => null });
  assert.equal((await f.read()).reason, 'invalid_pick_snapshot');
});

test('future picks stay out of default and explicitly withheld tool sets', async () => {
  const f = pickFixture();
  for (const call of [createLeagueTools(), createLeagueTools(publicReaders),
    createLeagueTools(f.readers, 30000, true, [pickTool])]) {
    assert.equal(JSON.stringify(await call('tiber_league_capabilities', {})).includes(pickTool), false);
    assert.equal((await call(pickTool, pickArgs)).reason, 'unknown_tool');
  }
  assert.equal(f.calls.league, 0);
});
