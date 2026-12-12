# TIBER MCP v1 runbook: one OAuth server for Claude and ChatGPT

Status: **built and tested on a branch, not deployed.** Nothing in this file authorizes a
deployment, a secret or an activation. Each of those waits for Joe's live go-ahead, and every
step below is run by Joe on his own computer, not by an agent.

Spec: `docs/mcp/tiber-mcp-oauth-v1-spec.md` in [draft PR #451](https://github.com/Prometheus-Frameworks/TIBER-Fantasy/pull/451) (not on `main` yet).
Code: `server/mcp/tiberMcpWorker.ts`, `server/mcp/tiberMcp/`, `scripts/buildTiberMcpWorker.mjs`.

The Wrangler commands were **not executed** while this was written (no Cloudflare access was used).
They follow the #428 runbook and Cloudflare's documented syntax. Step 4 ends with a dry run so a
wrong flag shows up before anything is published.

## What it is

One Cloudflare Worker that is both the OAuth server Claude and ChatGPT sign in to and the MCP
endpoint at `<address>/mcp`. Sign-in is handed to GitHub or Google only to learn who the person
is. Tokens are opaque, stored as hashes in a KV namespace, valid for this one URL, and expire
after one hour (refresh tokens after 30 days, rotating on use).

Tools are the existing read-only league reader: capabilities, league list, league rosters, roster
context, weekly matchups, my leagues, lineup context, and the schedule-only ROS tool if you turn
it on. Sources are the Sleeper public API and the nflverse schedule file. No Fantasy Points data,
no writes, no saved text, no ROP, no model outputs.

## Decisions that are settings

None of these has a default. The Worker stays closed with the named `503` reason until each is set.

| Your question (spec) | Setting | Values | Closed reason when unset |
| --- | --- | --- | --- |
| 1. Sign-in provider | `TIBER_MCP_SIGN_IN` | `github`, `google` or `github,google` | `sign_in_provider_unconfigured` |
| 2. Who can sign in | `TIBER_MCP_ACCOUNTS` (secret) | JSON list of admitted accounts, below | `accounts_unconfigured` |
| 3. ROS schedule tool | `TIBER_MCP_ROS_TOOL` | `on` or `off` | `ros_tool_undecided` |
| 5. Address | `TIBER_MCP_PUBLIC_URL` | the exact `https://…/mcp` URL people will enter | `public_url_unconfigured` |

Question 4 (keep or retire the ChatGPT Site) and question 6 (your ChatGPT plan) are not settings.
The Site is untouched by this Worker either way.

Other settings:

| Setting | Purpose |
| --- | --- |
| `TIBER_MCP_ADMISSION` | `oauth-v1` opens the Worker. Any other value is the kill switch: every route returns `503 mcp_admission_disabled`. |
| `TIBER_LEAGUE_SOURCE` | `public-sleeper` allows Sleeper and nflverse reads. Any other value: tools answer `source_disabled`. |
| `TIBER_GITHUB_CLIENT_ID`, `TIBER_GITHUB_CLIENT_SECRET` (secrets) | Required when `github` is chosen. |
| `TIBER_GOOGLE_CLIENT_ID`, `TIBER_GOOGLE_CLIENT_SECRET` (secrets) | Required when `google` is chosen. |
| `TIBER_MCP_EXTRA_REDIRECT_URIS` | Optional, comma-separated exact `https` URIs. Only for the case in "If it fails". |
| `OAUTH_KV` | KV namespace binding for clients, grants and token hashes. |

`TIBER_MCP_ACCOUNTS` maps a sign-in account to a public Sleeper profile:

```json
{ "github-<numeric GitHub user id>": { "sleeperUserId": "<Sleeper user id>", "defaultLeagueId": "<optional league id>" } }
```

The key is the provider name, a hyphen and the provider's numeric account ID (for Google,
`google-<sub>`). Anyone not listed is refused at sign-in. For slices 1 and 2 it holds one entry:
yours. Use the same Sleeper user ID and default league as the Sites deployment.

