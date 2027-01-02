import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  ALPHA_FILE, ALPHA_RESOURCE, REGISTRY_FILE, assessRookieAlpha,
} from '../server/modules/externalModels/rookies/rookieAlphaIntegrity';
import { RookieArtifactClient } from '../server/modules/externalModels/rookies/rookieArtifactClient';
import { RookieArtifactService } from '../server/modules/externalModels/rookies/rookieArtifactService';

const encode = (x: unknown) => Buffer.from(JSON.stringify(x) + '\n');
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');

function fixture(score: number | null) {
  const payload = {
    season: 2026,
    model: { name: 'tiber-rookie-alpha', stage: 'pre-draft', model_version: 'rookie-alpha-predraft-v0.5.0' },
    players: [{
      player_id: 'synthetic', player_name: 'Synthetic Player', position: 'WR',
      scores: { rookie_alpha_0_100: score }, rookie_alpha_rank: 1,
    }],
  };
  const raw = encode(payload);
  const entry = { path: ALPHA_FILE, bytes: raw.length, sha256: hash(raw) };
  const family = { family: 'rookie-alpha', artifacts: [entry] };
  const registry = { schema_version: 'promoted-integrity-registry-v0.2.0', families: [family] };
  const buf = encode(registry);
  const pin = { commit: 'synthetic', bytes: raw.length, sha256: hash(raw), registrySha256: hash(buf) };
  return { payload, raw, entry, family, registry, buf, pin };
}

const current = fixture(77);
const prior = fixture(74);
const pins = { current: current.pin, prior: prior.pin };
const assess = (f: typeof current) => assessRookieAlpha(f.raw, f.payload, f.buf, pins);

test('valid bytes require both independent pins and the exact registry entry', () => {
  const result = assess(current);
  assert.equal(result.status, 'match');
  assert.equal(result.shape, 'match');
  assert.equal(result.observed.checkoutCommit, null);
  assert.equal(assessRookieAlpha(current.raw, current.payload, current.buf).status, 'unreviewed_pair');
});

test('a known stale pair matches its own registry, an unknown pair is never called stale', () => {
  const result = assess(prior);
  assert.equal(result.entry, 'match');
  assert.equal(result.status, 'superseded');
  assert.equal(result.fileMatches, false);
  assert.equal(assess(fixture(75)).status, 'unreviewed_pair');
  assert.equal(assessRookieAlpha(prior.raw, prior.payload, current.buf, pins).status, 'digest_mismatch');
});

test('same-size corruption and whitespace changes are measured on the original bytes', () => {
  const changed = fixture(78);
  assert.equal(changed.raw.length, current.raw.length);
  assert.equal(assessRookieAlpha(changed.raw, changed.payload, current.buf, pins).status, 'digest_mismatch');
  const raw = Buffer.concat([current.raw, Buffer.from(' ')]);
  assert.equal(assessRookieAlpha(raw, current.payload, current.buf, pins).status, 'digest_mismatch');
});

test('a missing or changed registry leaves the independent file result visible', () => {
  const absent = assessRookieAlpha(current.raw, current.payload, 'registry_missing', pins);
  assert.equal(absent.status, 'registry_missing');
  assert.equal(absent.fileMatches, true);
  assert.equal(absent.registryMatches, null);
  const changed = Buffer.concat([current.buf, Buffer.from('\n')]);
  assert.equal(assessRookieAlpha(current.raw, current.payload, changed, pins).status, 'registry_changed');
});

