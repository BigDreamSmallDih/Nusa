import type { Attachment, Message, Prisma, User } from '@prisma/client';
import {
  isEncryptedBody,
  isImageMime,
  REPLY_PREVIEW_LENGTH,
  ACTIVITY_TTL_HOURS,
  ACTIVITY_TYPES,
  type ActivityDTO,
  type ActivityType,
  type AttachmentDTO,
  type MeDTO,
  type MessageDTO,
  type MessageStatus,
  type ReplyPreviewDTO,
  type UserDTO,
} from '@nusa/shared';

/** Fields of User that are safe to show to other users. */
export const userPublicSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarAttachmentId: true,
  verified: true,
} as const;

export type PublicUser = Pick<User, 'id' | 'username' | 'displayName' | 'avatarAttachmentId' | 'verified'>;

export function toUserDTO(u: PublicUser): UserDTO {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarAttachmentId ? `/users/${u.id}/avatar?v=${u.avatarAttachmentId}` : null,
    verified: u.verified,
  };
}

/** The user's current activity, or null if none is set or it has expired. */
export function toActivityDTO(
  u: Pick<User, 'activityType' | 'activityText' | 'activityAt'>,
  now: number = Date.now(),
): ActivityDTO | null {
  if (!u.activityType || !u.activityAt) return null;
  if (!(ACTIVITY_TYPES as readonly string[]).includes(u.activityType)) return null;
  if (now - u.activityAt.getTime() > ACTIVITY_TTL_HOURS * 60 * 60 * 1000) return null;
  return { type: u.activityType as ActivityType, text: u.activityText ?? '', updatedAt: u.activityAt.toISOString() };
}

export function toMeDTO(u: User): MeDTO {
  return {
    ...toUserDTO(u),
    email: u.email,
    needsProfile: u.username === null,
    settings: {
      notifyMessages: u.notifyMessages,
      notifyPreview: u.notifyPreview,
      showReadReceipts: u.showReadReceipts,
      discoverable: u.discoverable,
      showActivity: u.showActivity,
    },
    activity: toActivityDTO(u),
  };
}

export function toAttachmentDTO(a: Attachment): AttachmentDTO {
  return {
    id: a.id,
    fileName: a.fileName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    url: `/media/${a.id}`,
    isImage: isImageMime(a.mimeType),
  };
}

export interface MemberReceipt {
  userId: string;
  lastDeliveredAt: Date | null;
  lastReadAt: Date | null;
  /** Whether this member lets others see that they read messages. */
  showReadReceipts: boolean;
}

/**
 * Delivery status of a message from the sender's point of view.
 * A message is "delivered"/"read" once every other member has received/read it.
 * Members who disabled read receipts only ever count as "delivered".
 */
export function computeStatus(
  message: { createdAt: Date; senderId: string },
  members: MemberReceipt[],
): MessageStatus {
  const others = members.filter((m) => m.userId !== message.senderId);
  if (others.length === 0) return 'sent';
  const t = message.createdAt.getTime();
  const readBy = (m: MemberReceipt) => m.lastReadAt !== null && m.lastReadAt.getTime() >= t;
  const deliveredTo = (m: MemberReceipt) =>
    (m.lastDeliveredAt !== null && m.lastDeliveredAt.getTime() >= t) || readBy(m);

  if (others.every((m) => m.showReadReceipts && readBy(m))) return 'read';
  if (others.every(deliveredTo)) return 'delivered';
  return 'sent';
}

/** Relations loaded with every message so it can be turned into a DTO. */
export const messageInclude = {
  attachments: true,
  replyTo: { select: { id: true, senderId: true, body: true, attachments: { select: { fileName: true, mimeType: true }, take: 1 } } },
} satisfies Prisma.MessageInclude;

export type MessageWithRelations = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

function toReplyPreview(r: MessageWithRelations['replyTo']): ReplyPreviewDTO | null {
  if (!r) return null;
  // Ciphertext is passed through whole: only the phones can read it, and a cut-off envelope would be useless.
  const body = r.body ? (isEncryptedBody(r.body) || r.body.length <= REPLY_PREVIEW_LENGTH ? r.body : `${r.body.slice(0, REPLY_PREVIEW_LENGTH)}…`) : null;
  const first = r.attachments[0];
  return {
    id: r.id,
    senderId: r.senderId,
    body,
    attachmentName: first?.fileName ?? null,
    attachmentIsImage: first ? isImageMime(first.mimeType) : false,
  };
}

export function toMessageDTO(m: MessageWithRelations, members: MemberReceipt[]): MessageDTO {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    body: m.body,
    clientId: m.clientId,
    createdAt: m.createdAt.toISOString(),
    attachments: m.attachments.map(toAttachmentDTO),
    replyTo: toReplyPreview(m.replyTo),
    status: computeStatus(m, members),
  };
}
