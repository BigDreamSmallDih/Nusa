import { Router, type Request } from 'express';
import { uid } from '../middleware/auth';
import { messagingLimiter } from '../middleware/rate-limit';
import { listQuerySchema, sendBodySchema } from './messages.schemas';
import { listMessages, sendMessage } from './messages.service';

/** Mounted at /conversations/:id/messages (mergeParams exposes :id). */
export const messagesRouter = Router({ mergeParams: true });

// Express cannot infer params inherited through mergeParams, so read :id explicitly.
const conversationId = (req: Request): string => String((req.params as Record<string, string | undefined>).id);

messagesRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  res.json(await listMessages(uid(req), conversationId(req), query));
});

// REST fallback for sending; the primary path is the Socket.IO "message:send" event.
messagesRouter.post('/', messagingLimiter, async (req, res) => {
  const input = sendBodySchema.parse(req.body);
  const message = await sendMessage({ ...input, senderId: uid(req), conversationId: conversationId(req) });
  res.status(201).json(message);
});
