import path from 'path';
import { mapRookieArtifactToFantasySurface } from '../rookieArtifactAdapter';
import { RookieArtifactClient } from '../rookieArtifactClient';
import { findRookieAsset, RookieArtifactService } from '../rookieArtifactService';

// Exact projection of the identity, score, rank, school and model fields used below.
// Source: Prometheus-Frameworks/TIBER-Rookies@f82f28f7eae91ab6f19b381010fddbbe25c1924c,
// exports/promoted/rookie-alpha/2026_rookie_alpha_predraft_v0.json (ranks 1, 4, 5, 6, 31).
const client = new RookieArtifactClient({ artifactPath: path.join(__dirname, 'fixtures'), enabled: true });

describe('promoted Rookie Alpha consumer contract', () => {
  it('reads producer metadata, mapped scores and genuine missing values from the season file', async () => {
    const { payload, sourcePath } = await client.loadPromotedRookieArtifact(2026);
    const { model, players } = mapRookieArtifactToFantasySurface(payload, sourcePath);
    expect(model).toMatchObject({
      name: 'tiber-rookie-alpha',
      version: 'rookie-alpha-predraft-v0.5.0',
      generatedAt: '2026-06-14T13:05:39+00:00',
      promotedAt: null,
      freshness: { timestamp: '2026-06-14T13:05:39+00:00' },
    });
    expect(players.find(row => row.player_id === 'rb-jeremiyah-love')).toMatchObject({
      rookie_alpha: 77, rookie_rank: 1, rookie_tier: null, school: 'Notre Dame',
      athleticism_score: 50, production_score: 90, draft_capital_score: 95, talent_score: 72.5, consensus_delta: -2,
    });
    // Boston has producer RAS 56.4196 on a 0–100 scale. Neither Fantasy RAS is supplied.
    expect(players.find(row => row.player_id === 'wr-denzel-boston')).toMatchObject({
      rookie_alpha: 67.6259, athleticism_score: 56.4196, tiber_ras_v1: null, tiber_ras_v2: null,
    });
    // Mendoza has a raw delta of -15 and a market delta of -28, but a display cap of -10.
    expect(players.find(row => row.player_id === 'qb-fernando-mendoza')).toMatchObject({ consensus_delta: -10 });
    expect(players.find(row => row.player_id === 'rb-kaelon-black')).toMatchObject({
      consensus_delta: null, school: null,
    });
  });

  it('keeps model order for close scores and carries source ranks into Management', async () => {
    const service = new RookieArtifactService(client);
    // Integer rounding would tie both WRs at 68 and place Boston first alphabetically.
    const wrBoard = await service.getRookieBoard({ season: 2026, position: 'WR' });
    expect(wrBoard.players.map(row => [row.player_name, row.rookie_rank, row.rank])).toEqual([
      ['Jordyn Tyson', 4, 1], ['Denzel Boston', 5, 2],
    ]);
    const byName = await service.getRookieBoard({ season: 2026, position: 'WR', sortBy: 'player_name' });
    expect(byName.players.map(row => [row.player_name, row.rookie_rank, row.rank])).toEqual([
      ['Denzel Boston', 5, 1], ['Jordyn Tyson', 4, 2],
    ]);
    const lookup = await service.getRookieAssetLookup(2026);
    expect(findRookieAsset(lookup, { canonicalId: 'rb-jeremiyah-love' })).toMatchObject({
      alphaRank: 1, positionRank: 'RB1', rookieAlphaScore: 77, consensusDelta: -2,
    });
    expect(findRookieAsset(lookup, { name: 'Denzel Boston' })).toMatchObject({
      alphaRank: 5, positionRank: 'WR2',
    });
  });

  it('keeps an identity-only row unranked in Management and accepts a real legacy zero', async () => {
    const legacyClient = new RookieArtifactClient({ enabled: true });
    jest.spyOn(legacyClient, 'loadPromotedRookieArtifact').mockResolvedValue({
      payload: {
        meta: { season: 2026 },
        players: [
          { name: 'A Missing Score', pos: 'RB' },
          { name: 'Z Zero Score', pos: 'RB', tiber_rookie_alpha: 0 },
        ],
      },
      sourcePath: '/tmp/legacy-rookies.json',
    });
    const service = new RookieArtifactService(legacyClient);
    const board = await service.getRookieBoard({ season: 2026 });
    expect(board.players[1]).toMatchObject({
      player_name: 'A Missing Score', rank: 2, rookie_rank: null, rookie_tier: null, rookie_alpha: null,
    });
    const lookup = await service.getRookieAssetLookup(2026);
    expect(findRookieAsset(lookup, { name: 'A Missing Score' })).toMatchObject({
      alphaRank: null, positionRank: null, rookieAlphaScore: null,
    });
    expect(findRookieAsset(lookup, { name: 'Z Zero Score' })).toMatchObject({
      alphaRank: 1, positionRank: 'RB1', rookieAlphaScore: 0,
    });
  });

  it('does not assign a missing model rank from the display order of a partially ranked board', async () => {
    const mixedClient = new RookieArtifactClient({ enabled: true });
    jest.spyOn(mixedClient, 'loadPromotedRookieArtifact').mockResolvedValue({
      payload: {
        season: 2026,
        players: [
          { name: 'Score Only', pos: 'RB', tiber_rookie_alpha: 80 },
          { name: 'Explicit Rank', pos: 'RB', rookie_rank: 7 },
        ],
      },
      sourcePath: '/tmp/partially-ranked-rookies.json',
    });
    const lookup = await new RookieArtifactService(mixedClient).getRookieAssetLookup(2026);
    expect(findRookieAsset(lookup, { name: 'Explicit Rank' })).toMatchObject({
      alphaRank: 7, positionRank: 'RB1', rookieAlphaScore: null,
    });
    expect(findRookieAsset(lookup, { name: 'Score Only' })).toMatchObject({
      alphaRank: null, positionRank: null, rookieAlphaScore: 80,
    });
  });
});