## 1. Create the sign-in app

Do this for the provider you chose. `<address>` is the origin of `TIBER_MCP_PUBLIC_URL`, without `/mcp`.

- **GitHub:** Settings → Developer settings → OAuth Apps → New OAuth App. Authorization callback
  URL: `<address>/callback/github`. Create a client secret. Your numeric ID is the `id` field of
  `https://api.github.com/users/<your login>`.
- **Google:** Google Cloud console → APIs & Services → Credentials → Create OAuth client ID →
  Web application. Authorized redirect URI: `<address>/callback/google`. The Worker asks only for
  the `openid` scope. Your numeric ID is the `sub` value Google returns for your account.

Keep the client secret out of chat, issues, PRs and files in the repo.

## 2. Build

On your computer with Node 22+, at the reviewed commit of this PR:

```bash
npm ci
node --import ./tests/support/cloudflareWorkersStub.mjs --import tsx --test tests/tiberMcpOAuth.test.ts
node scripts/buildTiberMcpWorker.mjs "$HOME/tiber-mcp-build/worker.mjs"
```

The build prints a receipt with the bundle's SHA-256. It refuses any extra flag, including
private ROP input.

## 3. Create the token store and the config file

```bash
npx wrangler kv namespace create OAUTH_KV
```

Save this as `$HOME/tiber-mcp-build/wrangler.jsonc`, outside the repo, with the namespace ID from
the command above and your decisions filled in. Admission and the source both start disabled.

```jsonc
{
  "name": "tiber-mcp",
  "main": "worker.mjs",
  "no_bundle": true,
  "compatibility_date": "2026-10-01",
  "kv_namespaces": [{ "binding": "OAUTH_KV", "id": "<namespace id>" }],
  "vars": {
    "TIBER_MCP_ADMISSION": "disabled",
    "TIBER_LEAGUE_SOURCE": "disabled",
    "TIBER_MCP_PUBLIC_URL": "https://<address>/mcp",
    "TIBER_MCP_SIGN_IN": "<github | google | github,google>",
    "TIBER_MCP_ROS_TOOL": "<on | off>"
  }
}
```

## 4. Deploy closed

```bash
cd "$HOME/tiber-mcp-build"
npx wrangler deploy --dry-run
npx wrangler deploy
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<address>/mcp
curl -s https://<address>/mcp -X POST
```

Expected: `503` and `{"error":"mcp_admission_disabled"}`. Stop on anything else.

## 5. Set secrets

Wrangler prompts for each value. Secrets survive redeployment, so the closed state in step 4 comes
from `TIBER_MCP_ADMISSION`, never from a secret being absent.

```bash
npx wrangler secret put TIBER_GITHUB_CLIENT_ID
npx wrangler secret put TIBER_GITHUB_CLIENT_SECRET
npx wrangler secret put TIBER_MCP_ACCOUNTS
```

(Use the `TIBER_GOOGLE_*` names for Google.) Repeat the two `curl` checks: still `503 mcp_admission_disabled`.

## 6. Open

Change `TIBER_MCP_ADMISSION` to `oauth-v1` in `wrangler.jsonc`, leave the source disabled, and deploy again.

```bash
npx wrangler deploy
curl -s -i -X POST https://<address>/mcp | head -12
curl -s https://<address>/.well-known/oauth-protected-resource/mcp
curl -s https://<address>/.well-known/oauth-authorization-server
```

Expected:

- `401` with `WWW-Authenticate: Bearer … resource_metadata="https://<address>/.well-known/oauth-protected-resource/mcp"`.
- The first document's `resource` equals `TIBER_MCP_PUBLIC_URL` character for character.
- The second lists `registration_endpoint`, `code_challenge_methods_supported: ["S256"]` and
  `authorization_response_iss_parameter_supported: true`.

A `503` here names the setting that is still missing. Then set `TIBER_LEAGUE_SOURCE` to
`public-sleeper` and deploy once more. That last deploy is the activation.

## 7. Add the connector in Claude

