import type { Request } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config';

const handler = {
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'rate_limited', message: 'Too many requests, slow down' } },
} as const;

/** Strict limit for the unauthenticated auth endpoints (brute force / token guessing). */
export const createAuthLimiter = (limit: number) => rateLimit({ ...handler, windowMs: 10 * 60 * 1000, limit });

// The integration suite signs in dozens of users from one IP, so the production limit is lifted there.
// The limiter itself is covered by test/unit/rate-limit.test.ts.
export const authLimiter = createAuthLimiter(config.isTest ? 100_000 : 30);

/** General limit for authenticated API traffic, keyed per user when known. */
export const apiLimiter = rateLimit({
  ...handler,
  windowMs: 60 * 1000,
  limit: 300,
  keyGenerator: (req: Request) => req.userId ?? req.ip ?? 'unknown',
});

/** Sending messages and uploading files. */
export const messagingLimiter = rateLimit({
  ...handler,
  windowMs: 60 * 1000,
  limit: 90,
  keyGenerator: (req: Request) => req.userId ?? req.ip ?? 'unknown',
});

/** User search is enumerable, so keep it tighter. */
export const searchLimiter = rateLimit({
  ...handler,
  windowMs: 60 * 1000,
  limit: 40,
  keyGenerator: (req: Request) => req.userId ?? req.ip ?? 'unknown',
});

/** Guessing one-time find codes is a brute-force target, so keep it very tight. */
export const findCodeLimiter = rateLimit({
  ...handler,
  windowMs: 60 * 1000,
  limit: config.isTest ? 100_000 : 10,
  keyGenerator: (req: Request) => req.userId ?? req.ip ?? 'unknown',
});
