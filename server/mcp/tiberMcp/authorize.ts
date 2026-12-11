import { AuthorizationError, CimdFetchError, authorizationErrorRedirect, type AuthRequest, type ConsentDescription,
  type OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import { redirectUriAllowed, SUBJECT, type Config, type SignInProvider } from './config';
import { identify, upstreamAuthorizeUrl } from './identityProviders';

/**
 * Everything that is not the token-protected `/mcp` route: the consent page, the hand-off to the
 * sign-in provider and its callback. The OAuth library owns discovery, registration and tokens.
 *
 * Order matters for the confused-deputy problem: any site can register a client, and a sign-in
 * provider may skip its own prompt for someone who has signed in before. So the person approves
 * this specific client on a page bound to their browser *before* any provider redirect, and the
 * provider `state` exists only after that approval.
 */
export const SCOPE = 'tiber:read';
type Upstream = { provider: SignInProvider; verifier: string };

const escape = (value: string) => value.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const LABEL: Record<SignInProvider, string> = { github: 'GitHub', google: 'Google' };
const page = (title: string, body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title><body style="max-width:650px;margin:10vh auto;padding:24px;font:18px system-ui;line-height:1.6;color:#18241e;background:#fafcf9"><p style="color:#b05425">TIBER · LEAGUE CONTEXT</p>${body}</body></html>`;
const html = (status: number, title: string, body: string, headers = new Headers()) => {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https:; frame-ancestors 'none'");
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(page(title, body), { status, headers });
};
const problem = (status: number, message: string) =>
  html(status, 'TIBER sign-in', `<h1>Sign-in could not continue</h1><p>${escape(message)}</p><p>Go back to Claude or ChatGPT and start connecting again.</p>`);
const redirect = (location: string, headers = new Headers()) => {
  headers.set('Location', location);
  headers.set('Cache-Control', 'no-store');
  return new Response(null, { status: 302, headers });
};

function consentPage(details: ConsentDescription, handle: string, config: Config): string {
  const name = escape(details.clientName);
  const origin = details.clientDomain ? `Published by <strong>${escape(details.clientDomain)}</strong>.`
    : 'This app registered itself, so its name is not verified.';
  const buttons = config.providers.map(provider =>
    `<button name="provider" value="${provider.name}" style="font:inherit;padding:8px 16px;margin-right:8px">Continue with ${LABEL[provider.name]}</button>`).join('');
  return `<h1>Let ${name} read your TIBER league context?</h1>
<p>${origin} Access will be sent to <strong>${escape(details.redirectHost)}</strong>.</p>
${details.redirectIsLoopback ? '<p><strong>This sends access to an app on your computer.</strong> Continue only if you just started signing in from it.</p>' : ''}
<p>It will be able to read the public Sleeper leagues, rosters, lineups and schedule context linked to your TIBER account. It cannot change a lineup, make a claim, bid or trade, or save anything.</p>
<p>Signing in only tells TIBER which account is yours. TIBER keeps the provider's numeric account ID and nothing else.</p>
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${escape(handle)}">
<p>${buttons}<button name="decision" value="deny" style="font:inherit;padding:8px 16px">Cancel</button></p></form>`;
}

async function showConsent(request: Request, oauth: OAuthHelpers, config: Config): Promise<Response> {
  const authRequest = await oauth.parseAuthRequest(request);
  // Checked again here, not only at registration, so a client stored under an older allowlist is still refused.
  if (!redirectUriAllowed(authRequest.redirectUri, config.extraRedirectUris)) {
    return problem(400, 'This app is not one TIBER allows to connect.');
  }
  const details = await oauth.describeConsent(authRequest);
  const consent = await oauth.beginConsent(authRequest);
  return html(200, 'Connect to TIBER', consentPage(details, consent.handle, config), consent.headers);
}

async function decide(request: Request, oauth: OAuthHelpers, config: Config): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (!(declared > 0 && declared <= 4096)) return problem(400, 'The form was not understood.');
  const form = await request.formData();
  const handle = form.get('handle');
  if (typeof handle !== 'string' || !handle) return problem(400, 'The form was not understood.');
  const provider = config.providers.find(candidate => candidate.name === form.get('provider'));
  if (form.get('decision') === 'deny' || !provider) {
    const denied = await oauth.denyConsent(request, handle);
    return redirect(denied.redirectTo, denied.headers);
  }
  const approved = await oauth.approveConsent(request, handle, { scope: [SCOPE] });
  const verifier = crypto.randomUUID() + crypto.randomUUID();
  const upstream = await oauth.beginUpstream(approved.request, {
    data: { provider: provider.name, verifier } satisfies Upstream, headers: approved.headers });
  return redirect(await upstreamAuthorizeUrl(provider, config.issuer, upstream.state, verifier), upstream.headers);
}

const deny = (original: AuthRequest, headers: Headers, description: string) =>
  redirect(authorizationErrorRedirect(original as AuthRequest & { redirectUri: string }, 'access_denied', description), headers);

async function finish(request: Request, oauth: OAuthHelpers, config: Config, name: string): Promise<Response> {
  const { request: original, data, headers } = await oauth.finishUpstream<Upstream>(request);
  const params = new URL(request.url).searchParams;
  const provider = config.providers.find(candidate => candidate.name === name);
  const code = params.get('code');
  // The provider in the path must be the one this approved transaction was started with.
  if (params.get('error') || !code || code.length > 2048 || !provider || data?.provider !== provider.name) {
    return deny(original, headers, 'Sign-in was not completed.');
  }
  let subject: string;
  try { subject = await identify(provider, config.issuer, code, data.verifier); }
  catch { return deny(original, headers, 'The sign-in provider could not confirm your account.'); }
  // Admission: only accounts Joe has listed. Nobody is created or linked on the fly in this slice.
  if (!SUBJECT.test(subject) || !config.accounts.has(subject)) {
    console.warn(JSON.stringify({ event: 'tiber_mcp_sign_in_refused', reason: 'account_not_admitted', provider: provider.name }));
    return deny(original, headers, 'This account is not allowed to use TIBER.');
  }
  const { redirectTo } = await oauth.completeAuthorization({
    request: original, userId: subject, metadata: {}, scope: [SCOPE],
    // Only the subject travels with the token. The Sleeper profile is looked up from current
    // settings on every call, so removing an account takes effect without waiting for expiry.
    props: { subject },
  });
  return redirect(redirectTo, headers);
}

export async function handleDefault(request: Request, oauth: OAuthHelpers, config: Config): Promise<Response> {
  const url = new URL(request.url);
  try {
    if (url.pathname === '/' && request.method === 'GET') {
      return html(200, 'TIBER League Context', '<h1>Your league, in the conversation.</h1><p>A read-only connector that supplies Sleeper rosters, scoring, lineups and verified byes to Claude and ChatGPT. Add this address with <code>/mcp</code> on the end as a custom connector, then sign in.</p><p>It cannot submit claims, bids or roster changes.</p>');
    }
    if (url.pathname === '/authorize' && request.method === 'GET') return await showConsent(request, oauth, config);
    if (url.pathname === '/authorize' && request.method === 'POST') return await decide(request, oauth, config);
    const callback = url.pathname.match(/^\/callback\/([a-z]{1,16})$/);
    if (callback && request.method === 'GET') return await finish(request, oauth, config, callback[1]);
    return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    // Redirect only when the library has validated the client and its exact redirect URI.
    if (error instanceof AuthorizationError && error.redirectTo) return redirect(error.redirectTo);
    if (error instanceof AuthorizationError) return problem(400, error.description);
    if (error instanceof CimdFetchError) return problem(400, 'This app could not be verified.');
    throw error;
  }
}
