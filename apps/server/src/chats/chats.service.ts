import { Prisma } from '@prisma/client';
import { MAX_GROUP_MEMBERS, SocketEvents, type ConversationDTO } from '@nusa/shared';
import { messageInclude, toMessageDTO, toUserDTO, userPublicSelect, type MemberReceipt } from '../lib/dto';
import { directKey } from '../lib/direct-key';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireMember } from '../messages/messages.service';
import { hub } from '../sockets/hub';

const conversationInclude = {
  members: { include: { user: { select: { ...userPublicSelect, showReadReceipts: true } } } },
  messages: {
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 1,
    include: messageInclude,
  },
} satisfies Prisma.ConversationInclude;

type FullConversation = Prisma.ConversationGetPayload<{ include: typeof conversationInclude }>;

function toConversationDTO(conv: FullConversation, userId: string, unreadCount: number): ConversationDTO {
  const me = conv.members.find((m) => m.userId === userId);
  if (!me) throw notFound('Conversation not found');
  const receipts: MemberReceipt[] = conv.members.map((m) => ({
    userId: m.userId,
    lastDeliveredAt: m.lastDeliveredAt,
    lastReadAt: m.lastReadAt,
    showReadReceipts: m.user.showReadReceipts,
  }));
  const last = conv.messages[0];
  return {
    id: conv.id,
    type: conv.type,
    title: conv.title,
    members: conv.members.map((m) => ({ user: toUserDTO(m.user), role: m.role })),
    myRole: me.role,
    lastMessage: last ? toMessageDTO(last, receipts) : null,
    unreadCount,
    createdAt: conv.createdAt.toISOString(),
    lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
  };
}

function countUnread(userId: string, conversationId: string, lastReadAt: Date | null) {
  return prisma.message.count({
    where: {
      conversationId,
      senderId: { not: userId },
      ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
    },
  });
}

export async function listConversations(userId: string): Promise<ConversationDTO[]> {
  const memberships = await prisma.conversationMember.findMany({
    where: { userId },
    include: { conversation: { include: conversationInclude } },
  });
  // Direct conversations with no messages yet stay hidden until someone writes.
  const visible = memberships.filter((m) => m.conversation.type === 'GROUP' || m.conversation.lastMessageAt !== null);
  const unread = await Promise.all(visible.map((m) => countUnread(userId, m.conversationId, m.lastReadAt)));
  return visible
    .map((m, i) => toConversationDTO(m.conversation, userId, unread[i]))
    .sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
}

export async function getConversation(userId: string, conversationId: string): Promise<ConversationDTO> {
  const member = await requireMember(userId, conversationId);
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, include: conversationInclude });
  if (!conv) throw notFound('Conversation not found');
  return toConversationDTO(conv, userId, await countUnread(userId, conversationId, member.lastReadAt));
}

