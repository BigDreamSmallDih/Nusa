import { Router } from 'express';
import { z } from 'zod';
import { DISPLAY_NAME_MAX } from '@nusa/shared';
import { badRequest } from '../lib/errors';
import { uid } from '../middleware/auth';
import { messagingLimiter, searchLimiter } from '../middleware/rate-limit';
import { sendAttachment, upload } from '../media/media.routes';
import type { Storage } from '../media/storage';
import { isWellFormedUsername } from '../lib/username';
import { getAvatarAttachment, getMe, searchUsers, setAvatar, updateMe } from './users.service';

const updateSchema = z
  .object({
    displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .refine(isWellFormedUsername, 'Username must be 3-24 characters: lowercase letters, digits and underscore, starting with a letter'),
    notifyMessages: z.boolean(),
    notifyPreview: z.boolean(),
    showReadReceipts: z.boolean(),
  })
  .partial()
  .strict();

const searchSchema = z.object({ q: z.string().max(64).default('') });

export function usersRouter(storage: Storage): Router {
  const router = Router();

  router.get('/me', async (req, res) => {
    res.json(await getMe(uid(req)));
  });

  router.patch('/me', async (req, res) => {
    res.json(await updateMe(uid(req), updateSchema.parse(req.body)));
  });

  router.post('/me/avatar', messagingLimiter, upload.single('file'), async (req, res) => {
    if (!req.file) throw badRequest('Missing "file" field');
    res.json(await setAvatar(storage, uid(req), req.file));
  });

  router.get('/search', searchLimiter, async (req, res) => {
    const { q } = searchSchema.parse(req.query);
    res.json(await searchUsers(uid(req), q));
  });

  router.get('/:id/avatar', async (req, res) => {
    sendAttachment(res, storage, await getAvatarAttachment(String(req.params.id)));
  });

  return router;
}
