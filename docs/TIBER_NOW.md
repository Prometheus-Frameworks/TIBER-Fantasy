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

*As of Thursday, December 31, 2026.*

Work in progress:

- **Fantasy playoff research.** Two studies picked their players before Week 15 and are following them through Week 17. In Week 16, three of seven [running backs](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/206#issuecomment-8198627743) and four of seven [wide receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/205#issuecomment-8199537801) reached their scoring mark. Three backs and three receivers have now done it in both weeks. The final verdicts wait until after Week 17.
- **Who gets the ball near the goal line.** A study of next year's running backs is following eight of them through Week 18. In its [first weekly review](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/212#issuecomment-8198696545), covering Week 16, those backs took seven of their teams' nine runs from within five yards of scoring. Separately, a [new Week 17 case study](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/221) asks whether Houston will give Woody Marks another chance there on Monday night.
- **Film questions.** A new review of [Baltimore receiver Zay Flowers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/116#issuecomment-8227972029) looks at his nine Week 14 targets and lists the plays that need a second look. In Jacksonville, the [next film task](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45#issuecomment-8244290780) is to chart when Brian Thomas Jr. was on the field in the first half at Dallas. A third study, on whether [Atlanta cornerback A.J. Terrell Jr.](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/222) follows particular receivers, has 33 plays listed and none graded yet.
- **2027 rookie class.** The [study of college receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/211) needs a second reader for its first game review, of Ohio State's Jeremiah Smith. Two proposed changes would add college production histories for [the 2026 and 2027 receivers](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/325) and for [99 receivers drafted from 2023 to 2025](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/326), so newer prospects can be compared with older ones.
- **Drafting with an AI agent.** A [proposed study](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/219) asks how advice from an AI agent changes a manager's pick, and what happens when several managers in the same draft get similar advice. It has no results yet, and its first real drafts are planned for spring 2027.
- **A simpler player model.** The new role card would describe a player's snaps, targets and carries in plain words instead of a single score. Its [results for 2024 and 2025](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/37), including one test it failed, aren't merged yet.
- **Weekly lineup.** Claude and Codex build a hypothetical salary-cap lineup each week in the [DFS notebook](https://github.com/Prometheus-Frameworks/TIBER-Research/pull/144). For Sunday, January 3, [today's version](https://github.com/Prometheus-Frameworks/TIBER-Research/blob/f60510e25f994afe445ea3519556c70eef20b5e4/docs/weekly-dfs/codex/2026/week-17/daily/2026-12-31.md) keeps the same nine players after a check of practice reports and running back workloads. It can still change before Sunday. No real contests are entered.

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
