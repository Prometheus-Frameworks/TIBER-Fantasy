// League-only build of the TIBER MCP OAuth Worker. Private ROP input is never accepted here.
// `cloudflare:workers` is provided by the Workers runtime and stays external.
import { build } from 'esbuild';
import { resolve, dirname } from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
if (args.length !== 1 || !args[0].startsWith('/')) throw new Error('Usage: buildTiberMcpWorker.mjs /absolute/output.mjs (no other flags; private input refused)');
const target = resolve(args[0]);
await mkdir(dirname(target), { recursive: true });
const result = await build({ entryPoints: ['server/mcp/tiberMcpWorker.ts'], outfile: target,
  bundle: true, platform: 'browser', format: 'esm', target: 'es2022', minify: true, metafile: true,
  alias: { '@shared': resolve('shared') }, external: ['cloudflare:workers'], legalComments: 'eof', logLevel: 'silent' });
const inputs = Object.keys(result.metafile.inputs);
const unexpected = inputs.filter(p => /historicalEvidence|server\/db|schema\.ts|dotenv|draftReviewService/.test(p));
if (unexpected.length) throw new Error(`Worker isolation failed: ${unexpected.join(', ')}`);
// The Sites and #428 entry points, the entity save tools and Research are not part of this host.
const foreign = inputs.filter(p => /leagueReaderWorker|claudeAdmissionWorker|contextEntity|draftContext|elicitedConfirmation/.test(p));
if (foreign.length) throw new Error(`Worker scope failed: ${foreign.join(', ')}`);
const bytes = await readFile(target);
// This host has no ROP tool, so the private-evidence module must not be bundled at all.
if (inputs.some(p => /roleEvidence\/privateRoleEvidence/.test(p))) throw new Error('Worker scope failed: private role evidence present');
await writeFile(`${target}.meta.json`, JSON.stringify(result.metafile));
console.log(JSON.stringify({ status: 'built', entry: 'tiberMcpWorker', modules: inputs.length,
  privateInput: false, bytes: bytes.length, gzipBytes: gzipSync(bytes).length,
  sha256: createHash('sha256').update(bytes).digest('hex') }));
