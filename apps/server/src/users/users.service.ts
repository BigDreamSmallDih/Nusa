import { Prisma } from '@prisma/client';
import {
  FIND_CODE_TTL_MINUTES,
  MAX_AVATAR_BYTES,
  type ActivityType,
  type FindCodeDTO,
  type MeDTO,
  type ProfileDTO,
  type UserDTO,
} from '@nusa/shared';
import { toActivityDTO, toMeDTO, toUserDTO, userPublicSelect } from '../lib/dto';
import { generateFindCode, normalizeFindCode } from '../lib/find-code';
import { badRequest, conflict, notFound } from '../lib/errors';
import { ensureOfficial, isOfficialEmail } from '../lib/official';
import { isReservedUsername } from '../lib/username';
import { hub } from '../sockets/hub';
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
  discoverable?: boolean;
  showActivity?: boolean;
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
      // People who turned discoverability off can only be found with a one-time code.
      discoverable: true,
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

const DAY_MS = 24 * 60 * 60 * 1000;

/** Replaces the user's unused one-time code with a fresh one. */
export async function createFindCode(userId: string): Promise<FindCodeDTO> {
  await prisma.findCode.deleteMany({ where: { userId, usedAt: null } });
  // Also tidy up codes that were used or expired a while ago.
  await prisma.findCode.deleteMany({ where: { userId, createdAt: { lt: new Date(Date.now() - DAY_MS) } } });
  const expiresAt = new Date(Date.now() + FIND_CODE_TTL_MINUTES * 60 * 1000);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const row = await prisma.findCode.create({ data: { userId, code: generateFindCode(), expiresAt } });
      return { code: row.code, expiresAt: row.expiresAt.toISOString() };
    } catch (err) {
      // Astronomically unlikely clash with another live code: just roll a new one.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
    }
  }
  throw conflict('Could not create a code, please try again');
}

/** The user's current unused, unexpired code, if any. */
export async function getActiveFindCode(userId: string): Promise<FindCodeDTO | null> {
  const row = await prisma.findCode.findFirst({
    where: { userId, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  return row ? { code: row.code, expiresAt: row.expiresAt.toISOString() } : null;
}

/** Spends a code and returns the person it belongs to. Each code works exactly once. */
export async function redeemFindCode(userId: string, rawCode: string): Promise<UserDTO> {
  const code = normalizeFindCode(rawCode);
  const notFoundError = () => notFound('That code does not exist, was already used, or has expired');
  if (!code) throw notFoundError();
  const row = await prisma.findCode.findUnique({ where: { code } });
  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) throw notFoundError();
  if (row.userId === userId) throw badRequest('That is your own code. Share it with someone else.');
  // Atomic claim: two people entering the same code at once cannot both succeed.
  const claimed = await prisma.findCode.updateMany({
    where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) throw notFoundError();
  const user = await prisma.user.findUnique({ where: { id: row.userId }, select: userPublicSelect });
  if (!user || user.username === null) throw notFoundError();
  return toUserDTO(user);
}

export async function getProfile(viewerId: string, targetId: string): Promise<ProfileDTO> {
  const user = await prisma.user.findUnique({ where: { id: targetId } });
  if (!user || user.username === null) throw notFound('User not found');
  const visible = user.showActivity || user.id === viewerId;
  return {
    user: toUserDTO(user),
    activity: visible ? toActivityDTO(user) : null,
    online: visible ? hub.isOnline(user.id) : null,
  };
}

export async function setActivity(userId: string, type: ActivityType, text: string): Promise<MeDTO> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { activityType: type, activityText: text, activityAt: new Date() },
  });
  return toMeDTO(user);
}

export async function clearActivity(userId: string): Promise<MeDTO> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { activityType: null, activityText: null, activityAt: null },
  });
  return toMeDTO(user);
}

/** Public key for end-to-end encrypted direct messages (the private key never leaves the phone). */
export async function setPublicKey(userId: string, publicKey: string): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { e2eePublicKey: publicKey } });
}

export async function getPublicKey(targetId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: targetId }, select: { e2eePublicKey: true } });
  if (!user) throw notFound('User not found');
  return user.e2eePublicKey;
}
