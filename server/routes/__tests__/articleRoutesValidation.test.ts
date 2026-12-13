import express from 'express';
import request from 'supertest';
import { z as z3 } from 'zod';
import { z as z4 } from 'zod/v4';

// drizzle-zod 0.7 builds Zod 3 schemas; drizzle-zod 0.8 builds them with `zod/v4`.
// Invalid article data must return the same 400 response with either one.
const mockSchemas = {
  zod3: z3.object({ title: z3.string() }),
  zod4: z4.object({ title: z4.string() }),
};
let mockActiveSchema: { parse: (data: unknown) => unknown; partial: () => { parse: (data: unknown) => unknown } } =
  mockSchemas.zod3;

jest.mock('../../../shared/schema', () => ({
  articles: {},
  get insertArticleSchema() {
    return mockActiveSchema;
  },
}));

jest.mock('../../infra/db', () => ({
  db: {
    insert: jest.fn(() => {
      throw new Error('database should not be reached for invalid input');
    }),
    update: jest.fn(() => {
      throw new Error('database should not be reached for invalid input');
    }),
  },
}));

import articleRoutes from '../articleRoutes';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/articles', articleRoutes);
  return app;
}

describe('article routes validation errors', () => {
  beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  for (const version of ['zod3', 'zod4'] as const) {
    describe(`with a ${version} insert schema`, () => {
      beforeEach(() => {
        mockActiveSchema = mockSchemas[version];
      });

      it('returns 400 with issue details for an invalid create request', async () => {
        const res = await request(buildApp()).post('/api/articles').send({ title: 42 });

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.error).toBe('Invalid article data');
        expect(Array.isArray(res.body.details)).toBe(true);
        expect(res.body.details[0].path).toEqual(['title']);
      });

      it('returns 400 with issue details for an invalid update request', async () => {
        const res = await request(buildApp()).put('/api/articles/1').send({ title: 42 });

        expect(res.status).toBe(400);
        expect(res.body.error).toBe('Invalid article data');
        expect(Array.isArray(res.body.details)).toBe(true);
        expect(res.body.details[0].path).toEqual(['title']);
      });
    });
  }
});
