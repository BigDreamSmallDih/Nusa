import * as SecureStore from 'expo-secure-store';
import type { TokenPair } from '@nusa/shared';

const ACCESS_KEY = 'nusa.accessToken';
const REFRESH_KEY = 'nusa.refreshToken';

// Tokens live in the Android Keystore-backed SecureStore; an in-memory copy avoids async reads per request.
let access: string | null = null;
let refresh: string | null = null;

export async function loadTokens(): Promise<void> {
  [access, refresh] = await Promise.all([SecureStore.getItemAsync(ACCESS_KEY), SecureStore.getItemAsync(REFRESH_KEY)]);
}

export async function saveTokens(pair: TokenPair): Promise<void> {
  access = pair.accessToken;
  refresh = pair.refreshToken;
  await Promise.all([SecureStore.setItemAsync(ACCESS_KEY, pair.accessToken), SecureStore.setItemAsync(REFRESH_KEY, pair.refreshToken)]);
}

export async function clearTokens(): Promise<void> {
  access = null;
  refresh = null;
  await Promise.all([SecureStore.deleteItemAsync(ACCESS_KEY), SecureStore.deleteItemAsync(REFRESH_KEY)]);
}

export const getAccessToken = () => access;
export const getRefreshToken = () => refresh;
