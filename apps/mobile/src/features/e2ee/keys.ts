import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { REPLY_PREVIEW_LENGTH, type MessageDTO } from '@nusa/shared';
import { api } from '../../services/api';
import { decryptText, encryptText, fromBase64, keyPairFromSecret, toBase64, type KeyPair } from './crypto';

/** Shown instead of text this phone has no key for (sent to an older key, or an unreadable envelope). */
export const UNREADABLE = 'This message can’t be read on this device';

let current: KeyPair | null = null;

const storeKey = (userId: string) => `nusa.e2ee.v1.${userId}`;

/**
 * Loads this account's key pair from the phone's secure storage, creating it on first use.
 * The secret key never leaves the phone; only the public half is uploaded.
 */
export async function initKeys(userId: string): Promise<void> {
  let secret: Uint8Array | null = null;
  try {
    const stored = await SecureStore.getItemAsync(storeKey(userId));
    secret = stored ? fromBase64(stored) : null;
  } catch {
    secret = null;
  }
  if (!secret || secret.length !== 32) {
    secret = getRandomBytes(32);
    try {
      await SecureStore.setItemAsync(storeKey(userId), toBase64(secret));
    } catch {
      // Without secure storage the key lives only for this session; messages will be unreadable later.
    }
  }
  current = keyPairFromSecret(secret);
  // Publishing the key is best effort; it is repeated on every start.
  void api('/users/me/key', { method: 'PUT', body: { publicKey: toBase64(current.publicKey) } }).catch(() => undefined);
}

export function clearKeys() {
  current = null;
  peerKeys.clear();
}

export const hasKeys = () => current !== null;

// ---- peers ---------------------------------------------------------------------

const PEER_TTL_MS = 5 * 60 * 1000;
const peerKeys = new Map<string, { key: Uint8Array | null; at: number }>();

/** The peer's public key, or null when they have not set one up yet. Throws when the lookup itself fails. */
export async function getPeerPublicKey(peerId: string): Promise<Uint8Array | null> {
  const hit = peerKeys.get(peerId);
  if (hit && Date.now() - hit.at < PEER_TTL_MS) return hit.key;
  const { publicKey } = await api<{ publicKey: string | null }>(`/users/${peerId}/key`);
  const key = publicKey ? fromBase64(publicKey) : null;
  peerKeys.set(peerId, { key, at: Date.now() });
  return key;
}

/**
 * Encrypts for one person. Returns null when they cannot receive encrypted messages yet, so the caller
 * can say so instead of quietly sending plain text.
 */
export async function encryptForPeer(peerId: string, text: string): Promise<string | null> {
  if (!current) return null;
  const theirs = await getPeerPublicKey(peerId);
  return theirs ? encryptText(text, current, theirs, getRandomBytes) : null;
}

// ---- reading ---------------------------------------------------------------------

export function decryptBody(body: string | null): string | null {
  if (body === null || !current) return body;
  const result = decryptText(body, current);
  if (result.kind === 'plain') return body;
  return result.kind === 'ok' ? result.text : UNREADABLE;
}

/** Decrypts a message and the reply preview it carries. Other fields are untouched. */
export function decryptMessage<T extends Pick<MessageDTO, 'body' | 'replyTo'>>(message: T): T {
  const body = decryptBody(message.body);
  const reply = message.replyTo;
  const replyBody = reply ? decryptBody(reply.body) : null;
  if (body === message.body && (!reply || replyBody === reply.body)) return message;
  return {
    ...message,
    body,
    replyTo: reply ? { ...reply, body: replyBody && replyBody.length > REPLY_PREVIEW_LENGTH ? `${replyBody.slice(0, REPLY_PREVIEW_LENGTH)}…` : replyBody } : reply,
  };
}
