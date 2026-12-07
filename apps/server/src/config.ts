import 'dotenv/config';
import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).default(30),
    GOOGLE_CLIENT_IDS: z.string().default(''),
    /** Comma-separated Google account emails that get the blue check and may use reserved usernames. */
    OFFICIAL_EMAILS: z.string().default(''),
    /** Optional TURN relay for calls that cannot connect directly (comma-separated turn:/turns: URLs). */
    TURN_URLS: z.string().default(''),
    TURN_USERNAME: z.string().default(''),
    TURN_CREDENTIAL: z.string().default(''),
    ALLOW_DEV_LOGIN: z.enum(['true', 'false']).default('false'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    STORAGE_DRIVER: z.enum(['local']).default('local'),
    STORAGE_DIR: z.string().default('./storage'),
    EXPO_ACCESS_TOKEN: z.string().optional(),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.ALLOW_DEV_LOGIN === 'true') {
        ctx.addIssue({ code: 'custom', path: ['ALLOW_DEV_LOGIN'], message: 'Dev login must be disabled in production' });
      }
      if (!env.GOOGLE_CLIENT_IDS.trim()) {
        ctx.addIssue({ code: 'custom', path: ['GOOGLE_CLIENT_IDS'], message: 'Required in production' });
      }
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:', JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

const env = parsed.data;

export const config = {
  ...env,
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  allowDevLogin: env.ALLOW_DEV_LOGIN === 'true' && env.NODE_ENV !== 'production',
  turnUrls: env.TURN_URLS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  googleClientIds: env.GOOGLE_CLIENT_IDS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  officialEmails: Array.from(
    new Set([
      'nusamessenger@gmail.com',
      ...env.OFFICIAL_EMAILS.split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ]),
  ),
};
