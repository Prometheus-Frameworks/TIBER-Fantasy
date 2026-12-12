import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { insufficientScope, type OAuthResourceAuth } from '@cloudflare/workers-oauth-provider';
import { buildLeagueReaderServer } from '../leagueReaderServer';
import { createLeagueTools, publicReaders, type Readers } from '../../modules/leagueMcp/tools';
import { createPersonalReaders } from '../../modules/leagueMcp/personalContext';
import { BodyReadDeadlineError, readBoundedText } from '../../integrations/boundedFetch';
import { SUBJECT, type Account, type Config } from './config';
import { SCOPE } from './authorize';

/**
 * The token-protected MCP route. The OAuth library has already refused a missing, unknown,
 * expired, revoked or wrong-audience token before this runs; `subject` below comes only from the
 * grant that token belongs to. Nothing here reads identity from a header or a tool argument.
 */
const MAX_REQUEST_BYTES = 16_384;
const MAX_TOOL_ARGUMENT_BYTES = 2_048;
const DEADLINE_MS = 30_000;
const WINDOW_MS = 60_000;
const ISOLATE_CALLS_PER_WINDOW = 60;
const USER_CALLS_PER_WINDOW = 30;
const MAX_TRACKED_USERS = 64;
const ALLOWED_ORIGINS = ['https://claude.ai', 'https://chatgpt.com'];

const json = (status: number, reason: string, extra: Record<string, string> = {}) =>
  Response.json({ error: reason }, { status, headers: { 'Cache-Control': 'no-store', ...extra } });

type Slot = { call: ReturnType<typeof createLeagueTools>; key: string; windowStart: number; count: number };
// Per-isolate controls, as in the Sites reader: not a global distributed quota.
const users = new Map<string, Slot>();
let isolateWindowStart = 0, isolateCount = 0;
export function resetApiStateForTests() { users.clear(); isolateWindowStart = 0; isolateCount = 0; }

/** Readers for exactly one person's linked profile. Exported so tests can pin the isolation rule. */
export function readersFor(account: Account, config: Pick<Config, 'sourceEnabled'>): Readers | null {
  if (!config.sourceEnabled) return null;
  return { ...publicReaders, ...createPersonalReaders({ userId: account.sleeperUserId,
    ...(account.defaultLeagueId ? { defaultLeagueId: account.defaultLeagueId } : {}) }) };
}

export type ApiContext = { props?: unknown; auth?: OAuthResourceAuth };

export async function handleApi(request: Request, config: Config, ctx: ApiContext,
  buildReaders: typeof readersFor = readersFor): Promise<Response> {
  const url = new URL(request.url);
  // The library also covers path descendants of the resource; only the exact endpoint exists here.
  if (url.pathname !== '/mcp') return json(404, 'not_found');
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } });
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin && !ALLOWED_ORIGINS.includes(origin)) return json(403, 'origin_not_allowed');

  const subject = (ctx.props as { subject?: unknown } | undefined)?.subject;
  if (typeof subject !== 'string' || !SUBJECT.test(subject) || ctx.auth?.userId !== subject) return json(403, 'account_not_admitted');
  // Looked up on every call from current settings: removing an account closes it at once.
  const account = config.accounts.get(subject);
  if (!account) return json(403, 'account_not_admitted');
  if (!ctx.auth.scope.includes(SCOPE)) return insufficientScope(ctx.auth, [SCOPE]);

  let body: unknown;
  try { body = JSON.parse(await readBoundedText(request, MAX_REQUEST_BYTES)); }
  catch (error) { return error instanceof BodyReadDeadlineError ? json(408, 'request_body_deadline') : json(413, 'invalid_or_oversized_request'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, 'single_request_required');
  const message = body as { method?: unknown; params?: unknown };

  const key = JSON.stringify([account, config.sourceEnabled, config.withheldTools]);
  let slot = users.get(subject);
  if (!slot || slot.key !== key) {
    let readers: Readers | null;
    try { readers = buildReaders(account, config); } catch { return json(503, 'profile_configuration_unavailable'); }
    if (users.size >= MAX_TRACKED_USERS) users.clear();
    slot = { call: createLeagueTools(readers, DEADLINE_MS, true, config.withheldTools), key,
      windowStart: slot?.windowStart ?? 0, count: slot?.count ?? 0 };
    users.set(subject, slot);
  }

  if (message.method === 'tools/call') {
    // The SDK validates tool schemas before the tool's own 2 KiB guard, so enforce it first.
    const args = message.params && typeof message.params === 'object' ? (message.params as { arguments?: unknown }).arguments : undefined;
    try { if (new TextEncoder().encode(JSON.stringify(args) ?? '').byteLength > MAX_TOOL_ARGUMENT_BYTES) return json(413, 'tool_arguments_too_large'); }
    catch { return json(413, 'tool_arguments_too_large'); }
    const now = Date.now();
    if (now - isolateWindowStart >= WINDOW_MS) { isolateWindowStart = now; isolateCount = 0; }
    if (now - slot.windowStart >= WINDOW_MS) { slot.windowStart = now; slot.count = 0; }
    if (++slot.count > USER_CALLS_PER_WINDOW) return json(429, 'user_read_rate_limit', { 'Retry-After': '60' });
    if (++isolateCount > ISOLATE_CALLS_PER_WINDOW) return json(429, 'read_rate_limit', { 'Retry-After': '60' });
  }

  // Readers are rebuilt only inside createLeagueTools above; the server is per request and stateless.
  // The frozen ROP tool is never offered on this host: no role reader is passed.
  let readers: Readers | null;
  try { readers = buildReaders(account, config); } catch { return json(503, 'profile_configuration_unavailable'); }
  const server = buildLeagueReaderServer(readers, slot.call, undefined, config.withheldTools);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request, { parsedBody: body });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch { return json(503, 'reader_unavailable'); }
  finally { await server.close(); }
}
