# Private ROP and Teamstate release through Week 11

On November 29, 2026, TIBER completed the private retrospective release of Role & Opportunity (ROP) and Teamstate (TTS) for regular-season Weeks 1–11. The operator received an offline reader and a reproducible archive. This public record gives aggregate coverage and identifies the exact files reviewed. The populated records and their inputs are held privately.

| Record | Added in this release | Coverage through Week 11 |
| --- | --- | --- |
| Player opportunity (ROP) | 432 observed player-weeks and 195 source gaps in Weeks 9–11 | 209 players across 2,299 player-weeks. 1,822 observed and 477 source gaps. |
| Team profiles (TTS) | Repaired the Weeks 1–5 package and appended 168 team-games in Weeks 6–11 | 32 teams across 352 team-week slots. 326 observed team-games and 26 schedule-confirmed byes. All 3,260 expected field values are present. |

**How to interpret coverage.** ROP kept its original 209-player cohort. A missing source row leaves workload unknown. TTS used team-only mode for this release. Each cumulative team profile uses observations through its named week. Weeks 9–11 use November 29 source snapshots, so the release cannot establish what a pregame reader would have known. Source corrections remain open.

**What the private reviewers checked.** The November 7 ROP predecessor already covered Weeks 1–8. Reviewers compared all 1,672 earlier entries to that release, checked the new counts and team-share denominators, and reproduced 447 new semantic output files and three combined index files byte-for-byte. For TTS, they compared the repaired baseline to all 160 original team-week slots and cumulative profiles, checked the ten fields against raw team statistics, and reproduced all 13 output files byte-for-byte. A separate reader retrieved the delivered archive and verified all 784 entries in its manifest. Both independent output reviews recorded zero material findings.

**Historical limitation.** The original Week 7 Data code revision was unavailable. Reviewers verified the retained candidate against its recorded SHA-256. Reconstruction matched the football data, with two original commit labels outside that comparison.

| Private artifact | SHA-256 |
| --- | --- |
| Delivered archive | `706a4ae5a8fdd9f98f40a5dea00565849ff07efeb5cc396ca3655112f4a71641` |
| Through-Week-11 ROP catalogue | `6aa2b6fc41afbfe422878c198481635f0388a06b8124af969eae173bfde4ccd3` |
| Through-Week-11 team profiles | `734066431d783a1a79b93dbfcb2c8d795a6099ff307b57046b54d412cda5de9f` |

The public producer history includes the October private ROP delivery, the proposed ROP adapter patch and the repaired TTS baseline source. Hosted connector access remains governed by its own acceptance record. [Original ROP delivery](https://github.com/Prometheus-Frameworks/TIBER-Ops/issues/95#issuecomment-6157262521) · [ROP adapter review](https://github.com/Prometheus-Frameworks/Role-and-opportunity-model/pull/33) · [TTS baseline repair](https://github.com/Prometheus-Frameworks/TIBER-Teamstate/pull/98) · [Hosted connector scope](https://github.com/Prometheus-Frameworks/TIBER-Fantasy/issues/430#issuecomment-6455996061)