claude.ai → Customize → Connectors → Add custom connector. Name `TIBER`, URL
`https://<address>/mcp`. Leave the OAuth client ID and secret blank; Claude registers itself.
Connect, approve on the TIBER page, sign in with the provider.

Acceptance (slice 1): in two fresh chats, Claude lists the tools, answers "what are my leagues"
and answers a lineup question from your real Sleeper data.

## 8. Add the connector in ChatGPT

Per OpenAI's connect doc: ChatGPT → Plugins → plus button → Add custom MCP server. Enter the same
URL including `/mcp`, choose OAuth, and let ChatGPT register itself (dynamic client registration).
Whether your plan offers this is open question 6; OpenAI's pages don't state the plan rules.

Acceptance (slice 2): the same checks as step 7.

## If it fails

Watch `npx wrangler tail tiber-mcp` while retrying. The Worker never logs tokens, codes, secrets or account IDs.

| What you see | Meaning | What to do |
| --- | --- | --- |
| `503` with a reason | A setting is unset or malformed | Fix the setting the reason names |
| `421 wrong_host` | The request came in on a hostname other than `TIBER_MCP_PUBLIC_URL` | Use the configured address, or change the setting and redeploy |
| Log line `tiber_mcp_registration_refused` with `redirectHosts` | A client tried to register a redirect URI outside the allowlist | If the host is `claude.ai`, `claude.com` or `chatgpt.com` and you were connecting, add the exact URI the client shows to `TIBER_MCP_EXTRA_REDIRECT_URIS`, redeploy, and report it so the allowlist is updated. Otherwise it was not you; leave it refused |
| Claude: "Couldn't reach the MCP server" | Claude found no `401` challenge or metadata | Repeat the step 6 checks |
| Back in the client with `access_denied` | You cancelled, the provider refused, or the account is not in `TIBER_MCP_ACCOUNTS` (log line `account_not_admitted`) | Check the numeric ID and provider prefix in the secret |
| `403 account_not_admitted` on tool calls | The account was removed from `TIBER_MCP_ACCOUNTS` after signing in | Intended. Re-add it to restore access |
| `429 user_read_rate_limit` | More than 30 tool calls in a minute from one person | Wait a minute |
| Tools answer `source_disabled` | `TIBER_LEAGUE_SOURCE` is not `public-sleeper` | Step 6, last deploy |

## Roll back

From least to most drastic:

1. **Close it:** set `TIBER_MCP_ADMISSION` to `disabled` and `npx wrangler deploy`. Every route returns `503`.
2. **Stop reads only:** set `TIBER_LEAGUE_SOURCE` to `disabled` and deploy.
3. **Shut one person out:** remove their entry with `npx wrangler secret put TIBER_MCP_ACCOUNTS`. Their live token is refused on the next call.
4. **Sign everyone out:** delete the grants. `npx wrangler kv key list --binding OAUTH_KV --prefix grant:` then `npx wrangler kv key delete --binding OAUTH_KV "<key>"` for each, or delete the namespace and create a new one.
5. **Rotate the sign-in secret:** create a new client secret at the provider, `npx wrangler secret put` it, delete the old one at the provider.
6. **Remove it:** `npx wrangler delete --name tiber-mcp`, then remove the connector in Claude and ChatGPT.

The ChatGPT Site and the #428 Claude adapter are separate deployments and are unaffected by all of this.

## Known limits of this slice

- Rate limits and the one-read-at-a-time slot are per isolate, as on the Sites reader. They are not a global quota.
- Dynamic client registration is open to the internet, limited to Claude, ChatGPT and loopback
  redirect URIs. A registration expires after 90 days (the library default). Client ID Metadata
  Documents are not enabled; they need the `global_fetch_strictly_public` compatibility flag and
  are a follow-up.
- Accounts live in one secret, which is right for one person. Slice 3 (other people linking their
  own Sleeper username) needs a per-person record and its own PR.
- Expired records in KV are removed by KV's own expiry. No scheduled purge is configured.
