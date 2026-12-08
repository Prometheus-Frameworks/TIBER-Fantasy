import { sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { db } from '../infra/db';

export async function powerHealthHandler(_req: Request, res: Response) {
  try {
    const playerStats = await db.execute<{
      total_players: string;
      seasons: string;
      last_update: string | null;
    }>(sql`
      SELECT COUNT(*) AS total_players, COUNT(DISTINCT season) AS seasons,
             MAX(last_update) AS last_update
      FROM player_week_facts
    `);
    const rankStats = await db.execute<{ total_ranks: string; ranking_types: string }>(sql`
      SELECT COUNT(*) AS total_ranks, COUNT(DISTINCT ranking_type) AS ranking_types
      FROM power_ranks
    `);

    const player = playerStats.rows[0];
    const rank = rankStats.rows[0];
    res.json({
      status: 'healthy',
      service: 'otc_power_database',
      data_source: 'live_database',
      stats: {
        total_players: Number(player.total_players),
        total_ranks: Number(rank.total_ranks),
        seasons: Number(player.seasons),
        ranking_types: Number(rank.ranking_types),
        last_update: player.last_update ?? undefined,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Power rankings health error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: 'Database connection failed',
      timestamp: new Date().toISOString(),
    });
  }
}
