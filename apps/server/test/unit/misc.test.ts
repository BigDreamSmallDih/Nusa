import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { directKey } from '../../src/lib/direct-key';
import { isOfficialEmail } from '../../src/lib/official';
import { isReservedUsername, isValidUsername } from '../../src/lib/username';
import { LocalStorage } from '../../src/media/storage';
import { sendBodySchema } from '../../src/messages/messages.schemas';

describe('directKey', () => {
  it('is symmetric', () => {
    expect(directKey('b', 'a')).toBe(directKey('a', 'b'));
    expect(directKey('a', 'b')).toBe('a:b');
  });
});

describe('isValidUsername', () => {
  it('accepts valid usernames', () => {
    expect(isValidUsername('budi_99')).toBe(true);
  });
  it('rejects invalid or reserved ones', () => {
    for (const bad of ['ab', '1abc', 'Has Space', 'UPPER', 'x'.repeat(25), 'admin', 'nusa', 'a-b-c']) {
      expect(isValidUsername(bad)).toBe(false);
    }
  });
});

describe('isReservedUsername', () => {
  it('flags names that imitate NUSA or its staff', () => {
    for (const name of ['nusa', 'official', 'nusa_support', 'admin']) expect(isReservedUsername(name)).toBe(true);
    expect(isReservedUsername('budi_99')).toBe(false);
  });
});

describe('message payload validation', () => {
  it('rejects overlong bodies and bad client ids', () => {
    // Plain text is capped at 4000 in sendMessage; the schema itself allows room for longer encrypted envelopes.
    expect(sendBodySchema.safeParse({ body: 'x'.repeat(24001) }).success).toBe(false);
    expect(sendBodySchema.safeParse({ body: 'hi', clientId: 'bad id!' }).success).toBe(false);
    expect(sendBodySchema.safeParse({ body: 'hi', clientId: 'abcdefgh12' }).success).toBe(true);
  });

  it('limits attachments per message', () => {
    const ids = Array.from({ length: 11 }, (_, i) => `a${i}`);
    expect(sendBodySchema.safeParse({ attachmentIds: ids }).success).toBe(false);
  });
});

describe('LocalStorage', () => {
  const dir = path.join(os.tmpdir(), `nusa-storage-unit-${process.pid}`);

  it('stores, streams and removes files', async () => {
    const storage = new LocalStorage(dir);
    const key = randomUUID();
    await storage.put(key, Buffer.from('hello'));
    const chunks: Buffer[] = [];
    for await (const chunk of storage.stream(key)) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe('hello');
    await storage.remove(key);
    expect(fs.existsSync(path.join(dir, key))).toBe(false);
    await storage.remove(key); // removing twice is fine
  });

  it('rejects keys that could escape the storage directory', async () => {
    const storage = new LocalStorage(dir);
    await expect(storage.put('../evil', Buffer.from('x'))).rejects.toThrow();
    expect(() => storage.stream('../../etc/passwd')).toThrow();
  });
});

describe('isOfficialEmail', () => {
  it('recognizes nusamessenger@gmail.com and configured OFFICIAL_EMAILS case-insensitively', () => {
    expect(isOfficialEmail('nusamessenger@gmail.com')).toBe(true);
    expect(isOfficialEmail(' NusaMessenger@Gmail.com ')).toBe(true);
    expect(isOfficialEmail('boss@example.test')).toBe(true);
    expect(isOfficialEmail('random@gmail.com')).toBe(false);
  });
});
