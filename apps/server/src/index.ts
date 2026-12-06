import http from 'node:http';
import { createGoogleVerifier } from './auth/google';
import { createApp } from './app';
import { ensureOfficialChannel } from './channels/channels.service';
import { config } from './config';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { attachSocketServer } from './sockets/socket';

async function main() {
  await ensureOfficialChannel();
  const app = createApp({ googleVerifier: createGoogleVerifier(config.googleClientIds) });
  const server = http.createServer(app);
  const io = attachSocketServer(server);

  if (config.allowDevLogin) logger.warn('ALLOW_DEV_LOGIN is enabled: Google verification can be bypassed (development only)');
  if (config.googleClientIds.length === 0) logger.warn('GOOGLE_CLIENT_IDS is empty: Google sign-in will be rejected');

  server.listen(config.PORT, '0.0.0.0', () => {
  logger.info({ port: config.PORT, host: '0.0.0.0' }, 'NUSA server listening');
});

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'shutting down');
    io.close(() => {
      server.close(() => {
        prisma.$disconnect().finally(() => process.exit(0));
      });
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
