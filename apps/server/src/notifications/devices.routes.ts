import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { uid } from '../middleware/auth';
import { EXPO_TOKEN_REGEX } from './notification.service';

const registerSchema = z.object({
  token: z.string().regex(EXPO_TOKEN_REGEX, 'Expected an Expo push token').max(255),
  platform: z.enum(['android', 'ios']).default('android'),
});

const removeSchema = z.object({ token: z.string().min(1).max(255) });

export const devicesRouter = Router();

// A device token belongs to whoever signed in last on that device.
devicesRouter.post('/', async (req, res) => {
  const { token, platform } = registerSchema.parse(req.body);
  await prisma.deviceToken.upsert({
    where: { token },
    create: { token, userId: uid(req), platform: platform === 'ios' ? 'IOS' : 'ANDROID' },
    update: { userId: uid(req), platform: platform === 'ios' ? 'IOS' : 'ANDROID' },
  });
  res.status(204).end();
});

devicesRouter.delete('/', async (req, res) => {
  const { token } = removeSchema.parse(req.body);
  await prisma.deviceToken.deleteMany({ where: { token, userId: uid(req) } });
  res.status(204).end();
});