test('no fallback to a different family, duplicate, malformed or escaping path', () => {
  const { family, registry, entry, raw, payload } = current;
  const check = (r: unknown) => assessRookieAlpha(raw, payload, encode(r), pins).status;
  const entries = (...artifacts: unknown[]) => check({ ...registry, families: [{ ...family, artifacts }] });
  assert.equal(check({ ...registry, schema_version: 'vNext' }), 'registry_schema_mismatch');
  assert.equal(check({ ...registry, families: [{ ...family, family: 'other' }] }), 'family_missing');
  assert.equal(check({ ...registry, families: [family, family] }), 'family_duplicate');
  assert.equal(entries(entry, entry), 'entry_duplicate');
  assert.equal(entries({ ...entry, path: 'elsewhere/' + ALPHA_FILE }), 'entry_missing');
  assert.equal(entries({ ...entry, bytes: entry.bytes + 1 }), 'digest_mismatch');
  for (const bad of [{ sha256: 'bad' }, { bytes: -1 }, { bytes: '123' }, { path: '../x' }, { path: '/x' }]) {
    assert.equal(entries(entry, { ...entry, ...bad }), 'registry_invalid');
  }
});

test('raw contract diagnostics preserve null and zero without inferring missing values', () => {
  for (const score of [null, 0]) {
    const f = fixture(score);
    assert.equal(assess(f).shape, 'match');
    assert.deepEqual(encode(f.payload), f.raw);
  }
  const { payload } = current;
  const row = payload.players[0];
  const shape = (p: unknown) => assessRookieAlpha(encode(p), p, 'registry_missing').shape;
  assert.equal(shape({ ...payload, season: 2025 }), 'season_mismatch');
  assert.equal(shape({ ...payload, model: { ...payload.model, model_version: 'next' } }), 'model_mismatch');
  assert.equal(shape({ ...payload, players: [row, row] }), 'invalid_identity');
  assert.equal(shape({ ...payload, players: [{ ...row, scores: {} }] }), 'invalid_score');
  assert.equal(shape({ ...payload, players: [{ ...row, rookie_alpha_rank: 0 }] }), 'invalid_rank');
});

async function setup(t: TestContext) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'alpha-integrity-'));
  const file = path.join(root, ALPHA_RESOURCE);
  const registry = path.join(root, 'exports', REGISTRY_FILE);
  const original = process.env;
  process.env = { ...original };
  t.after(async () => {
    process.env = original;
    await fs.rm(root, { recursive: true, force: true });
  });
  delete process.env.ROOKIE_ALPHA_INTEGRITY_MODE;
  delete process.env.ROOKIE_ALPHA_INTEGRITY_RESOURCE;
  delete process.env.ROOKIE_ALPHA_INTEGRITY_REGISTRY_PATH;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, current.raw);
  const events: Array<ReturnType<typeof assessRookieAlpha>> = [];
  const capture = (tag: string, data: ReturnType<typeof assessRookieAlpha>) => {
    if (tag === '[rookieAlphaIntegrity]') events.push(data);
  };
  t.mock.method(console, 'warn', capture);
  t.mock.method(console, 'info', capture);
  const client = (artifactPath = path.dirname(file)) => new RookieArtifactClient({ enabled: true, artifactPath });
  return { root, file, registry, client, events };
}

test('off by default, no registry I/O for off or out-of-scope seasons, same public shape', async t => {
  const { client, file, events } = await setup(t);
  const stat = t.mock.method(fs, 'stat');
  const off = client();
  const expected = { payload: current.payload, sourcePath: file };
  assert.deepEqual(await off.loadPromotedRookieArtifact(2026), expected);
  process.env.ROOKIE_ALPHA_INTEGRITY_MODE = 'warn';
  const warn = client();
  assert.deepEqual(warn.getConfig(), off.getConfig());
  assert.deepEqual(await client(file).loadPromotedRookieArtifact(2025), expected);
  assert.equal(stat.mock.callCount(), 0);
  assert.deepEqual(await warn.loadPromotedRookieArtifact(2026), expected);
  assert.deepEqual(events.map(e => e.status), ['registry_missing']);
});

test('explicit 2026 files without a season stay in scope across calendar years', async t => {
  const { file, client, events } = await setup(t);
  t.mock.method(Date.prototype, 'getUTCFullYear', () => 2027);
  process.env.ROOKIE_ALPHA_INTEGRITY_MODE = 'warn';
  await client(file).loadPromotedRookieArtifact();
  assert.deepEqual(events.map(e => e.status), ['registry_missing']);
});

