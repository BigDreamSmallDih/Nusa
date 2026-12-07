import nacl from 'tweetnacl';
import { describe, expect, it } from 'vitest';
import { E2EE_PREFIX } from '@nusa/shared';
import { decryptText, encryptText, fromBase64, keyPairFromSecret, toBase64, utf8Decode, utf8Encode, type RandomBytes } from './crypto';

const rng: RandomBytes = (n) => nacl.randomBytes(n);
const pair = () => keyPairFromSecret(nacl.randomBytes(32));

describe('base64 and utf8', () => {
  it('round-trips every length and rejects garbage', () => {
    for (let len = 0; len < 40; len += 1) {
      const bytes = nacl.randomBytes(len);
      if (len === 0) continue;
      expect(Array.from(fromBase64(toBase64(bytes)) ?? [])).toEqual(Array.from(bytes));
    }
    expect(toBase64(Uint8Array.from([77, 97, 110]))).toBe('TWFu');
    for (const bad of ['', 'abc', 'ab!d', 'a===']) expect(fromBase64(bad)).toBeNull();
  });

  it('handles emoji and non-latin text', () => {
    for (const s of ['halo', 'Selamat pagi, dunia ☀️', '日本語のテキスト', '😀🎉']) expect(utf8Decode(utf8Encode(s))).toBe(s);
  });
});

describe('end-to-end encrypted messages', () => {
  it('lets both people read it and nobody else', () => {
    const alice = pair();
    const bob = pair();
    const eve = pair();
    const body = encryptText('rahasia kita 🔒', alice, bob.publicKey, rng);
    expect(body.startsWith(E2EE_PREFIX)).toBe(true);
    expect(body).not.toContain('rahasia');
    expect(decryptText(body, bob)).toEqual({ kind: 'ok', text: 'rahasia kita 🔒' });
    expect(decryptText(body, alice)).toEqual({ kind: 'ok', text: 'rahasia kita 🔒' });
    expect(decryptText(body, eve)).toEqual({ kind: 'fail' });
  });

  it('uses a fresh nonce every time', () => {
    const alice = pair();
    const bob = pair();
    expect(encryptText('same', alice, bob.publicKey, rng)).not.toBe(encryptText('same', alice, bob.publicKey, rng));
  });

  it('detects tampering', () => {
    const alice = pair();
    const bob = pair();
    const body = encryptText('pay 10', alice, bob.publicKey, rng);
    const parts = body.split('.');
    const payload = fromBase64(parts[3]) as Uint8Array;
    payload[payload.length - 1] ^= 1;
    parts[3] = toBase64(payload);
    expect(decryptText(parts.join('.'), bob)).toEqual({ kind: 'fail' });
  });

  it('treats ordinary text and malformed envelopes as plain', () => {
    const bob = pair();
    expect(decryptText('hello', bob)).toEqual({ kind: 'plain' });
    expect(decryptText(`${E2EE_PREFIX}only.two`, bob)).toEqual({ kind: 'plain' });
    expect(decryptText(`${E2EE_PREFIX}!!.??.##`, bob)).toEqual({ kind: 'plain' });
  });

  it('cannot be read after the key changed (new phone)', () => {
    const alice = pair();
    const bobOld = pair();
    const bobNew = pair();
    const body = encryptText('hi', alice, bobOld.publicKey, rng);
    expect(decryptText(body, bobNew)).toEqual({ kind: 'fail' });
  });
});
