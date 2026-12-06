import { Router } from 'express';
import { z } from 'zod';
import { ACTIVITY_TEXT_MAX, ACTIVITY_TYPES, DISPLAY_NAME_MAX } from '@nusa/shared';
import { badRequest } from '../lib/errors';
import { uid } from '../middleware/auth';
import { findCodeLimiter, messagingLimiter, searchLimiter } from '../middleware/rate-limit';
import { sendAttachment, upload } from '../media/media.routes';
import type { Storage } from '../media/storage';
import { isWellFormedUsername } from '../lib/username';
import {
  clearActivity,
  createFindCode,
  getActiveFindCode,
  getAvatarAttachment,
  getMe,
  getProfile,
  getPublicKey,
  redeemFindCode,
  searchUsers,
  setActivity,
  setAvatar,
  setPublicKey,
  updateMe,
} from './users.service';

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
    discoverable: z.boolean(),
    showActivity: z.boolean(),
  })
  .partial()
  .strict();

const searchSchema = z.object({ q: z.string().max(64).default('') });
const activitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES),
  text: z.string().trim().min(1, 'Describe what you are doing').max(ACTIVITY_TEXT_MAX),
});
const redeemSchema = z.object({ code: z.string().max(16) });
// 32-byte X25519 public key, base64 encoded (44 characters with padding).
const keySchema = z.object({ publicKey: z.string().regex(/^[A-Za-z0-9+/]{43}=$/, 'Invalid public key') });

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

  router.put('/me/activity', async (req, res) => {
    const { type, text } = activitySchema.parse(req.body);
    res.json(await setActivity(uid(req), type, text));
  });

  router.delete('/me/activity', async (req, res) => {
    res.json(await clearActivity(uid(req)));
  });

  router.get('/me/find-code', async (req, res) => {
    res.json(await getActiveFindCode(uid(req)));
  });

  router.post('/me/find-code', findCodeLimiter, async (req, res) => {
    res.status(201).json(await createFindCode(uid(req)));
  });

  router.post('/find-code/redeem', findCodeLimiter, async (req, res) => {
    const { code } = redeemSchema.parse(req.body);
    res.json(await redeemFindCode(uid(req), code));
  });

  router.put('/me/key', async (req, res) => {
    const { publicKey } = keySchema.parse(req.body);
    await setPublicKey(uid(req), publicKey);
    res.status(204).end();
  });

  router.get('/:id/key', async (req, res) => {
    res.json({ publicKey: await getPublicKey(String(req.params.id)) });
  });

  router.get('/:id/profile', async (req, res) => {
    res.json(await getProfile(uid(req), String(req.params.id)));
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