test('warn mode isolates registry errors, throttles repeats and logs metadata only', async t => {
  const { client, registry, root, events } = await setup(t);
  process.env.ROOKIE_ALPHA_INTEGRITY_MODE = 'warn';
  const warn = client();
  const load = () => warn.loadPromotedRookieArtifact(2026);
  const baseline = await load();
  assert.deepEqual(await load(), baseline);
  await fs.writeFile(registry, '{');
  assert.deepEqual(await load(), baseline);
  await fs.writeFile(registry, current.buf);
  assert.deepEqual(await load(), baseline);
  await fs.writeFile(registry, prior.buf);
  assert.deepEqual(await load(), baseline);
  await fs.unlink(registry);
  await fs.mkdir(registry);
  assert.deepEqual(await load(), baseline);
  assert.deepEqual(events.map(e => e.status), [
    'registry_missing', 'registry_invalid', 'unreviewed_pair', 'digest_mismatch', 'registry_unreadable',
  ]);
  assert.ok(!JSON.stringify(events).includes(root));
  assert.ok(!JSON.stringify(events).includes('Synthetic Player'));
});

test('detached single-file override needs explicit registry and resource binding', async t => {
  const { root, registry, client, events } = await setup(t);
  const copy = path.join(root, 'detached.json');
  await fs.writeFile(copy, current.raw);
  await fs.writeFile(registry, current.buf);
  process.env.ROOKIE_ALPHA_INTEGRITY_MODE = 'warn';
  process.env.ROOKIE_ALPHA_INTEGRITY_REGISTRY_PATH = registry;
  await client(copy).loadPromotedRookieArtifact(2026);
  process.env.ROOKIE_ALPHA_INTEGRITY_RESOURCE = ALPHA_RESOURCE;
  await client(copy).loadPromotedRookieArtifact();
  process.env.ROOKIE_ALPHA_INTEGRITY_RESOURCE = 'exports/promoted/other/' + ALPHA_FILE;
  await client(copy).loadPromotedRookieArtifact(2026);
  assert.deepEqual(events.map(e => e.status), ['resource_unmapped', 'unreviewed_pair', 'resource_unmapped']);
});

test('logging failures do not mask results or parser errors', async t => {
  const { client, file } = await setup(t);
  process.env.ROOKIE_ALPHA_INTEGRITY_MODE = 'warn';
  t.mock.method(console, 'warn', () => { throw new Error('unavailable log sink'); });
  const warn = client();
  assert.deepEqual((await warn.loadPromotedRookieArtifact(2026)).payload, current.payload);
  await fs.writeFile(file, '{');
  await assert.rejects(warn.loadPromotedRookieArtifact(2026), { code: 'invalid_payload', status: 502 });
});

test('off and warn preserve board results and existing error codes', async t => {
  const { file, client } = await setup(t);
  const off = client(file);
  process.env.ROOKIE_ALPHA_INTEGRITY_MODE = 'warn';
  const warn = client(file);
  const board = (c: RookieArtifactClient) => new RookieArtifactService(c).getRookieBoard({ season: 2026 });
  assert.deepEqual(await board(off), await board(warn));
  for (const mode of ['off', 'warn']) {
    process.env.ROOKIE_ALPHA_INTEGRITY_MODE = mode;
    const disabled = new RookieArtifactClient({ enabled: false, artifactPath: file });
    await assert.rejects(board(disabled), { code: 'config_error', status: 503 });
    await fs.writeFile(file, encode({ ...current.payload, season: 2025 }));
    await assert.rejects(board(client(file)), { code: 'invalid_payload', status: 409 });
    for (const invalid of ['{', '{}']) {
      await fs.writeFile(file, invalid);
      await assert.rejects(board(client(file)), { code: 'invalid_payload', status: 502 });
    }
    await fs.unlink(file);
    await assert.rejects(board(client(file)), { code: 'not_found', status: 404 });
    await fs.mkdir(file);
    await assert.rejects(board(client(file)), { code: 'upstream_unavailable', status: 503 });
    await fs.rmdir(file);
  }
});
