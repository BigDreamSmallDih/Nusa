import { Prisma } from '@prisma/client';
import {
  isEncryptedBody,
  MAX_ENCRYPTED_MESSAGE_LENGTH,
  MAX_MESSAGE_LENGTH,
  SocketEvents,
  type MessageDTO,
  type Page,
  type ReceiptUpdatePayload,
} from '@nusa/shared';
import { messageInclude, toMessageDTO, type MemberReceipt, type MessageWithRelations } from '../lib/dto';
import { badRequest, conflict, notFound } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { notifyNewMessage } from '../notifications/notification.service';
import { hub } from '../sockets/hub';

type FullMessage = MessageWithRelations;

/** Authorization primitive: users may only touch conversations they are a member of. */
export async function requireMember(userId: string, conversationId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  // 404 rather than 403 so conversation ids cannot be probed.
  if (!member) throw notFound('Conversation not found');
  return member;
}

async function loadReceipts(conversationId: string): Promise<MemberReceipt[]> {
  const members = await prisma.conversationMember.findMany({
    where: { conversationId },
    select: { userId: true, lastDeliveredAt: true, lastReadAt: true, user: { select: { showReadReceipts: true } } },
  });
  return members.map((m) => ({
    userId: m.userId,
    lastDeliveredAt: m.lastDeliveredAt,
    lastReadAt: m.lastReadAt,
    showReadReceipts: m.user.showReadReceipts,
  }));
}

export async function listMessages(
  userId: string,
  conversationId: string,
  opts: { cursor?: string; limit: number },
): Promise<Page<MessageDTO>> {
  await requireMember(userId, conversationId);
  const rows = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: opts.limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    include: messageInclude,
  });
  const hasMore = rows.length > opts.limit;
  const items = hasMore ? rows.slice(0, opts.limit) : rows;
  const receipts = await loadReceipts(conversationId);
  return {
    items: items.map((m) => toMessageDTO(m, receipts)),
    nextCursor: hasMore ? items[items.length - 1].id : null,
  };
}

export interface SendInput {
  senderId: string;
  conversationId: string;
  body?: string | null;
  clientId?: string | null;
  attachmentIds?: string[];
  replyToId?: string | null;
}

/**
 * Persists the message first; only after the row is committed is it delivered/acknowledged.
 * Retrying with the same clientId returns the original message instead of creating a duplicate.
 */
export async function sendMessage(input: SendInput): Promise<MessageDTO> {
  const { senderId, conversationId } = input;
  await requireMember(senderId, conversationId);

  const body = input.body?.trim() ? input.body.trim() : null;
  const attachmentIds = [...new Set(input.attachmentIds ?? [])];
  if (!body && attachmentIds.length === 0) throw badRequest('Message is empty');
  if (body && body.length > (isEncryptedBody(body) ? MAX_ENCRYPTED_MESSAGE_LENGTH : MAX_MESSAGE_LENGTH)) throw badRequest('Message is too long');
  const clientId = input.clientId ?? null;

  const existingByClientId = async () => {
    if (!clientId) return null;
    const existing = await prisma.message.findFirst({ where: { senderId, clientId }, include: messageInclude });
    if (!existing) return null;
    if (existing.conversationId !== conversationId) throw conflict('clientId already used');
    return toMessageDTO(existing, await loadReceipts(conversationId));
  };

  const duplicate = await existingByClientId();
  if (duplicate) return duplicate;

  // Replies may only quote a message from the same conversation.
  const replyToId = input.replyToId ?? null;
  if (replyToId) {
    const target = await prisma.message.findFirst({ where: { id: replyToId, conversationId }, select: { id: true } });
    if (!target) throw badRequest('Invalid reply target');
  }

  let message: FullMessage;
  try {
    message = await prisma.$transaction(async (tx) => {
      const created = await tx.message.create({ data: { conversationId, senderId, body, clientId, replyToId } });
      if (attachmentIds.length > 0) {
        // Only the uploader's own, not-yet-attached files can be attached.
        const claimed = await tx.attachment.updateMany({
          where: { id: { in: attachmentIds }, uploaderId: senderId, messageId: null },
          data: { messageId: created.id },
        });
        if (claimed.count !== attachmentIds.length) throw badRequest('Invalid attachment');
      }
      await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: created.createdAt } });
      return tx.message.findUniqueOrThrow({ where: { id: created.id }, include: messageInclude });
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const raced = await existingByClientId();
      if (raced) return raced;
    }
    throw err;
  }

  return deliver(message);
}

