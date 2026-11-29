import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAuthLimiter } from '../../src/middleware/rate-limit';

describe('auth rate limiting', () => {
  it('returns 429 with a structured error once the limit is exceeded', async () => {
    const app = express();
    app.use(createAuthLimiter(2));
    app.post('/auth/google', (_req, res) => {
      res.json({ ok: true });
    });

    await request(app).post('/auth/google').expect(200);
    await request(app).post('/auth/google').expect(200);
    const blocked = await request(app).post('/auth/google').expect(429);
    expect(blocked.body.error.code).toBe('rate_limited');
  });
});
