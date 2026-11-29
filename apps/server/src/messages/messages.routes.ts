import { Router } from 'express';
import { uid } from '../middleware/auth';
import { messagingLimiter } from '../middleware/rate-limit';
import { listQuerySchema, sendBodySchema } from './messages.schemas';
import { listMessages, sendMessage } from './messages.service';

/** Mounted at /conversations/:id/messages (mergeParams exposes :id). */
export const messagesRouter = Router({ mergeParams: true });

messagesRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  res.json(await listMessages(uid(req), String(req.params.id), query));
});

// REST fallback for sending; the primary path is the Socket.IO "message:send" event.
messagesRouter.post('/', messagingLimiter, async (req, res) => {
  const input = sendBodySchema.parse(req.body);
  const message = await sendMessage({ ...input, senderId: uid(req), conversationId: String(req.params.id) });
  res.status(201).json(message);
});
