import { Router } from 'express';
import { z } from 'zod';
import { GROUP_TITLE_MAX, MAX_GROUP_MEMBERS } from '@nusa/shared';
import { uid } from '../middleware/auth';
import { messagesRouter } from '../messages/messages.routes';
import { markRead } from '../messages/messages.service';
import {
  addMembers,
  createGroup,
  getConversation,
  getOrCreateDirect,
  listConversations,
  removeMember,
  renameGroup,
} from './chats.service';

const idList = z.array(z.string().min(1).max(64)).min(1).max(MAX_GROUP_MEMBERS);
const titleSchema = z.string().trim().min(1).max(GROUP_TITLE_MAX);

const directSchema = z.object({ userId: z.string().min(1).max(64) });
const groupSchema = z.object({ title: titleSchema, memberIds: idList });
const addMembersSchema = z.object({ userIds: idList });
const renameSchema = z.object({ title: titleSchema });

export const chatsRouter = Router();

chatsRouter.get('/', async (req, res) => {
  res.json(await listConversations(uid(req)));
});

chatsRouter.post('/direct', async (req, res) => {
  const { userId } = directSchema.parse(req.body);
  res.json(await getOrCreateDirect(uid(req), userId));
});

chatsRouter.post('/group', async (req, res) => {
  const { title, memberIds } = groupSchema.parse(req.body);
  res.status(201).json(await createGroup(uid(req), title, memberIds));
});

chatsRouter.get('/:id', async (req, res) => {
  res.json(await getConversation(uid(req), String(req.params.id)));
});

chatsRouter.patch('/:id', async (req, res) => {
  const { title } = renameSchema.parse(req.body);
  res.json(await renameGroup(uid(req), String(req.params.id), title));
});

chatsRouter.post('/:id/members', async (req, res) => {
  const { userIds } = addMembersSchema.parse(req.body);
  res.json(await addMembers(uid(req), String(req.params.id), userIds));
});

chatsRouter.delete('/:id/members/:userId', async (req, res) => {
  await removeMember(uid(req), String(req.params.id), String(req.params.userId));
  res.status(204).end();
});

chatsRouter.post('/:id/read', async (req, res) => {
  await markRead(uid(req), String(req.params.id));
  res.status(204).end();
});

chatsRouter.use('/:id/messages', messagesRouter);
