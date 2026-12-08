import express from 'express';
import request from 'supertest';
import { db } from '../../infra/db';
import { powerHealthHandler } from '../powerHealthRoute';

jest.mock('../../infra/db', () => ({ db: { execute: jest.fn() } }));

const app = express();
app.get('/api/power/health', powerHealthHandler);
const execute = jest.mocked(db.execute);

describe('GET /api/power/health', () => {
  test('reads PostgreSQL aggregate rows and returns numeric counts', async () => {
    const lastUpdate = '2026-12-01 05:00:00';
    const selectResult = { command: 'SELECT', rowCount: 1, oid: 0, fields: [] };
    execute
      .mockResolvedValueOnce({
        ...selectResult,
        rows: [{ total_players: '17', seasons: '2', last_update: lastUpdate }],
      })
      .mockResolvedValueOnce({
        ...selectResult,
        rows: [{ total_ranks: '11', ranking_types: '3' }],
      });

    const response = await request(app).get('/api/power/health').expect(200);
    expect(response.body.stats).toEqual({
      total_players: 17,
      seasons: 2,
      total_ranks: 11,
      ranking_types: 3,
      last_update: lastUpdate,
    });
  });
});