export async function getOrCreateDirect(userId: string, otherUserId: string): Promise<ConversationDTO> {
  if (otherUserId === userId) throw badRequest('You cannot start a conversation with yourself');
  const other = await prisma.user.findUnique({ where: { id: otherUserId }, select: { id: true, username: true } });
  // Accounts that have not finished profile setup are not discoverable.
  if (!other || other.username === null) throw notFound('User not found');

  const key = directKey(userId, otherUserId);
  let conv = await prisma.conversation.findUnique({ where: { directKey: key }, select: { id: true } });
  if (!conv) {
    try {
      conv = await prisma.conversation.create({
        data: {
          type: 'DIRECT',
          directKey: key,
          createdById: userId,
          members: { create: [{ userId }, { userId: otherUserId }] },
        },
        select: { id: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        conv = await prisma.conversation.findUnique({ where: { directKey: key }, select: { id: true } });
      } else throw err;
    }
  }
  if (!conv) throw notFound('Conversation not found');
  return getConversation(userId, conv.id);
}

async function assertUsersExist(ids: string[]) {
  const found = await prisma.user.count({ where: { id: { in: ids }, username: { not: null } } });
  if (found !== ids.length) throw badRequest('One or more users do not exist');
}

function emitUpdated(userIds: string[], conversationId: string) {
  hub.emitToUsers(userIds, SocketEvents.ConversationUpdated, { conversationId });
}

export async function createGroup(userId: string, title: string, memberIds: string[]): Promise<ConversationDTO> {
  const others = [...new Set(memberIds)].filter((id) => id !== userId);
  if (others.length < 1) throw badRequest('A group needs at least one other member');
  if (others.length + 1 > MAX_GROUP_MEMBERS) throw badRequest('Too many members');
  await assertUsersExist(others);

  const conv = await prisma.conversation.create({
    data: {
      type: 'GROUP',
      title,
      createdById: userId,
      members: { create: [{ userId, role: 'OWNER' }, ...others.map((id) => ({ userId: id }))] },
    },
    select: { id: true },
  });
  emitUpdated([userId, ...others], conv.id);
  return getConversation(userId, conv.id);
}

async function requireGroupAdmin(userId: string, conversationId: string) {
  const member = await requireMember(userId, conversationId);
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { type: true } });
  if (conv?.type !== 'GROUP') throw badRequest('This is not a group conversation');
  return member;
}

export async function addMembers(userId: string, conversationId: string, userIds: string[]): Promise<ConversationDTO> {
  const me = await requireGroupAdmin(userId, conversationId);
  if (me.role === 'MEMBER') throw forbidden('Only group admins can add members');

  const ids = [...new Set(userIds)];
  await assertUsersExist(ids);
  const current = await prisma.conversationMember.count({ where: { conversationId } });
  if (current + ids.length > MAX_GROUP_MEMBERS) throw badRequest('Too many members');

  await prisma.conversationMember.createMany({
    data: ids.map((id) => ({ conversationId, userId: id })),
    skipDuplicates: true,
  });
  const all = await prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
  emitUpdated(all.map((m) => m.userId), conversationId);
  return getConversation(userId, conversationId);
}

/** Removes a member, or lets the caller leave when targetId is themselves. */
export async function removeMember(userId: string, conversationId: string, targetId: string): Promise<void> {
  const me = await requireGroupAdmin(userId, conversationId);
  const target = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId: targetId } },
  });
  if (!target) throw notFound('Member not found');

  if (targetId === userId) {
    if (me.role === 'OWNER') {
      // Ownership passes to the longest-standing admin, otherwise the longest-standing member.
      const successor = await prisma.conversationMember.findFirst({
        where: { conversationId, userId: { not: userId } },
        orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      });
      if (!successor) {
        await prisma.conversation.delete({ where: { id: conversationId } });
        hub.emitToUser(userId, SocketEvents.ConversationRemoved, { conversationId });
        return;
      }
      await prisma.conversationMember.update({ where: { id: successor.id }, data: { role: 'OWNER' } });
    }
  } else {
    const allowed = me.role === 'OWNER' || (me.role === 'ADMIN' && target.role === 'MEMBER');
    if (!allowed) throw forbidden('You cannot remove this member');
  }

  await prisma.conversationMember.delete({ where: { id: target.id } });
  hub.emitToUser(targetId, SocketEvents.ConversationRemoved, { conversationId });
  const remaining = await prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
  emitUpdated(remaining.map((m) => m.userId), conversationId);
}

export async function renameGroup(userId: string, conversationId: string, title: string): Promise<ConversationDTO> {
  const me = await requireGroupAdmin(userId, conversationId);
  if (me.role === 'MEMBER') throw forbidden('Only group admins can rename the group');
  await prisma.conversation.update({ where: { id: conversationId }, data: { title } });
  const all = await prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
  emitUpdated(all.map((m) => m.userId), conversationId);
  return getConversation(userId, conversationId);
}
