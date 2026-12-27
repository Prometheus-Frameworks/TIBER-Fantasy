# Read-only league MCP adapter — #383

Current integration status — October 28, 2026: #424 (frozen ROP history) and
#425 (schedule-only ROS) are included in #422, merged into main as `912904d`.
The existing owner-private Site version 4 exposes the previous seven-tool
baseline plus the #430 scoring fix; the newer readers have not been hosted or
accepted. The following dated sections retain their original release context.
See the [hosted qualification record](../../../docs/reviews/mcp-hosted-qualification-2026-10-28.md)
and [combined source validation](../../../docs/reviews/mcp-combined-integration-2026-10-26.md).

Local implementation candidate authorized by Joe on October 11, 2026. This is a
separate public Sleeper observation surface. Remote connection, auth, hosting,
consumer activation, saved classifications and evidence expansion remain pending.

The service calls existing Team league discovery/membership and the extracted
#387 Manager result service. The roster-only compiler uses the existing Sleeper
transport and cached player-directory reader, with strict complete roster and
scope checks; it never calls the broader draft/history compiler. Display strings
are untrusted data; public membership is not account-control authentication.

Five MCP tools: capabilities, league list, exact league membership, one roster
context, and one league/week matchup result. No bulk all-league roster fan-out,
private account lookup, database, writes, schedules, model/API calls, arbitrary
URLs, credentials, ROP/TTS/Forecast delivery or saved contender/rebuilder labels.
Keep player IDs source-native; no name-based GSIS or provider joins.

Roster arrays are observed separately, with null reserve/taxi/starter collections
preserved. Directory failure does not erase known membership: player attributes
stay null. Directory caching is inherited (24 hours); clocks are retrieval clocks,
not source updates or atomic snapshot witnesses. Matchups preserve commissioner
zero overrides and unknown scores. Current/future weeks stay pending; prior-week
W/L/T is score-derived and provisional, finality not_verified. League median,
best ball and playoff outcomes are excluded by the inherited result contract.

Strict tool schemas, 2 KiB inputs, 1 MB complete MCP envelopes, one active source
read, 30-second response deadline. A timed-out underlying read keeps the busy
slot until settlement; inherited fetches time out at ten seconds. Existing
Sleeper fetches parse JSON before schema limits: upstream byte-level transport
containment is not newly certified by this slice. Do not expose remotely until
that transport/resource boundary and HTTP/auth controls are accepted.

Run `node /absolute/repo/scripts/runLeagueReader.mjs --source-disabled` to test
protocol discovery/refusal with no provider calls. `--public-sleeper` is an
explicit local source opt-in, not used in this implementation's validation and
not remote activation authority. The launcher requires installed dependencies,
fixes cwd and forwards only PATH/LANG/TZ plus its source-mode marker. No HTTP
listener is supplied. The parent runtime is trusted, not a hostile-host sandbox.

## October 15 personal hosted follow-up

The preceding text describes #418's original local release boundary. The owner has now
asked to finish the connection. See `docs/mcp/league-reader-hosted-v1.md` for the
implemented owner-private Sites transport, managed OAuth, two personal-context
tools, shared waiver compiler, complete-schedule bye derivation, streamed upstream
limits and runtime kill switch. The stdio default remains source-disabled. Hosted
publication and an actual ChatGPT tool call are distinct acceptance checkpoints.

Roster and personal-lineup scoring accepts up to 256 finite numeric settings,
preserving every key and zero value. A malformed or larger map fails closed with
the existing sanitized `source_unavailable` result. Sleeper body and complete MCP
result/envelope byte limits remain independently enforced.

## October 22 frozen ROP adapter candidate

The separately scoped `server/modules/roleEvidence/` candidate composes a
private frozen ROP reader with this transport; it does not add ROP to the league
dispatcher. League dispatch explicitly refuses non-owned names and calls the
matchup reader only for its own exact tool name. The default public build stays
source-disabled for ROP with no populated input. See that module's documentation
and the October 22 review packet; the candidate has not been hosted or merged into main.

## October 22 schedule-only ROS schedule strength candidate (#423)

`tiber_get_ros_schedule_strength` adds one explicit dispatch branch for a
schedule-only read: `schedule.ts` now retains validated team-week fixtures and a
declared-convention content hash beside the byes; `rosSchedule.ts` is a pure
calendar/window compiler (next3 includes the decision week; ROS/playoffs require an
explicit final week; byes stay in-window; week 18 is never the assumed final);
`scheduleStrength.ts` resolves one team or one uniquely matched player on its
current directory team, verified league playoff start and scoring as context, and
returns fixtures, clocks, source hash and missing witnesses. Ratings stay null
with `no_qualified_defensive_evidence`; locks are unknown. The shared exact
directory matcher lives in `identity.ts`. No legacy SOS, database, ROP input or
new statistical producer. Synthetic validation only; hosted acceptance is separate.
See `docs/mcp/league-reader-hosted-v1.md`.

## Private dynasty draft picks

`tiber_get_future_picks` takes an explicit `leagueId` and league `season` from
`tiber_get_my_leagues`. Supply `rosterId` only to select among verified memberships.
The owner-private league Worker must have its existing public Sleeper source and
profile configured and the new `TIBER_FUTURE_PICKS=on` setting. Any other value
leaves discovery, capabilities and dispatch unchanged. No new credentials.
The shared OAuth, Claude and stdio configurations do not enable this reader.
Merging code does not publish a Worker or update an installed connector.

The reader reuses one pair of league and roster observations. Only after checking
membership and dynasty format does it fetch the
[Sleeper traded picks snapshot](https://docs.sleeper.com/#get-traded-picks).
Identify each pick by year, round and original roster. The current owner determines
possession even if there were multiple transfers. Return only holdings and
traded-away originals for the selected roster. Duplicate keys, malformed data,
unknown current or original rosters and source failures yield no inventory.

After a draft, show the next [three seasons](https://support.sleeper.com/en/articles/4047901-can-i-limit-available-draft-pick-years).
For a renewed pre-draft league with a prior league ID, show the next two years.
Report same-season transfers separately with unknown usage and no inferred
rounds. A prior supplemental draft might already have consumed those picks.
For a startup, unknown phase or draft in progress, skip the current season and
show only observations for the next two. Refresh the league ID after rollover. Treat an unreported original as conditional on unchanged
[round settings](https://support.sleeper.com/en/articles/4121812-how-do-i-change-my-number-of-draft-rounds)
only when the phase is known, the supplemental count is 1–10 and no row for
that year exceeds it. Otherwise `inferredOwnRounds` is null. It can be empty
when every original was observed. No complete balance, exact slots, trade
eligibility, valuations or off-platform arrangements are asserted.

Synthetic checks run in existing CI jobs:
`node --import tsx --test tests/personalLeagueContext.test.ts`,
`node --test tests/leagueReaderBuiltArtifact.test.mjs` and
`node_modules/.bin/tsc -p tsconfig.league-check.json --noEmit`.
Verify discovery and a scoped read separately on a privately released version.
Removing the opt-in disables this capability without changing the other readers.
