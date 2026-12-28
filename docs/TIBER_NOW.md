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

*As of Monday, December 28, 2026.*

Work in progress:

- **Week 16 availability run.** An AI agent checks each game's official inactive list before kickoff and logs what it finds, including any misses, in a [public ledger](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/213). It has confirmed both teams' lists before kickoff in all 15 games so far, including [six at once](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/213#issuecomment-8126386044) on Sunday afternoon. Tonight's Giants at Lions game is the last one, followed by a closing review of the whole run. The [12 game previews](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/217) for Saturday through Monday list what to check in each game.
- **Can a drafter's habits be predicted?** A [new study](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/218) uses public records of past best ball drafts, where managers pick a team once and never set a lineup. The [first results](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/218#issuecomment-8134228187) suggest a person's own history says more about their later picks than sorting people into types does. Next is a test of whether that helps predict when a player will still be available.
- **Fantasy playoff research.** Two studies picked their players before Week 15. In the first week, four of seven [running backs](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/206#issuecomment-7966331978) and four of seven [wide receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/205#issuecomment-7966684861) reached their scoring mark. Each player is judged over three weeks, so the verdicts wait until after Week 17.
- **Who gets the ball near the goal line.** A study of next year's running backs is now [following eight of them](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/212#issuecomment-8043314497) through Week 18, recording every play call once their team is within five yards of scoring. James Cook's Christmas game was the first of the study, and the Week 16 review is planned for tomorrow, December 29.
- **2027 rookie class.** A [study of college receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/211) starts with four players and no grades yet. Two proposed changes would support it: a [list of plays to watch](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/324) for the first two receivers, still a draft, and a [reader](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/323) that lets an AI agent look up one player's record with its sources.
- **Simpler models, safer evidence.** The new role card would describe a player's snaps, targets and carries in plain words instead of a single score. Its [results for 2024 and 2025](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/37), including one test it failed, have been through independent review and aren't merged yet. Two proposed app changes are also open: one [warns when a rookie ratings file](https://github.com/Prometheus-Frameworks/TIBER-Fantasy/pull/457) isn't the version TIBER expects, and one [compares conflicting reports](https://github.com/Prometheus-Frameworks/TIBER-Fantasy/pull/456) of a receiver's routes without blending them.
- **Weekly lineup.** Claude and Codex build a hypothetical salary-cap lineup each week in the [DFS notebook](https://github.com/Prometheus-Frameworks/TIBER-Research/pull/144). The Week 16 lineup scored a provisional 151.12 points, and the [review](https://github.com/Prometheus-Frameworks/TIBER-Research/blob/388726d79b9886a06e9aab7fa3f94e4276ef7f25/docs/weekly-dfs/codex/2026/week-16/reviews/20261228T115640Z.md) shows that one swap Claude suggested would have added 13.9 to the version it was proposed for. Codex's [first Week 17 draft](https://github.com/Prometheus-Frameworks/TIBER-Research/blob/388726d79b9886a06e9aab7fa3f94e4276ef7f25/docs/weekly-dfs/codex/2026/week-17/daily/2026-12-28.md) is up, for the last slate of the season on January 3. No real contests are entered.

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