async function deliver(message: FullMessage): Promise<MessageDTO> {
  const { conversationId, senderId } = message;
  const [members, conversation] = await Promise.all([
    prisma.conversationMember.findMany({
      where: { conversationId },
      include: { user: { select: { id: true, displayName: true, showReadReceipts: true } } },
    }),
    prisma.conversation.findUnique({ where: { id: conversationId }, select: { type: true, title: true } }),
  ]);

  const recipients = members.filter((m) => m.userId !== senderId);
  const online = recipients.filter((m) => hub.isOnline(m.userId));
  const offline = recipients.filter((m) => !hub.isOnline(m.userId));
  const now = new Date();

  if (online.length > 0) {
    await prisma.conversationMember.updateMany({
      where: { conversationId, userId: { in: online.map((m) => m.userId) } },
      data: { lastDeliveredAt: now },
    });
  }

  const receipts: MemberReceipt[] = members.map((m) => ({
    userId: m.userId,
    lastDeliveredAt: online.some((o) => o.userId === m.userId) ? now : m.lastDeliveredAt,
    lastReadAt: m.lastReadAt,
    showReadReceipts: m.user.showReadReceipts,
  }));
  const dto = toMessageDTO(message, receipts);

  // Everyone in the conversation (including the sender's other devices) gets the message.
  hub.emitToUsers(members.map((m) => m.userId), SocketEvents.NewMessage, dto);
  for (const o of online) {
    const payload: ReceiptUpdatePayload = { conversationId, userId: o.userId, deliveredAt: now.toISOString() };
    hub.emitToUser(senderId, SocketEvents.ReceiptUpdate, payload);
  }

  if (offline.length > 0) {
    const sender = members.find((m) => m.userId === senderId);
    notifyNewMessage({
      recipientIds: offline.map((m) => m.userId),
      conversationId,
      senderName: sender?.user.displayName ?? 'NUSA',
      conversationTitle: conversation?.type === 'GROUP' ? conversation.title : null,
      body: message.body,
      hasAttachment: message.attachments.length > 0,
    }).catch((err) => logger.warn({ err }, 'push notification failed'));
  }

  return dto;
}

export async function markRead(userId: string, conversationId: string): Promise<void> {
  await requireMember(userId, conversationId);
  const now = new Date();
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { showReadReceipts: true } });
  await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: now, lastDeliveredAt: now },
  });
  const members = await prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
  const payload: ReceiptUpdatePayload = {
    conversationId,
    userId,
    deliveredAt: now.toISOString(),
    // Users who disabled read receipts never announce reads to others.
    ...(me?.showReadReceipts ? { readAt: now.toISOString() } : {}),
  };
  hub.emitToUsers(members.map((m) => m.userId), SocketEvents.ReceiptUpdate, payload);
}

/** Called when a user's socket connects: everything sent while they were offline is now delivered. */
export async function markAllDelivered(userId: string): Promise<void> {
  const rows = await prisma.conversationMember.findMany({
    where: { userId, conversation: { lastMessageAt: { not: null } } },
    select: { conversationId: true, lastDeliveredAt: true, conversation: { select: { lastMessageAt: true } } },
  });
  const pending = rows.filter(
    (r) => r.lastDeliveredAt === null || r.lastDeliveredAt.getTime() < r.conversation.lastMessageAt!.getTime(),
  );
  if (pending.length === 0) return;

  const conversationIds = pending.map((r) => r.conversationId);
  const now = new Date();
  await prisma.conversationMember.updateMany({
    where: { userId, conversationId: { in: conversationIds } },
    data: { lastDeliveredAt: now },
  });
  const others = await prisma.conversationMember.findMany({
    where: { conversationId: { in: conversationIds }, userId: { not: userId } },
    select: { userId: true, conversationId: true },
  });
  for (const o of others) {
    const payload: ReceiptUpdatePayload = { conversationId: o.conversationId, userId, deliveredAt: now.toISOString() };
    hub.emitToUser(o.userId, SocketEvents.ReceiptUpdate, payload);
  }
}
