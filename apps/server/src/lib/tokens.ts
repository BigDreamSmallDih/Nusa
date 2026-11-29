import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { unauthorized } from './errors';

const ISSUER = 'nusa';

export function signAccessToken(userId: string): string {
  return jwt.sign({}, config.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    issuer: ISSUER,
    expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
  });
}

/** Returns the user id, or throws a 401 AppError. */
export function verifyAccessToken(token: string): string {
  try {
    const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: ISSUER });
    if (typeof payload === 'string' || !payload.sub) throw new Error('bad payload');
    return payload.sub;
  } catch {
    throw unauthorized('Invalid or expired access token');
  }
}

/** Opaque, high-entropy refresh token. Only its hash is stored. */
export function newRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
