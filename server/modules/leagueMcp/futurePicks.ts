import { z } from 'zod';
import { leagueSeason, sleeperId } from '../../../shared/teamLeagues';
import { createRequestSources, observe } from '../draftReview/sourceObservations';
import { findTeamLeagueRosters } from '../draftReview/teamLeagues';
import type { PersonalProfile, PersonalSources } from './personalContext';

export const FUTURE_PICKS_TOOL = 'tiber_get_future_picks' as const;
const roster = z.number().int().min(1).max(64);
export const futurePicksInput = z.object({
  leagueId: sleeperId, season: leagueSeason, rosterId: roster.optional(),
}).strict();
type Input = z.input<typeof futurePicksInput>;

const traded = z.object({
  season: leagueSeason, round: z.number().int().min(1).max(64),
  roster_id: roster, owner_id: roster, previous_owner_id: roster.nullish(),
  league_id: sleeperId.optional(),
});
const snapshot = z.array(traded).max(8192);
type Trade = z.infer<typeof traded>;
const supplementalRounds = z.number().int().min(1).max(10);
const unavailable = (reason: string) => ({ status: 'unavailable' as const, reason });

/** Use the current owner of each original pick, never the last transferor.
 * Unreported originals are conditional estimates, kept out of the observed lists. */
function inventory(year: string, rosterId: number, trades: Trade[], rounds: number | null) {
  const rows = trades.filter(t => t.season === year)
    .sort((a, b) => a.round - b.round || a.roster_id - b.roster_id);
  const origins = new Set<number>();
  const held = [], sent = [];
  for (const row of rows) {
    if (row.roster_id === rosterId) origins.add(row.round);
    const pick = { round: row.round, originalRosterId: row.roster_id, currentRosterId: row.owner_id };
    if (row.owner_id === rosterId) {
      held.push({ ...pick, kind: row.roster_id === rosterId ? 'own' : 'acquired' });
    } else if (row.roster_id === rosterId) {
      sent.push(pick);
    }
  }
  // A mismatch anywhere in this year's ledger invalidates that year's round assumption.
  const infer = rounds !== null && !rows.some(row => row.round > rounds);
  return {
    year, observedHeld: held, observedOwnTradedAway: sent,
    inferredOwnRounds: infer ? Array.from({ length: rounds }, (_, i) => i + 1).filter(n => !origins.has(n)) : null,
    inferenceBasis: infer ? 'league_draft_rounds_if_unchanged' : 'unknown_rounds',
  };
}

export function createFuturePicksReader(profile: PersonalProfile, sources: PersonalSources) {
  return async (raw: Input) => {
    const input = futurePicksInput.safeParse(raw);
    if (!input.success) return unavailable('invalid_input');
    if (!sources.getTradedPicks) return unavailable('source_unavailable');
    const { leagueId, season } = input.data;
    const scoped = createRequestSources(sources, leagueId);
    try {
      const membership = await findTeamLeagueRosters(profile.userId, leagueId, season, scoped);
      const rosterId = input.data.rosterId ?? (membership.rosters.length === 1 ? membership.rosters[0].rosterId : null);
      const selected = membership.rosters.find(r => r.rosterId === rosterId);
      if (!selected || !rosterId) return {
        ...unavailable('roster_selection_required'), rosterIds: membership.rosters.map(r => r.rosterId),
      };

      // Both reads reuse the exact observations validated for membership.
      const league = await scoped.getLeague(leagueId);
      if (league.settings?.type !== 2) return unavailable('dynasty_league_required');
      const ids = new Set((await scoped.getLeagueRosters(leagueId)).map(r => r.roster_id));
      const observed = await observe(() => sources.getTradedPicks!(leagueId));
      const parsed = snapshot.safeParse(observed.value);
      if (!parsed.success) return unavailable('invalid_pick_snapshot');

      // A renewal can have multiple supplemental drafts. Keep same-season
      // transfers out of future holdings because a prior draft may have spent them.
      const previous = (league as { previous_league_id?: unknown }).previous_league_id;
      const renewed = typeof previous === 'string' && /^[1-9]\d{0,31}$/.test(previous) && previous !== leagueId;
      const pendingRenewal = league.status === 'pre_draft' && renewed;
      const postDraft = ['in_season', 'post_season', 'complete'].includes(league.status ?? '');
      const start = Number(season) + 1;
      const end = Number(season) + (postDraft ? 3 : 2);
      const years = Array.from({ length: end - start + 1 }, (_, i) => String(start + i));
      const seen = new Set<string>();
      const trades: Trade[] = [];
      for (const row of parsed.data) {
        if (row.league_id !== undefined && row.league_id !== leagueId) return unavailable('invalid_pick_snapshot');
        if (Number(row.season) < start && !(pendingRenewal && row.season === season)) continue;
        if (Number(row.season) > end || !ids.has(row.roster_id) || !ids.has(row.owner_id)) {
          return unavailable('invalid_pick_snapshot');
        }
        const key = [row.season, row.round, row.roster_id].join('/');
        if (seen.has(key)) return unavailable('ambiguous_pick_snapshot');
        seen.add(key);
        trades.push(row);
      }
      const setting = supplementalRounds.safeParse(league.settings.draft_rounds);
      const rounds = setting.success && (postDraft || pendingRenewal) ? setting.data : null;
      const renewal = pendingRenewal ? inventory(season, rosterId, trades, null) : null;
      return {
        status: 'available', schemaVersion: 'tiber_future_picks_v1',
        leagueId, season, rosterId, membership: selected.relationship, accountControlVerified: false,
        leagueStatus: league.status ?? null,
        sameSeasonTransfers: renewal ? {
          year: season, unspent: null, reason: 'draft_history_not_verified',
          reportedToRoster: renewal.observedHeld, reportedAwayFromRoster: renewal.observedOwnTradedAway,
        } : null,
        assumedRounds: rounds, inventoryComplete: false,
        seasons: years.map(year => inventory(year, rosterId, trades, rounds)),
        observations: {
          ...membership.observations, tradedPicksReceivedAt: observed.receivedAt,
          sourceUrls: [...membership.observations.sourceUrls, 'https://api.sleeper.app/v1/league/' + leagueId + '/traded_picks'],
        },
        limitations: [
          'Only traded picks are observed. Inferred original rounds assume one unchanged supplemental draft. Null means unknown.',
          'Same-season transfers may already be spent in an earlier supplemental draft. Exclude them from future holdings.',
          'Use the latest league ID after renewal. Reads are separate and describe the selected league season only.',
          'No draft order, exact slots, trade eligibility, transaction history or off-platform adjustments are verified.',
        ],
      };
    } catch {
      return unavailable('source_unavailable');
    }
  };
}
