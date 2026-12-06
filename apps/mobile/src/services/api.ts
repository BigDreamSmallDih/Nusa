import type { ApiErrorBody, TokenPair } from '@nusa/shared';
import { API_URL } from '../config';
import * as tokenStore from './tokenStore';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let sessionLostHandler: (() => void) | null = null;
/** Called when the refresh token is rejected: the user must sign in again. */
export function setSessionLostHandler(fn: (() => void) | null) {
  sessionLostHandler = fn;
}

type RefreshResult = 'ok' | 'invalid' | 'offline';
let refreshing: Promise<RefreshResult> | null = null;

async function doRefresh(): Promise<RefreshResult> {
  const refreshToken = tokenStore.getRefreshToken();
  if (!refreshToken) return 'invalid';
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (res.status === 401 || res.status === 400) {
      await tokenStore.clearTokens();
      return 'invalid';
    }
    if (!res.ok) return 'offline';
    await tokenStore.saveTokens((await res.json()) as TokenPair);
    return 'ok';
  } catch {
    return 'offline';
  }
}

/** Single-flight refresh so parallel 401s do not burn the one-time refresh token twice. */
export function refreshSession(): Promise<RefreshResult> {
  if (!refreshing) {
    refreshing = doRefresh().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as ApiErrorBody;
    return new ApiError(res.status, body.error?.code ?? 'error', body.error?.message ?? 'Request failed');
  } catch {
    return new ApiError(res.status, 'error', 'Request failed');
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** Set false for the unauthenticated /auth endpoints. */
  auth?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  if (!query) return `${API_URL}${path}`;
  const params = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return params ? `${API_URL}${path}?${params}` : `${API_URL}${path}`;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true } = options;

  const send = () =>
    fetch(buildUrl(path, query), {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && tokenStore.getAccessToken() ? { Authorization: `Bearer ${tokenStore.getAccessToken()}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  let res = await send();
  if (res.status === 401 && auth) {
    const result = await refreshSession();
    if (result === 'ok') res = await send();
    else if (result === 'invalid') sessionLostHandler?.();
  }
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export function authHeaders(): Record<string, string> {
  const token = tokenStore.getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
