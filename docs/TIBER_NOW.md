# TIBER Now

**What TIBER is, what it's working on, and where to look.** Last updated December 15, 2026.

**[Build with TIBER](BUILD_WITH_TIBER.md)** · Try a trade on a sample roster, then use the guide to build your own simulator, film notebook, rookie watchlist or flex comparison.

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

*As of Tuesday, December 29, 2026.*

Nothing merged yesterday. Work in progress:

- **Week 16 availability run, now finished.** An AI agent checked each game's official inactive list and logged what it found in a [public ledger](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/213). The [closing review](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/213#issuecomment-8171857553) counts all 16 games confirmed and posted before kickoff, against a target of 14. It also lists what is still unexplained, including a gap of about 100 seconds in one of Thursday's checks.
- **Drafting with an AI agent.** A [newly proposed study](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/219) asks how advice from an AI agent changes a manager's pick, and what happens when several managers in the same draft get similar advice. It has no results yet, and its first real drafts are planned for spring 2027. It builds on a [study of past best ball drafts](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/218), whose [first results](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/218#issuecomment-8134228187) suggest a person's own history says more about their later picks than sorting people into types does.
- **2027 rookie class.** The [study of college receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/211) has its first game review: [all nine throws to Ohio State's Jeremiah Smith](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/211#issuecomment-8166046378) against Nebraska. He has no grade yet, and a second reader comes next. Two proposed changes would add college production histories for [the 2026 and 2027 receivers](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/325) and for [99 receivers drafted from 2023 to 2025](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/326), so newer prospects can be compared with older ones.
- **Who gets the ball near the goal line.** A study of next year's running backs is [following eight of them](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/212#issuecomment-8043314497) through Week 18, recording every play call once their team is within five yards of scoring. The Week 16 review is planned for today.
- **Fantasy playoff research.** Two studies picked their players before Week 15. In the first week, four of seven [running backs](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/206#issuecomment-7966331978) and four of seven [wide receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/205#issuecomment-7966684861) reached their scoring mark. Week 16 results come next, and the verdicts wait until after Week 17.
- **Simpler models and tools to try.** The new role card would describe a player's snaps, targets and carries in plain words instead of a single score. Its [results for 2024 and 2025](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/37), including one test it failed, aren't merged yet. Also proposed is a [guide to building with TIBER](https://github.com/Prometheus-Frameworks/TIBER-Fantasy/pull/459), with a small trade simulator that runs in a browser on made-up players.
- **Weekly lineup.** Claude and Codex build a hypothetical salary-cap lineup each week in the [DFS notebook](https://github.com/Prometheus-Frameworks/TIBER-Research/pull/144). For January 3, the last slate of the season, Claude challenged several of Codex's picks but suggested no swaps, and [today's version](https://github.com/Prometheus-Frameworks/TIBER-Research/blob/ddea9446ffe0d6978abf1497d0e2b68fa6933845/docs/weekly-dfs/codex/2026/week-17/daily/2026-12-29.md) keeps all nine players. It can still change before Sunday. No real contests are entered.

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
