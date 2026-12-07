import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { authRouter } from './auth/auth.routes';
import type { GoogleVerifier } from './auth/google';
import { channelsRouter } from './channels/channels.routes';
import { callsRouter } from './calls/calls.routes';
import { chatsRouter } from './chats/chats.routes';
import { config } from './config';
import { logger } from './lib/logger';
import { mediaRouter } from './media/media.routes';
import { createStorage, type Storage } from './media/storage';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { apiLimiter, authLimiter } from './middleware/rate-limit';
import { devicesRouter } from './notifications/devices.routes';
import { usersRouter } from './users/users.routes';

export interface AppDeps {
  googleVerifier: GoogleVerifier;
  storage?: Storage;
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  const storage = deps.storage ?? createStorage();

  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(helmet());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Unauthenticated: strict rate limit.
  app.use('/auth', authLimiter, authRouter(deps.googleVerifier));

  // Everything below requires a valid access token.
  app.use(requireAuth, apiLimiter);
  app.use('/users', usersRouter(storage));
  app.use('/conversations', chatsRouter);
  app.use('/channels', channelsRouter);
  app.use('/calls', callsRouter);
  app.use('/media', mediaRouter(storage));
  app.use('/devices', devicesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
