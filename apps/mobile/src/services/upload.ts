import type { ApiErrorBody } from '@nusa/shared';
import { API_URL } from '../config';
import { ApiError, refreshSession } from './api';
import * as tokenStore from './tokenStore';

export interface LocalFile {
  uri: string;
  name: string;
  mimeType: string;
}

function attempt<T>(path: string, file: LocalFile, onProgress?: (fraction: number) => void): Promise<{ status: number; body: T | ApiErrorBody | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${path}`);
    const token = tokenStore.getAccessToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new ApiError(0, 'network_error', 'Network error'));
    xhr.ontimeout = () => reject(new ApiError(0, 'timeout', 'Upload timed out'));
    xhr.onload = () => {
      let body: T | ApiErrorBody | null = null;
      try {
        body = JSON.parse(xhr.responseText) as T | ApiErrorBody;
      } catch {
        body = null;
      }
      resolve({ status: xhr.status, body });
    };
    xhr.timeout = 120_000;
    const form = new FormData();
    // React Native's FormData accepts a { uri, name, type } descriptor for local files.
    form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    xhr.send(form);
  });
}

/** Multipart upload with progress callbacks (0..1). Retries once after refreshing an expired token. */
export async function uploadFile<T>(path: string, file: LocalFile, onProgress?: (fraction: number) => void): Promise<T> {
  let result = await attempt<T>(path, file, onProgress);
  if (result.status === 401 && (await refreshSession()) === 'ok') {
    result = await attempt<T>(path, file, onProgress);
  }
  if (result.status >= 200 && result.status < 300) return result.body as T;
  const err = (result.body as ApiErrorBody | null)?.error;
  throw new ApiError(result.status, err?.code ?? 'upload_failed', err?.message ?? 'Upload failed');
}
