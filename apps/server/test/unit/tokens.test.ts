import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config';
import { hashToken, newRefreshToken, signAccessToken, verifyAccessToken } from '../../src/lib/tokens';

describe('access tokens', () => {
  it('round-trips the user id', () => {
    expect(verifyAccessToken(signAccessToken('user_1'))).toBe('user_1');
  });

  it('rejects a tampered token', () => {
    const token = signAccessToken('user_1');
    const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
    expect(() => verifyAccessToken(tampered)).toThrow();
  });

  it('rejects a token signed with a different secret', () => {
    const forged = jwt.sign({}, 'a-completely-different-secret-value-1234567890', { subject: 'user_1', issuer: 'nusa' });
    expect(() => verifyAccessToken(forged)).toThrow();
  });

  it('rejects an expired token', () => {
    const expired = jwt.sign({}, config.JWT_ACCESS_SECRET, { subject: 'user_1', issuer: 'nusa', expiresIn: -10 });
    expect(() => verifyAccessToken(expired)).toThrow();
  });

  it('rejects an unsigned (alg none) token', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'user_1', iss: 'nusa' })).toString('base64url');
    expect(() => verifyAccessToken(`${header}.${payload}.`)).toThrow();
  });

  it('rejects a token from another issuer', () => {
    const other = jwt.sign({}, config.JWT_ACCESS_SECRET, { subject: 'user_1', issuer: 'someone-else' });
    expect(() => verifyAccessToken(other)).toThrow();
  });
});

describe('refresh tokens', () => {
  it('generates unique high-entropy tokens', () => {
    const a = newRefreshToken();
    const b = newRefreshToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(64);
  });

  it('hashes deterministically without revealing the token', () => {
    const token = newRefreshToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });
});
