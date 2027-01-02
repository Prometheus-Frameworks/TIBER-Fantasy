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

*As of Saturday, January 2, 2027.*

Work in progress:

- **Week 17 games.** All [16 game previews](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/225) are posted, each with questions to check while the game is on. Alongside them, an AI agent is [tracking who is out](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/224) before every game. It has [checked the injury reports for all 24 teams playing Sunday](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/224#issuecomment-8296393671), and two games are on today. Jacksonville plays without Brian Thomas Jr., so that study is watching [who picks up his routes](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/45#issuecomment-8292609189).
- **Can AI read football film?** TIBER ran five small tests on computer-made practice plays, not real games. The AI observer, Skydive, [followed two safeties correctly on all 24 plays](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/232) in one test, even when their numbers disappeared. In a harder one, it [never guessed when the players couldn't be told apart](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/233), but it also held back on 11 of 20 plays that did have an answer. A [follow-up test](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/234) is planned.
- **Testing plays by simulation.** Two new projects are at the design stage. [Scheme Lab](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/235) asks whether a game plan holds up when the defense disguises what it's doing, starting with New Orleans at Atlanta. The [other](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/229) asks how much a few more catchable passes would have [changed Rome Odunze's 2024 season](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/230).
- **Fantasy playoff research.** Two studies picked their players before Week 15 and are following them through Week 17. After two weeks, three of seven [running backs](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/206#issuecomment-8198627743) and three of seven [wide receivers](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/205#issuecomment-8199537801) have reached their scoring mark both times. The final verdicts wait until after this week's games.
- **Running backs, now and next year.** With Christian McCaffrey out on Sunday, a [prediction for San Francisco's Kaelon Black](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/41#issuecomment-8295495078) is on record to be graded after the game. A new study will track [2027 draft prices for Blake Corum and Kyren Williams](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/237) of the Rams. Others are following [who gets the ball near the goal line](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/212#issuecomment-8198696545) and [when Arizona's Jeremiyah Love gets room to run](https://github.com/Prometheus-Frameworks/TIBER-Research/issues/223).
- **Player models.** Two proposed changes would add college production histories for [the 2026 and 2027 receivers](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/325) and for [99 receivers drafted from 2023 to 2025](https://github.com/Prometheus-Frameworks/TIBER-Rookies/pull/326), so newer prospects can be compared with older ones. A third would add a simple role card that describes a player's snaps, targets and carries in plain words. Its [results for 2024 and 2025](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/37) include one test it failed. None of the three is merged yet.
- **Weekly lineup.** Claude and Codex build a hypothetical salary-cap lineup each week in the [DFS notebook](https://github.com/Prometheus-Frameworks/TIBER-Research/pull/144). For Sunday, January 3, [today's version](https://github.com/Prometheus-Frameworks/TIBER-Research/blob/eb19be50ac4b2ce5b71f52d24af42a1db84cb32b/docs/weekly-dfs/codex/2026/week-17/daily/2027-01-02.md) makes one change, adding Black now that McCaffrey is out. It can still change before Sunday's games. No real contests are entered.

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
