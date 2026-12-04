import { describe, expect, it } from 'vitest';
import { extractIdToken } from './google';

describe('extractIdToken', () => {
  it('reads the redirect parameter (implicit flow)', () => {
    expect(extractIdToken({ params: { id_token: 'a.b.c' } })).toBe('a.b.c');
  });
  it('reads the exchanged token (code flow on Android)', () => {
    expect(extractIdToken({ params: { code: 'x' }, authentication: { idToken: 'd.e.f' } })).toBe('d.e.f');
  });
  it('returns null when neither has a token', () => {
    expect(extractIdToken({ params: { code: 'x' }, authentication: null })).toBeNull();
    expect(extractIdToken({})).toBeNull();
  });
});
