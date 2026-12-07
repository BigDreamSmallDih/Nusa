import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { ZodError, z } from 'zod';
import { SocketEvents, type TypingUpdatePayload } from '@nusa/shared';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { TokenBucket } from '../lib/rate-bucket';
import { verifyAccessToken } from '../lib/tokens';
import { conversationIdSchema, socketSendSchema } from '../messages/messages.schemas';
import { markAllDelivered, markRead, requireMember, sendMessage } from '../messages/messages.service';
import { acceptCall, endCall, inviteCall, onUserConnected, onUserDisconnected, rejectCall, relaySignal } from '../calls/calls.service';
import { hub } from './hub';

type Ack = (response: unknown) => void;

function ackError(err: unknown) {
  if (err instanceof ZodError) return { code: 'validation_error', message: 'Invalid payload' };
  if (err instanceof AppError) return { code: err.code, message: err.message };
  logger.error({ err }, 'socket handler error');
  return { code: 'internal_error', message: 'Something went wrong' };
}

/** Runs a handler and reports the result through the client's acknowledgement callback. */
async function respond<T>(ack: unknown, fn: () => Promise<T>): Promise<void> {
  try {
    const data = await fn();
    if (typeof ack === 'function') (ack as Ack)({ ok: true, data });
  } catch (err) {
    if (typeof ack === 'function') (ack as Ack)({ ok: false, error: ackError(err) });
  }
}

export function attachSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    maxHttpBufferSize: 64 * 1024,
    // Native mobile clients do not need CORS; browsers are not supported origins.
    cors: { origin: false },
  });
  hub.attach(io);

  // Every connection must present a valid access token.
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string') throw new Error('missing token');
      socket.data.userId = verifyAccessToken(token);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string;
    const sendBucket = new TokenBucket(10, 2);
    const typingBucket = new TokenBucket(5, 2);

    socket.join(`user:${userId}`);
    hub.userConnected(userId);
    onUserConnected(userId);
    markAllDelivered(userId).catch((err) => logger.warn({ err }, 'markAllDelivered failed'));

    socket.on(SocketEvents.SendMessage, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => {
        if (!sendBucket.take()) throw new AppError(429, 'rate_limited', 'You are sending messages too fast');
        const input = socketSendSchema.parse(payload);
        return sendMessage({ ...input, senderId: userId });
      });
    });

    socket.on(SocketEvents.MarkRead, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => {
        const { conversationId } = conversationIdSchema.parse(payload);
        await markRead(userId, conversationId);
        return null;
      });
    });

    socket.on(SocketEvents.Typing, (payload: unknown) => {
      if (!typingBucket.take()) return;
      void (async () => {
        try {
          const { conversationId } = conversationIdSchema.parse(payload);
          await requireMember(userId, conversationId);
          const members = await prisma.conversationMember.findMany({
            where: { conversationId, userId: { not: userId } },
            select: { userId: true },
          });
          const update: TypingUpdatePayload = { conversationId, userId };
          hub.emitToUsers(members.map((m) => m.userId), SocketEvents.TypingUpdate, update);
        } catch {
          // Typing indicators are best effort.
        }
      })();
    });

    // ---- voice calls -----------------------------------------------------------
    const callBucket = new TokenBucket(5, 0.2);
    const signalBucket = new TokenBucket(60, 30);
    const callIdSchema = z.object({ callId: z.string().min(1).max(64) });

    socket.on(SocketEvents.CallInvite, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => {
        if (!callBucket.take()) throw new AppError(429, 'rate_limited', 'You are calling too often');
        const { userId: calleeId } = z.object({ userId: z.string().min(1).max(64) }).parse(payload);
        return inviteCall(userId, calleeId);
      });
    });
    socket.on(SocketEvents.CallAccept, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => acceptCall(userId, callIdSchema.parse(payload).callId));
    });
    socket.on(SocketEvents.CallReject, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => rejectCall(userId, callIdSchema.parse(payload).callId));
    });
    socket.on(SocketEvents.CallEnd, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => endCall(userId, callIdSchema.parse(payload).callId));
    });
    socket.on(SocketEvents.CallSignal, (payload: unknown, ack?: unknown) => {
      void respond(ack, async () => {
        if (!signalBucket.take()) throw new AppError(429, 'rate_limited', 'Too many call signals');
        const { callId, data } = z.object({ callId: z.string().min(1).max(64), data: z.unknown() }).parse(payload);
        relaySignal(userId, callId, data);
        return null;
      });
    });

    socket.on('disconnect', () => {
      hub.userDisconnected(userId);
      onUserDisconnected(userId);
    });
  });

  return io;
}
