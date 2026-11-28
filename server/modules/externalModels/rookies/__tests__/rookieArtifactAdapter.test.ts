import { mapRookieArtifactToFantasySurface } from '../rookieArtifactAdapter';
import { RookieIntegrationError } from '../types';

describe('rookie artifact adapter', () => {
  it('maps promoted rookie artifact rows into fantasy surface rows', () => {
    const mapped = mapRookieArtifactToFantasySurface(
      {
        meta: {
          season: 2026,
          model_name: 'Rookie Alpha',
          model_version: 'v2.1',
          promoted_at: '2026-03-25T00:00:00.000Z',
        },
        players: [
          {
            name: 'Test Rookie',
            pos: 'WR',
            school: 'State U',
            tiber_rookie_alpha: 84.6,
            tiber_ras_v2: 9.11,
            production_score: 72.4,
            talent_score: 88,
            consensus_delta: 6.5,
            profile_summary: 'Explosive separator',
            rookie_tier: 'T1',
            rookie_rank: 3,
          },
        ],
      },
      '/tmp/promoted_rookie.json',
    );

    expect(mapped.season).toBe(2026);
    expect(mapped.model.name).toBe('Rookie Alpha');
    expect(mapped.players[0]).toEqual(
      expect.objectContaining({
        player_name: 'Test Rookie',
        position: 'WR',
        rookie_alpha: 85,
        rookie_tier: 'T1',
        rookie_rank: 3,
        tiber_ras_v2: 9.11,
        profile_summary: 'Explosive separator',
        talent_score: 88,
        consensus_delta: 6.5,
      }),
    );
  });

  it('maps tier from alternative field name', () => {
    const mapped = mapRookieArtifactToFantasySurface(
      {
        meta: { season: 2026 },
        players: [
          { name: 'Alt Tier Rookie', pos: 'RB', tier: 'T2', rank: 5 },
        ],
      },
      '/tmp/alt.json',
    );

    expect(mapped.players[0]).toEqual(
      expect.objectContaining({
        player_name: 'Alt Tier Rookie',
        rookie_tier: 'T2',
        rookie_rank: 5,
      }),
    );
  });

  it('preserves independent Fantasy fields on a row enriched with producer scores', () => {
    const board = mapRookieArtifactToFantasySurface({
      season: 2026,
      players: [{
        name: 'Enriched Rookie',
        pos: 'WR',
        playerId: 'wr-enriched',
        summary: 'Scouting note',
        tiber_ras_v1: 8.25,
        tier: 'T2',
        school: 'Legacy school',
        context: { school: 'Producer school' },
        rank: 12,
        rookie_alpha_rank: 5,
        tiber_rookie_alpha: 88,
        talent_score: 74,
        market_delta: 10,
        scores: {
          rookie_alpha_0_100: 67.6259,
          production_0_100: 0,
          consensus_delta_positional: null,
          ras_0_100: 61,
          evidence_tier: 'consensus_aligned',
        },
      }],
    }, '/tmp/enriched.json');

    expect(board.players[0]).toMatchObject({
      player_name: 'Enriched Rookie', position: 'WR', player_id: 'wr-enriched',
      profile_summary: 'Scouting note', tiber_ras_v1: 8.25, rookie_tier: 'T2',
      school: 'Producer school', rookie_rank: 5, rookie_alpha: 67.6259,
      production_score: 0, talent_score: 74, consensus_delta: null,
    });
  });

  it('fails when artifact contract is missing season or rows', () => {
    expect(() => mapRookieArtifactToFantasySurface({ meta: {}, players: [] }, '/tmp/bad.json')).toThrow(RookieIntegrationError);
  });

  it('maps nested promoted score/tier fields from producer score objects', () => {
    const mapped = mapRookieArtifactToFantasySurface(
      {
        meta: { season: 2026, model_name: 'Rookie Alpha Nested' },
        board: {
          players: [
            {
              playerName: 'Nested Rookie',
              position: 'RB',
              scores: {
                rookieAlpha: 77.8,
                rookieTier: 'T2',
                rank: 12,
                components: {
                  athleticismScore: 89,
                  productionScore: 68.4,
                  draftCapitalScore: 78,
                },
              },
            },
          ],
        },
      },
      '/tmp/promoted_nested_rookie.json',
    );

    expect(mapped.players[0]).toEqual(
      expect.objectContaining({
        player_name: 'Nested Rookie',
        position: 'RB',
        rookie_alpha: 78,
        rookie_tier: 'T2',
        rookie_rank: 12,
        athleticism_score: 89,
        production_score: 68.4,
        draft_capital_score: 78,
      }),
    );
  });
});
