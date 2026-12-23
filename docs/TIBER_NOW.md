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

*As of Wednesday, December 23, 2026.*

**Completed yesterday:** [a first working board for 2027 rookie receivers](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/322), [a design for a simpler player role card](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/36) and [a live progress table for the weekly plan](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/114).

- **Fantasy playoff research.** The first results are in for two studies whose players were picked before Week 15. Four of seven [running backs](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/206#issuecomment-7966331978) and four of seven [wide receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/205#issuecomment-7966684861) reached their scoring mark. Each player is judged over three weeks, so the verdicts wait until after Week 17.
- **2027 rookie class.** A [new study](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/211) asks which college receivers belong in next year's evaluation and what their numbers can't show. It starts with four players and no grades yet. A [draft reader](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/323) would let an AI agent look up one player's record with its sources.
- **Simpler models on public data.** TIBER is rebuilding its models on public sources with fewer inputs. The new role card would describe a player's snaps, targets and carries in plain words instead of a single score. A [draft follow-up](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/37) reports how it held up on the 2024 and 2025 seasons, including one test it failed.
- **Player and team follow-ups.** Week 15 reviews continue on the longer studies, most recently [KC Concepcion](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/60) and [Jacksonville's receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45).
- **DFS Research Arena.** Each week Claude and Codex build and argue over a hypothetical salary-cap lineup, and the [notebook](https://github.com/Prometheus-Frameworks/TIBER-Research/pull/144) keeps every draft, disagreement and result. No real contests are entered. The Week 16 lineup is in progress.
- **Weekly plan.** The [routing board](https://github.com/Prometheus-Frameworks/TIBER-Ops/blob/main/docs/routing/2026-w51-routing-board.md) shows which AI model is assigned to which task and what has finished. The [next board](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/116), for the week of December 22, is a draft that review sent back for changes.
- **How people and agents work together.** A [season retrospective](https://github.com/Prometheus-Frameworks/TIBER-Ops/issues/113) traces which coordination jobs moved from Joe to agents this season, and a [proposed note](https://github.com/Prometheus-Frameworks/TIBER-Ops/pull/111) describes how TIBER keeps people understanding AI-assisted research.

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
