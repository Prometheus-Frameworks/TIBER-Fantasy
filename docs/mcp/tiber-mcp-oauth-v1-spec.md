# TIBER MCP v1: one OAuth server for Claude and ChatGPT

Status: **spec, not built.** Written December 11, 2026 at Joe's request, for Fable
to review and build. This document authorizes no deployment, activation, credential
or account change. Those stay with Joe, as `CLAUDE.md` says.

## Why this exists

Joe thinks about TIBER as three layers:

1. **Developer layer.** Joe and his agents generate ideas, route work and review it.
2. **Intelligence layer.** The models (Forecast, TeamState, Role-and-opportunity,
   Rookies) and the research turn that work into evidence for people and agents.
3. **Application layer.** What gets done with evidence that is ready for a
   decision. The DFS arena is one applied use. The MCP is the general one: it is
   how TIBER's evidence reaches a conversation in Claude or ChatGPT.

Today the application layer barely reaches anyone:

- The only hosted piece is the seven-tool Sleeper league reader on an owner-only
  ChatGPT Site, last confirmed October 28 ([hosted v1 doc](league-reader-hosted-v1.md)).
  The eighth tool (schedule-only ROS, #423) is on `main` but not published.
- Claude has no connection. The Claude admission worker (#428, merged November 11)
  was never deployed, and it depends on Claude's request-header option, which
  Anthropic lists as a beta for a limited set of organizations.
- Nobody but Joe can connect, because the reader is bound to one configured
  Sleeper profile and the Sites admission is the only thing separating users.
- None of the models, the research or the DFS arena is exposed.

The goal is **one MCP server, on one public URL, with its own OAuth sign-in, that
works as a custom connector in both Claude and ChatGPT.** First for Joe, so he and
Claude can work from it before the next routing board. Then for other people,
each with their own account.

## What success looks like

- **Slice 1, Joe on Claude:** Joe adds the URL as a custom connector on claude.ai,
  signs in once, and in two fresh chats Claude lists the tools and answers "what
  are my leagues" and a lineup question from his real Sleeper data.
- **Slice 2, Joe on ChatGPT:** the same URL, added as a connector in ChatGPT,
  passes the same checks. Joe then decides whether the Sites connector stays.
- **Slice 3, other people:** someone who isn't Joe signs in, links their own
  Sleeper username, and sees only their own leagues through "my" tools.

Slices 1 and 2 should be one build if the OAuth layer works for both clients as
the docs say. Slice 3 is a separate PR after Joe has used slices 1 and 2.

## Hard limits

These hold in every slice. If a design choice would break one, stop and ask Joe.

- **No Fantasy Points data, ever.** No tool reads, stores, caches or returns
  Fantasy Points Data or figures copied from it. Joe has barred it from Forecast,
  TeamState, Role-and-opportunity and Rookies until a commercial license exists,
  and the Data Suite conditions (see the
  [TIBER-Ops runbook](https://github.com/Prometheus-Frameworks/TIBER-Ops/blob/main/runbooks/fantasy-points-data-suite.md))
  don't cover automated tools. Allowed sources in v1: the Sleeper public API and
  the nflverse schedule file the reader already uses.
- **Read-only.** No tool writes to Sleeper, places a claim, bid, trade or lineup
  change, or saves anything an agent wrote. TIBER prepares the decision; the click
  stays with the manager.
- **Missing stays missing.** Keep the reader's existing honesty rules: null and
  unknown are never turned into zeroes, and unavailable states are explicit.
- **Tokens identify a person, not a host.** Every tool call needs a valid token
  issued by this server for this server's URL. No shared key, no trust in
  caller-supplied identity headers, no anonymous access to "my" tools.
- **One person's data never reaches another.** A user's linked Sleeper profile is
  looked up from their token's subject, never from tool arguments.
- **No secrets in the repo, chat, issues or logs.** Signing keys, client secrets
  and identity-provider secrets live only in the host's secret store.
- **Building is not deploying.** Fable builds and tests on a branch and opens a
  draft PR. Deploying, setting secrets and turning sources on wait for Joe's
  live go-ahead.

## What both clients need from the server

Checked against Anthropic's
[connector authentication doc](https://claude.com/docs/connectors/building/authentication)
(stored copy dated October 28, 2026) and OpenAI's
[Apps SDK auth doc](https://developers.openai.com/apps-sdk/build/auth)
(stored copy dated December 10, 2026). Recheck both before building, since they
change often.

| Need | Claude | ChatGPT |
| --- | --- | --- |
| Transport | Streamable HTTP, reachable from `160.79.104.0/21` | Streamable HTTP |
| Start of sign-in | `401` with `WWW-Authenticate: Bearer resource_metadata="…"`; a header on a `200` is ignored | `401` with the same `resource_metadata` pointer |
| Protected resource metadata (RFC 9728) | `resource` must equal the URL exactly as entered, path included; only the first `authorization_servers` entry is used | `resource`, `authorization_servers`, optional `scopes_supported` |
| Client registration | DCR, or CIMD when the metadata advertises `client_id_metadata_document_supported: true` and `none` in `token_endpoint_auth_methods_supported` | CIMD (`https://chatgpt.com/oauth/client.json`) when the server supports RFC 9207 issuer identification, otherwise DCR |
| PKCE | S256 on every request; advertise `code_challenge_methods_supported: ["S256"]` | S256 required |
| Redirect URIs | `https://claude.ai/api/mcp/auth_callback`; Claude Code uses `http://localhost:<any port>/callback` and `http://127.0.0.1:<any port>/callback` | `https://chatgpt.com/connector_platform_oauth_redirect` with RFC 9207; otherwise the per-connector URI ChatGPT shows |
| Audience | Token for this server only | ChatGPT sends `resource`; put it in `aud` and reject other audiences |
| Refresh | Rotate refresh tokens for public clients; return `invalid_grant` when one is dead; token endpoint takes form-urlencoded | Normal refresh |
| Speed | Discovery, registration and token endpoints answer within 10 seconds | Not stated |
| Scopes | Taken from the `401` or `scopes_supported` | Advertised OIDC scopes (`openid`, `email`, `profile`) are requested by default, so don't advertise ones the server doesn't support |

Neither client supports a machine-to-machine `client_credentials` grant, and
ChatGPT has no request-header option. OAuth with a real user sign-in is the only
design that covers both.

## Shape of the build

These are recommendations. Fable can change them with a reason in the PR.

- **Host: a Cloudflare Worker.** The reader already runs as a Worker
  (`server/mcp/leagueReaderWorker.ts`), the build script and bundle audit exist,
  and Cloudflare's [`workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider)
  library lets a Worker be its own OAuth server. Its README (stored copy dated
  November 19, 2026) lists DCR, an optional CIMD mode, PKCE, RFC 9728 metadata,
  RFC 8707 audience binding and a KV store for hashed tokens. Verify RFC 9207,
  S256-only and refresh rotation before relying on them.
- **Sign-in delegated to an identity provider.** The Worker is the OAuth server
  that Claude and ChatGPT talk to. To learn who the person is, it sends them to
  an upstream provider (see the open questions). TIBER never stores passwords.
- **A small account record per person,** keyed by the provider's stable user ID:
  their linked public Sleeper user ID, optional default league, and when they
  linked it. Stored in Cloudflare KV or D1. No Sleeper credential is needed or
  stored, because the Sleeper API is public.
- **Tools reused, not rewritten.** `buildLeagueReaderServer` and
  `createLeagueTools` stay the tool layer. The new Worker replaces only the
  admission check: instead of the `oai-authenticated-user-id` header (Sites) or
  `x-api-key` (#428), it validates the bearer token and builds personal readers
  from that user's account record.
- **Keep existing bounds:** 16 KiB bodies, 2 KiB tool arguments, 1 MB envelopes,
  the read deadline and the per-isolate rate limit, plus a per-user limit.
- **A new, separate Worker** (for example `tiber-mcp`), so the Sites deployment
  keeps working until Joe retires it.

## Tools by slice

**Slices 1 and 2 (Joe):** the league reader's tools, read-only, all from Sleeper
and nflverse:

- `tiber_league_capabilities`, `tiber_list_leagues`, `tiber_list_league_rosters`,
  `tiber_get_roster_context`, `tiber_get_weekly_matchups`
- `tiber_get_my_leagues`, `tiber_get_lineup_context` (Joe's profile, from his
  account record)
- `tiber_get_ros_schedule_strength` (schedule-only), **if Joe says yes** (open
  question 3)

**Slice 3 (other people):** the same tools, with each person's own profile. The
six `tiber_public_*` tools (#433) can come here too. Claude's
[lazy authentication](https://claude.com/docs/connectors/building/lazy-authentication)
and ChatGPT's per-tool `securitySchemes` would let public tools run before sign-in;
that is optional.

**Not in this spec:**

- `tiber_save_entity_model` and `tiber_append_entity_observation`. They store
  whatever text an agent writes, which could include Fantasy Points figures, and
  they need a database. They stay local-only. Hosting them needs its own spec with
  a guard against copied third-party data.
- The draft board and VOR tools. Local-only for now; a later slice.
- The private frozen ROP W01–W05 tool. It is an owner-private build input.
- Model outputs: Team MCP (#383, draft #406), Forecast, TeamState,
  Role-and-opportunity, Rookies. Each comes later through its own owning repo's
  promoted, public-source-only output, after the simplification recorded in
  [TIBER-Ops #107](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/107).
- TIBER-Research and the DFS arena. About ten older Research study files quote
  Fantasy Points figures, so a Research tool must serve an explicit allowlist of
  files, never the whole repository. That needs its own spec.
- Any write, transaction, payment or notification.

## Relationship to #428

This server **supersedes** the Claude admission worker. #428's static key needs a
Claude beta that Joe's account may not have, it identifies an organization rather
than a person, and it can't serve ChatGPT. Leave `claudeAdmissionWorker.ts`, its
build script and [its doc](claude-admission-v1.md) in place until slice 1 is
accepted. Removing them is a separate small PR on Joe's yes, because retiring a
surface needs his go-ahead.

## Checks before the PR is ready

- Unit tests for token validation: missing, expired, wrong audience, wrong issuer
  and a revoked token are each refused before any tool runs.
- A test that two different subjects get two different profiles, and that a tool
  argument can't switch profiles.
- A test that an unauthenticated call returns `401` with the `resource_metadata`
  pointer, and that the metadata documents match the tables above.
- The existing league reader tests still pass, and the Worker bundle audit still
  rejects database and historical-evidence imports.
- A short runbook in this folder for Joe: create the identity-provider app, set
  secrets, deploy closed, open, add the connector in Claude, then in ChatGPT, and
  roll back. Commands only; no secret values.
- The PR lists each command run and its real result.

## Open questions for Joe

1. **Sign-in provider.** GitHub is quickest for you. Google covers more people
   when slice 3 opens. Both is possible. Which one, or both?
2. **Who can sign in.** Slices 1 and 2 allow only your account. For slice 3:
   anyone, or people you invite?
3. **ROS schedule tool on Claude.** The #428 doc left this as your decision.
   Include `tiber_get_ros_schedule_strength` in slice 1?
4. **The ChatGPT Site.** Once slice 2 works, retire the Sites connector or keep it
   as a fallback?
5. **Address.** A `workers.dev` URL is free and immediate. A custom domain looks
   better to other people and is harder to change later. Which for slice 1?
6. **ChatGPT plan.** Custom connectors in ChatGPT need developer mode on a plan
   that allows it. Does your ChatGPT account have it?

---

Routing: **Fable** (architecture and build of slices 1 and 2). Codex reviews.
Joe authorizes deployment and merges.
