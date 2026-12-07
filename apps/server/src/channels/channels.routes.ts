import { Router } from 'express';
import { z } from 'zod';
import { CHANNEL_DESCRIPTION_MAX, CHANNEL_NAME_MAX, CHANNEL_POST_MAX, USERNAME_REGEX } from '@nusa/shared';
import { uid } from '../middleware/auth';
import { messagingLimiter } from '../middleware/rate-limit';
import {
  createChannel,
  createPost,
  discoverChannels,
  followChannel,
  getChannel,
  listFollowed,
  listPosts,
  markChannelRead,
  unfollowChannel,
} from './channels.service';

const createSchema = z.object({
  handle: z.string().trim().toLowerCase().regex(USERNAME_REGEX, 'Handle must be 3-24 characters: lowercase letters, digits and underscore'),
  name: z.string().trim().min(1).max(CHANNEL_NAME_MAX),
  description: z.string().trim().max(CHANNEL_DESCRIPTION_MAX).default(''),
});
const postSchema = z.object({ body: z.string().trim().min(1, 'Write something to post').max(CHANNEL_POST_MAX) });
const postsQuery = z.object({
  before: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const channelsRouter = Router();

channelsRouter.get('/', async (req, res) => {
  res.json(await listFollowed(uid(req)));
});

channelsRouter.get('/discover', async (req, res) => {
  res.json(await discoverChannels(uid(req)));
});

channelsRouter.post('/', async (req, res) => {
  res.status(201).json(await createChannel(uid(req), createSchema.parse(req.body)));
});

channelsRouter.get('/:id', async (req, res) => {
  res.json(await getChannel(uid(req), String(req.params.id)));
});

channelsRouter.put('/:id/follow', async (req, res) => {
  res.json(await followChannel(uid(req), String(req.params.id)));
});

channelsRouter.delete('/:id/follow', async (req, res) => {
  res.json(await unfollowChannel(uid(req), String(req.params.id)));
});

channelsRouter.get('/:id/posts', async (req, res) => {
  const { before, limit } = postsQuery.parse(req.query);
  res.json(await listPosts(String(req.params.id), before, limit));
});

channelsRouter.post('/:id/posts', messagingLimiter, async (req, res) => {
  const { body } = postSchema.parse(req.body);
  res.status(201).json(await createPost(uid(req), String(req.params.id), body));
});

channelsRouter.post('/:id/read', async (req, res) => {
  await markChannelRead(uid(req), String(req.params.id));
  res.status(204).end();
});
