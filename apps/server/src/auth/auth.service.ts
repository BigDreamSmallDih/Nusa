import type { AuthResponse, TokenPair } from '@nusa/shared';
import { config } from '../config';
import { toMeDTO } from '../lib/dto';
import { unauthorized } from '../lib/errors';
import { subscribeToOfficialChannel } from '../channels/channels.service';
import { ensureOfficial } from '../lib/official';
import { prisma } from '../lib/prisma';
import { hashToken, newRefreshToken, signAccessToken } from '../lib/tokens';
import type { GoogleProfile } from './google';

const DAY_MS = 24 * 60 * 60 * 1000;

async function issueTokens(userId: string): Promise<TokenPair> {
  const refreshToken = newRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
    },
  });
  return { accessToken: signAccessToken(userId), refreshToken };
}

/** Create the account on first login, otherwise sign in. Profile (username) is initialized later. */
export async function loginWithGoogle(profile: GoogleProfile): Promise<AuthResponse> {
  const displayName = (profile.name?.trim() || profile.email.split('@')[0]).slice(0, 60);
  const existing = await prisma.user.findUnique({ where: { googleSub: profile.sub }, select: { id: true } });
  const upserted = await prisma.user.upsert({
    where: { googleSub: profile.sub },
    create: { googleSub: profile.sub, email: profile.email, displayName },
    update: { email: profile.email },
  });
  const user = await ensureOfficial(upserted);
  // New accounts follow the official NUSA channel by default (they can unfollow it later).
  if (!existing) await subscribeToOfficialChannel(user.id);
  return { user: toMeDTO(user), ...(await issueTokens(user.id)) };
}

/**
 * Rotating refresh tokens. A token can be used once; presenting an already-used token is treated
 * as theft and revokes every session of that user.
 */
export async function refreshSession(refreshToken: string): Promise<TokenPair> {
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(refreshToken) } });
  if (!row) throw unauthorized('Invalid refresh token');

  if (row.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw unauthorized('Refresh token reuse detected');
  }
  if (row.expiresAt.getTime() <= Date.now()) throw unauthorized('Refresh token expired');

  // Guard against two concurrent refreshes with the same token.
  const claimed = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (claimed.count !== 1) throw unauthorized('Invalid refresh token');

  return issueTokens(row.userId);
}

export async function logout(refreshToken: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Development-only helper used when ALLOW_DEV_LOGIN=true. Never enabled in production. */
export async function devLogin(email: string, name: string): Promise<AuthResponse> {
  return loginWithGoogle({ sub: `dev:${email.toLowerCase()}`, email: email.toLowerCase(), name });
}
