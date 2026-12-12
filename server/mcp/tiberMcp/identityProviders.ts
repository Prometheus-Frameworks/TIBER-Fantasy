import { readBoundedText } from '../../integrations/boundedFetch';
import type { Config, SignInProvider } from './config';

/**
 * Upstream sign-in. The provider is used for one thing: learning the person's stable numeric
 * user ID. The provider token is used once for that read and then dropped; it is never stored,
 * logged or put in grant props. No email, name or profile is requested or kept.
 */
type ProviderConfig = Config['providers'][number];
type Endpoints = { authorize: string; token: string; user: string; scope: string; idField: 'id' | 'sub' };
const ENDPOINTS: Record<SignInProvider, Endpoints> = {
  // No scope: GitHub then grants read access to public profile information only.
  github: { authorize: 'https://github.com/login/oauth/authorize', token: 'https://github.com/login/oauth/access_token',
    user: 'https://api.github.com/user', scope: '', idField: 'id' },
  google: { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    user: 'https://openidconnect.googleapis.com/v1/userinfo', scope: 'openid', idField: 'sub' },
};
const TIMEOUT_MS = 8_000;
const MAX_BYTES = 65_536;

export const callbackUrl = (issuer: string, provider: SignInProvider) => `${issuer}/callback/${provider}`;

export async function s256(verifier: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function upstreamAuthorizeUrl(provider: ProviderConfig, issuer: string, state: string, verifier: string): Promise<string> {
  const endpoints = ENDPOINTS[provider.name];
  const url = new URL(endpoints.authorize);
  url.searchParams.set('client_id', provider.clientId);
  url.searchParams.set('redirect_uri', callbackUrl(issuer, provider.name));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', await s256(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  if (endpoints.scope) url.searchParams.set('scope', endpoints.scope);
  return url.href;
}

async function readJson(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  // Redirects are refused, bodies are bounded and the provider's error text is never echoed.
  const response = await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status !== 200) {
    void response.body?.cancel().catch(() => {});
    throw new Error('identity_provider_refused');
  }
  const parsed: unknown = JSON.parse(await readBoundedText(response, MAX_BYTES, TIMEOUT_MS));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('identity_provider_malformed');
  return parsed as Record<string, unknown>;
}

/** Exchange the provider's code and return `<provider>-<numeric id>`. Throws on anything unexpected. */
export async function identify(provider: ProviderConfig, issuer: string, code: string, verifier: string): Promise<string> {
  const endpoints = ENDPOINTS[provider.name];
  const token = await readJson(endpoints.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier,
      client_id: provider.clientId, client_secret: provider.clientSecret,
      redirect_uri: callbackUrl(issuer, provider.name) }).toString(),
  });
  const accessToken = token.access_token;
  if (typeof accessToken !== 'string' || !accessToken) throw new Error('identity_provider_refused');
  const user = await readJson(endpoints.user, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'User-Agent': 'tiber-mcp' },
  });
  const raw = user[endpoints.idField];
  // GitHub returns a number, Google a decimal string. Each is accepted only in its own form;
  // anything else is refused rather than coerced.
  const id = endpoints.idField === 'id'
    ? (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 ? String(raw) : null)
    : (typeof raw === 'string' && /^[1-9][0-9]{0,31}$/.test(raw) ? raw : null);
  if (!id) throw new Error('identity_provider_malformed');
  return `${provider.name}-${id}`;
}
