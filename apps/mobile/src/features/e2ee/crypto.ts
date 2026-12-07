import nacl from 'tweetnacl';
import { E2EE_PREFIX } from '@nusa/shared';

/** Pure crypto helpers for end-to-end encrypted direct messages (X25519 + XSalsa20-Poly1305 via NaCl box). */

export interface KeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export type RandomBytes = (length: number) => Uint8Array;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2] + B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64[b2 & 63] : '=';
  }
  return out;
}

/** Returns null for anything that is not canonical base64. */
export function fromBase64(text: string): Uint8Array | null {
  if (text.length === 0 || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (text[i + k] === '=' ? 0 : B64.indexOf(text[i + k])));
    const triple = (n[0] << 18) | (n[1] << 12) | (n[2] << 6) | n[3];
    if (o < out.length) out[o++] = (triple >> 16) & 255;
    if (o < out.length) out[o++] = (triple >> 8) & 255;
    if (o < out.length) out[o++] = triple & 255;
  }
  return out;
}

export function utf8Encode(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return Uint8Array.from(bytes);
}

export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let cp: number;
    if (b < 0x80) cp = b;
    else if (b >= 0xf0) cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else if (b >= 0xe0) cp = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else cp = ((b & 31) << 6) | (bytes[i++] & 63);
    out += String.fromCodePoint(cp);
  }
  return out;
}

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Rebuilds a key pair from a stored 32-byte secret. */
export function keyPairFromSecret(secretKey: Uint8Array): KeyPair {
  return nacl.box.keyPair.fromSecretKey(secretKey);
}

/** Encrypts `plain` so only `theirPublic` and `mine` can read it. Returns the message body to store on the server. */
export function encryptText(plain: string, mine: KeyPair, theirPublic: Uint8Array, randomBytes: RandomBytes): string {
  const nonce = randomBytes(nacl.box.nonceLength);
  const boxed = nacl.box(utf8Encode(plain), nonce, theirPublic, mine.secretKey);
  const payload = new Uint8Array(nonce.length + boxed.length);
  payload.set(nonce, 0);
  payload.set(boxed, nonce.length);
  return `${E2EE_PREFIX}${toBase64(mine.publicKey)}.${toBase64(theirPublic)}.${toBase64(payload)}`;
}

export type DecryptResult = { kind: 'plain' } | { kind: 'ok'; text: string } | { kind: 'fail' };

/**
 * Reads an encrypted body. "plain" means the body is not an envelope at all (old or unencrypted message),
 * "fail" means it is one but this device's key cannot open it (for example after signing in on a new phone).
 */
export function decryptText(body: string, mine: KeyPair): DecryptResult {
  if (!body.startsWith(E2EE_PREFIX)) return { kind: 'plain' };
  const parts = body.slice(E2EE_PREFIX.length).split('.');
  if (parts.length !== 3) return { kind: 'plain' };
  const senderKey = fromBase64(parts[0]);
  const recipientKey = fromBase64(parts[1]);
  const payload = fromBase64(parts[2]);
  if (!senderKey || !recipientKey || senderKey.length !== 32 || recipientKey.length !== 32) return { kind: 'plain' };
  if (!payload || payload.length < nacl.box.nonceLength + nacl.box.overheadLength) return { kind: 'plain' };

  // The box key is the same from both sides, so the sender can read their own messages too.
  let other: Uint8Array;
  if (equal(mine.publicKey, recipientKey)) other = senderKey;
  else if (equal(mine.publicKey, senderKey)) other = recipientKey;
  else return { kind: 'fail' };

  const opened = nacl.box.open(payload.slice(nacl.box.nonceLength), payload.slice(0, nacl.box.nonceLength), other, mine.secretKey);
  return opened ? { kind: 'ok', text: utf8Decode(opened) } : { kind: 'fail' };
}
