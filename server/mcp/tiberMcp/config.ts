import { z } from 'zod';
import { sleeperId } from '../../../shared/teamLeagues';
import { SCHEDULE_STRENGTH_TOOL } from '../../modules/leagueMcp/scheduleStrength';
import type { ToolName } from '../../modules/leagueMcp/tools';

/**
 * Runtime settings for the TIBER MCP OAuth Worker. Every decision that is Joe's is a setting here
 * and none has a permissive default: an unset or malformed value closes the Worker with a named
 * 503 reason instead of picking for him.
 */
export const ADMISSION_MODE = 'oauth-v1';
export const SIGN_IN_PROVIDERS = ['github', 'google'] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

/** `<provider>-<the provider's stable numeric user ID>`. No colon: the OAuth library forbids it. */
export const SUBJECT = /^(github|google)-[0-9]{1,32}$/;

export type RawEnv = {
  TIBER_MCP_ADMISSION?: string;
  TIBER_MCP_PUBLIC_URL?: string;
  TIBER_MCP_SIGN_IN?: string;
  TIBER_MCP_ACCOUNTS?: string;
  TIBER_MCP_ROS_TOOL?: string;
  TIBER_MCP_EXTRA_REDIRECT_URIS?: string;
  TIBER_LEAGUE_SOURCE?: string;
  TIBER_GITHUB_CLIENT_ID?: string;
  TIBER_GITHUB_CLIENT_SECRET?: string;
  TIBER_GOOGLE_CLIENT_ID?: string;
  TIBER_GOOGLE_CLIENT_SECRET?: string;
};

export type Account = { sleeperUserId: string; defaultLeagueId?: string };
const accountSchema = z.object({ sleeperUserId: sleeperId, defaultLeagueId: sleeperId.optional() }).strict();
const accountsSchema = z.record(z.string().regex(SUBJECT), accountSchema);

export type Config = {
  /** Canonical resource: the exact URL people enter in Claude and ChatGPT, path included. */
  resource: string;
  /** Issuer: the origin of `resource`. */
  issuer: string;
  providers: { name: SignInProvider; clientId: string; clientSecret: string }[];
  accounts: ReadonlyMap<string, Account>;
  withheldTools: ToolName[];
  extraRedirectUris: string[];
  sourceEnabled: boolean;
};
export type ConfigResult = { ok: true; config: Config } | { ok: false; reason: string };

const closed = (reason: string): ConfigResult => ({ ok: false, reason });

function parseResource(raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  // Exact spelling only: Claude compares the advertised resource with the URL as entered.
  if (url.protocol !== 'https:' || url.pathname !== '/mcp' || url.href !== raw) return null;
  if (url.username || url.password || url.port || url.search || url.hash) return null;
  return raw;
}

function parseExtraRedirects(raw: string | undefined): string[] | null {
  if (!raw?.trim()) return [];
  const list = raw.split(',').map(item => item.trim()).filter(Boolean);
  for (const item of list) {
    try {
      const url = new URL(item);
      if (url.protocol !== 'https:' || url.hash || url.username || url.password || url.href !== item) return null;
    } catch { return null; }
  }
  return list.length <= 8 ? list : null;
}

export function readConfig(env: RawEnv): ConfigResult {
  if (env.TIBER_MCP_ADMISSION !== ADMISSION_MODE) return closed('mcp_admission_disabled');
  const resource = parseResource(env.TIBER_MCP_PUBLIC_URL);
  if (!resource) return closed('public_url_unconfigured');

  const names = (env.TIBER_MCP_SIGN_IN ?? '').split(',').map(name => name.trim()).filter(Boolean);
  if (!names.length || new Set(names).size !== names.length
    || names.some(name => !(SIGN_IN_PROVIDERS as readonly string[]).includes(name))) {
    return closed('sign_in_provider_unconfigured');
  }
  const providers: Config['providers'] = [];
  for (const name of names as SignInProvider[]) {
    const clientId = name === 'github' ? env.TIBER_GITHUB_CLIENT_ID : env.TIBER_GOOGLE_CLIENT_ID;
    const clientSecret = name === 'github' ? env.TIBER_GITHUB_CLIENT_SECRET : env.TIBER_GOOGLE_CLIENT_SECRET;
    if (!clientId?.trim() || !clientSecret?.trim()) return closed('sign_in_provider_unconfigured');
    providers.push({ name, clientId: clientId.trim(), clientSecret: clientSecret.trim() });
  }

  let accounts: Map<string, Account>;
  try {
    const parsed = accountsSchema.parse(JSON.parse(env.TIBER_MCP_ACCOUNTS ?? ''));
    accounts = new Map(Object.entries(parsed));
  } catch { return closed('accounts_unconfigured'); }
  if (!accounts.size) return closed('accounts_unconfigured');
  // An account for a provider that is not switched on could never sign in; refuse the mismatch.
  for (const subject of accounts.keys()) {
    if (!names.includes(subject.split('-')[0])) return closed('accounts_unconfigured');
  }

  // Joe's open question 3. Only an explicit answer is accepted; unset is not read as yes or no.
  if (env.TIBER_MCP_ROS_TOOL !== 'on' && env.TIBER_MCP_ROS_TOOL !== 'off') return closed('ros_tool_undecided');
  const withheldTools: ToolName[] = env.TIBER_MCP_ROS_TOOL === 'on' ? [] : [SCHEDULE_STRENGTH_TOOL as ToolName];

  const extraRedirectUris = parseExtraRedirects(env.TIBER_MCP_EXTRA_REDIRECT_URIS);
  if (!extraRedirectUris) return closed('extra_redirect_uris_invalid');

  return { ok: true, config: { resource, issuer: new URL(resource).origin, providers, accounts, withheldTools,
    extraRedirectUris, sourceEnabled: env.TIBER_LEAGUE_SOURCE === 'public-sleeper' } };
}

/**
 * Redirect URIs a self-registering client may use. Dynamic registration is open to the internet,
 * so this is what keeps an unknown site from registering itself as a destination for codes.
 * Sources: Anthropic connector authentication doc and OpenAI Apps SDK auth doc, both re-read
 * December 11, 2026. Loopback entries are for Claude Code, which uses an ephemeral port.
 */
export function redirectUriAllowed(raw: string, extra: readonly string[] = []): boolean {
  let url: URL;
  try { url = new URL(raw); } catch { return false; }
  if (url.username || url.password || url.hash) return false;
  if (extra.includes(raw)) return true;
  if (raw === 'https://claude.ai/api/mcp/auth_callback') return true;
  if (raw === 'https://chatgpt.com/connector_platform_oauth_redirect') return true;
  if (url.origin === 'https://chatgpt.com' && !url.search && /^\/connector\/oauth\/[A-Za-z0-9_-]{1,128}$/.test(url.pathname)) return true;
  if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    && url.pathname === '/callback' && !url.search) return true;
  return false;
}
