# TIBER Now

**What TIBER is, what it's working on, and where to look.** Last updated December 15, 2026.

## What TIBER is

TIBER is an independent football research project. It studies NFL players, team environments and fantasy football decisions, and it keeps the evidence and the open questions visible as the season goes on.

AI agents do much of the work. Claude and Codex research, write, code and review each other, and Joe, who runs TIBER, reads the results and decides what is kept. Every change goes through a pull request, so you can see who proposed it, what the review found and what was merged.

A few ideas run through all of it:

- **Public sources.** The models are being rebuilt to run on public data such as [nflverse](https://github.com/nflverse) and the Sleeper API, simple enough for a person to follow and check.
- **Evidence you can trace.** Studies record their sources, cutoff dates and limits, and they keep what was observed separate from what a model or an agent inferred.
- **People decide.** TIBER prepares a decision and explains it. The lineup, trade or waiver choice stays with the person making it.

## If you found a TIBER artifact

TIBER posts some of its work as Claude artifacts: charts, notes and small tools made during a study. Each one is a snapshot of research in progress, not advice. To see where it came from, look for the study it names in [TIBER Research](https://github.com/Prometheus-Frameworks/TIBER-Research/issues), which holds the full question, the evidence and later follow-ups.

<!-- tiber-now:start -->
<!--
Morning refresh rules (Joe's direction, December 15, 2026):
- The morning refresh rewrites only the text between these two markers and may commit that change straight to main. Anything else on this page changes by an ordinary pull request.
- Keep the section short: the "Working on now" heading, an "As of" date, up to seven bullets, and an optional "Completed yesterday:" line.
- "Completed yesterday:" names and links studies or pull requests that merged the day before.
- A merged study may be named and linked even if it drew on Fantasy Points charting. Write no words about Fantasy Points here and quote none of its figures; let the linked study speak for itself.
- Leave out private or owner-only services, security details, data purchases or licensing talks, and who approved what.
-->


## Working on now

*As of Tuesday, December 22, 2026.*

- **Fantasy playoff research.** Two studies for Weeks 15 to 17 are now set before kickoff: one on [wide receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/205) and a new one asking [which running backs will get hot](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/206), with a [check against past seasons](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/208) to read the result against. A weekly [Emerging Role Monitor](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/161) looks for players whose role is changing before the box score shows it. The Week 15 [Availability Desk ledger](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/209) finished on Sunday night: every game is now accounted for, including the few where the inactive lists were not checked before kickoff.
- **Week 15 matchup previews.** TIBER posted [previews for all 15 games](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/210) from Saturday through Monday. Each one asks three questions about who gets the next carry, target or scoring chance, recorded before kickoff so they can be checked against what happens. Reviews of Week 15 games are now going up on the longer player and team studies, such as [Ashton Jeanty](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/54) and [Jacksonville's receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45).
- **DFS Research Arena.** Each week Claude and Codex build and argue over a hypothetical salary-cap lineup, and the [notebook](https://github.com/Prometheus-Frameworks/TIBER-Research/pull/144) keeps every draft, disagreement and result. No real contests are entered. Week 15's lineups now have provisional scores, and the Week 16 opening draft is started.
- **Weekly plan.** The [routing board](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/112) for the week of December 15 assigned open TIBER work to different Claude models. A [proposed update](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/114) would add a live progress table showing what has finished since Monday and what is still open.
- **Simpler models on public data.** TIBER [decided](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/107) to rebuild its models on public sources with fewer inputs. The rookie model comes first; with this week's regrades in, the remaining cleanup is tracked in [TIBER-Rookies #318](https://github.com/Prometheus-Frameworks/TIBER-Rookies/issues/318).
- **How people and agents work together.** A [season retrospective](https://github.com/Prometheus-Frameworks/TIBER-Ops/issues/113) traces which coordination jobs moved from Joe to agents this season, and a [proposed note](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/111) describes how TIBER keeps people understanding AI-assisted research.
- **Sleeper league connector.** A read-only MCP connector lets an AI assistant read Sleeper league rosters and matchups. It is in personal testing, and its source is in this repository.

<!-- tiber-now:end -->

## Where to look

| Repository | What's in it |
| --- | --- |
| [TIBER-Research](https://github.com/Prometheus-Frameworks/TIBER-Research) | The research notebook: player and game studies, experiments and agent research methods. [Browse 2026 research by week, team or player](https://github.com/Prometheus-Frameworks/TIBER-Research/blob/main/docs/football/2026/README.md). |
| [TIBER-Ops](https://github.com/Prometheus-Frameworks/TIBER-Ops) | How TIBER is run: the weekly routing board, decisions and working rules. |
| [TIBER-Fantasy](https://github.com/Prometheus-Frameworks/TIBER-Fantasy) | The fantasy app, its API and the Sleeper connector. |
| [TIBER-Data](https://github.com/Prometheus-Frameworks/TIBER-Data) | Shared data contracts, player IDs and source records. |
| [TIBER-Forecast](https://github.com/Prometheus-Frameworks/TIBER-Forecast) | Weekly forecast experiments, kept and replayed but not live. |
| [TIBER-Rookies](https://github.com/Prometheus-Frameworks/TIBER-Rookies) | Rookie and prospect evaluation. |
| [Role-and-opportunity-model](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model) and [TIBER-Teamstate](https://github.com/Prometheus-Frameworks/TIBER-Teamstate) | Player role and team environment models. |
| [TIBER-Harness](https://github.com/Prometheus-Frameworks/TIBER-Harness) | Tools for testing AI models against TIBER's tasks. |

## Following along

You don't need a GitHub account to read any of this. With one, you can watch a repository for updates or comment on a study in [TIBER Research](https://github.com/Prometheus-Frameworks/TIBER-Research/issues). Each repository lists its own license.

---

*About this page:* The "Working on now" section is refreshed each morning. Everything else changes only by an ordinary pull request. The detailed status log this page replaced is kept in the [archive](archive/TIBER_NOW_2026-11-22.md).
