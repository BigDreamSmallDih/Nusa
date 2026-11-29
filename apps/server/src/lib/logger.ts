import pino from 'pino';
import { config } from '../config';

export const logger = pino({
  level: config.isTest ? 'silent' : config.LOG_LEVEL,
  base: { service: 'nusa-server' },
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'refreshToken', 'idToken', 'accessToken'],
    censor: '[redacted]',
  },
});
