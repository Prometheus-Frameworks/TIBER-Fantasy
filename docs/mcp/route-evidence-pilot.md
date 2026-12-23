# Can another agent reuse the Hunter investigation?

The [Jacksonville study](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45)
asks whether Travis Hunter runs ordinary passing routes beyond his designed touches.
We can check how many routes went untargeted before spending time on film.
Film or charting is still needed to distinguish a clear-out from a live second read.

## Try it locally

With the repository dependencies installed, launch the standalone stdio server
from the repository root with `node --import tsx server/mcp/routeEvidenceStdioServer.ts`.
It needs no configuration, credentials, database, provider or Research checkout.
A client can discover one tool, `tiber_get_route_evidence`. No hosted tool list changes.

Supply one receiver and one regular-season game per call. Each row comes from
one report. Only enter counts that cover the same plays. Use null for missing
fields. The caller checks player identity, sample compatibility and source rights.
Citations and labels are unverified input. The server never opens links.

For example, this synthetic call has two routes without targets.

```json
{
  "player": "Example Receiver",
  "season": 2026,
  "week": 1,
  "reports": [{
    "publisher": "Example",
    "sourceUrl": "https://example.org/week-1",
    "observedOn": "2026-09-16",
    "routes": 5,
    "targets": 3,
    "routeParticipationPct": null
  }]
}
```

The result retains each report, adds `untargetedRoutes` within that report and
lists fields whose non-null values disagree. An empty list can mean too little
evidence to compare. No report gets a deciding vote. `readOrder` stays null.

## What would make the pilot fail?

- [Hunter in Chicago](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45#issuecomment-7551232880) has two accounts from one publisher. Losing either estimate of eight or nine untargeted routes would hide the conflict.
- [Hunter in Houston](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45#issuecomment-7993846288) had zero targets. His reported participation rate cannot tell us the raw route count. Brian Thomas Jr. is the independent reuse case in the same game.
- A new client must discover and call the tool without access to the first conversation. Run `node --import tsx --test tests/routeEvidence.test.ts` to replay both processes and the missing-data checks.

## Template for the next tool proposal

Copy these questions into the draft PR. A one-off calculation can stay in the investigation.

1. Which decision exposed the gap? Link the investigation and say what existing tools could supply.
2. Which operation would another agent repeat? Specify inputs, source permissions, output and what remains unknown.
3. Which original case, counterexample and second subject would disprove the implementation?
4. Can a fresh client discover and use it? Give the exact command, result and existing-tool regression checks.
5. Who independently reviewed which commit? Record unresolved findings, the operator's merge decision, and any separate release and rollback plan.

A local pass is evidence for reuse. Hosting would require a separate scope,
access review, deployment decision and verification from the installed connector.
