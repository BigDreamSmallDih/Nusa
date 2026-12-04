import { Prisma } from '@prisma/client';
import { MAX_AVATAR_BYTES, type MeDTO, type UserDTO } from '@nusa/shared';
import { toMeDTO, toUserDTO, userPublicSelect } from '../lib/dto';
import { badRequest, conflict, notFound } from '../lib/errors';
import { ensureOfficial, isOfficialEmail } from '../lib/official';
import { isReservedUsername } from '../lib/username';
import { prisma } from '../lib/prisma';
import type { Storage } from '../media/storage';
import { storeUpload, type IncomingFile } from '../media/media.service';

export async function getMe(userId: string): Promise<MeDTO> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  return toMeDTO(await ensureOfficial(user));
}

export interface ProfileUpdate {
  displayName?: string;
  username?: string;
  notifyMessages?: boolean;
  notifyPreview?: boolean;
  showReadReceipts?: boolean;
}

export async function updateMe(userId: string, update: ProfileUpdate): Promise<MeDTO> {
  const current = await prisma.user.findUnique({ where: { id: userId } });
  if (!current) throw notFound('User not found');
  if (update.username && isReservedUsername(update.username) && !isOfficialEmail(current.email)) {
    throw badRequest('That username is reserved. Please choose another one.');
  }
  try {
    const user = await prisma.user.update({ where: { id: userId }, data: update });
    return toMeDTO(await ensureOfficial(user));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw conflict('Username is already taken');
    }
    throw err;
  }
}

/** Search by username prefix or display name. Email addresses are never searchable or returned. */
export async function searchUsers(userId: string, rawQuery: string): Promise<UserDTO[]> {
  const q = rawQuery.trim().replace(/^@/, '').toLowerCase();
  if (q.length < 2) return [];
  const users = await prisma.user.findMany({
    where: {
      id: { not: userId },
      username: { not: null },
      OR: [{ username: { startsWith: q } }, { displayName: { contains: q, mode: 'insensitive' } }],
    },
    select: userPublicSelect,
    orderBy: { username: 'asc' },
    take: 20,
  });
  return users.map(toUserDTO);
}

export async function setAvatar(storage: Storage, userId: string, file: IncomingFile): Promise<MeDTO> {
  const attachment = await storeUpload(storage, userId, file, { maxBytes: MAX_AVATAR_BYTES, imagesOnly: true });
  const previous = await prisma.user.findUnique({ where: { id: userId }, select: { avatarAttachmentId: true } });
  await prisma.user.update({ where: { id: userId }, data: { avatarAttachmentId: attachment.id } });
  if (previous?.avatarAttachmentId) {
    const old = await prisma.attachment.findUnique({ where: { id: previous.avatarAttachmentId } });
    // Never delete a file that has since been attached to a message.
    if (old && old.uploaderId === userId && old.messageId === null) {
      await prisma.attachment.delete({ where: { id: old.id } });
      await storage.remove(old.storageKey).catch(() => undefined);
    }
  }
  return getMe(userId);
}

export async function getAvatarAttachment(targetUserId: string) {
  const user = await prisma.user.findUnique({ where: { id: targetUserId }, select: { avatarAttachmentId: true } });
  if (!user?.avatarAttachmentId) throw notFound();
  const attachment = await prisma.attachment.findUnique({ where: { id: user.avatarAttachmentId } });
  if (!attachment) throw notFound();
  return attachment;
}
