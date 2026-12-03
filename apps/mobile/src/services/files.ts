import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { AttachmentDTO } from '@nusa/shared';
import { mediaUri } from '../config';
import { authHeaders } from './api';

// Downloads live in their own folder so "clear downloads" never touches other cache files.
const DIR = `${FileSystem.cacheDirectory}nusa-files/`;

/** Downloads through the authenticated endpoint (once) and returns the local file URI. */
export async function downloadAttachment(a: AttachmentDTO): Promise<string> {
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
  const target = `${DIR}${a.id}-${a.fileName.replace(/[^\w.\-]+/g, '_')}`;
  const info = await FileSystem.getInfoAsync(target);
  if (!info.exists) {
    const res = await FileSystem.downloadAsync(mediaUri(a.url), target, { headers: authHeaders() });
    if (res.status !== 200) {
      await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
      throw new Error(`status ${res.status}`);
    }
  }
  return target;
}

/** Hands a downloaded attachment to the system share sheet. */
export async function shareAttachment(a: AttachmentDTO): Promise<void> {
  const target = await downloadAttachment(a);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(target, { mimeType: a.mimeType });
}

/** Deletes every file NUSA downloaded for viewing/sharing. Returns the number of bytes freed. */
export async function clearDownloads(): Promise<number> {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) return 0;
  const bytes = 'size' in info && typeof info.size === 'number' ? info.size : 0;
  await FileSystem.deleteAsync(DIR, { idempotent: true });
  return bytes;
}
