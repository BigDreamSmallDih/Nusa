import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { config } from '../config';

/**
 * Object storage abstraction. The local-disk driver below is meant for development and
 * single-VM deployments with a persistent disk. To use S3/R2/GCS, implement this interface
 * and select it in `createStorage`.
 */
export interface Storage {
  put(key: string, data: Buffer): Promise<void>;
  stream(key: string): Readable;
  remove(key: string): Promise<void>;
}

const KEY_PATTERN = /^[0-9a-f-]{36}$/;

export class LocalStorage implements Storage {
  constructor(private readonly dir: string) {}

  private resolve(key: string): string {
    // Keys are server-generated UUIDs; reject anything else to rule out path traversal.
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    return path.join(this.dir, key);
  }

  async put(key: string, data: Buffer): Promise<void> {
    const file = this.resolve(key);
    await mkdir(this.dir, { recursive: true });
    await writeFile(file, data, { flag: 'wx' });
  }

  stream(key: string): Readable {
    return createReadStream(this.resolve(key));
  }

  async remove(key: string): Promise<void> {
    await unlink(this.resolve(key)).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }
}

export function createStorage(): Storage {
  return new LocalStorage(path.resolve(config.STORAGE_DIR));
}
