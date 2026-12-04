import type { User } from '@prisma/client';
import { config } from '../config';
import { prisma } from './prisma';

/** Official accounts are decided by the server configuration, never by anything a client sends. */
export const isOfficialEmail = (email: string): boolean => config.officialEmails.includes(email.trim().toLowerCase());

/** Grants the blue check to an official account. It never removes one, so manual grants survive. */
export async function ensureOfficial(user: User): Promise<User> {
  if (user.verified || !isOfficialEmail(user.email)) return user;
  return prisma.user.update({ where: { id: user.id }, data: { verified: true } });
}
