const trimSlash = (s: string) => s.replace(/\/+$/, '');

export const API_URL = trimSlash(process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000');
/**
 * Release builds need a real server address baked in at build time. Without it the app would
 * point at the Android emulator's loopback and hang for ~10 s before failing.
 */
export const API_URL_MISSING = !__DEV__ && !process.env.EXPO_PUBLIC_API_URL;
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
export const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '';
/** Only honoured in development builds (__DEV__), never in release builds. */
export const DEV_LOGIN_ENABLED = __DEV__ && process.env.EXPO_PUBLIC_ENABLE_DEV_LOGIN === 'true';
export const GOOGLE_CONFIGURED = Boolean(GOOGLE_WEB_CLIENT_ID && GOOGLE_ANDROID_CLIENT_ID);

export function mediaUri(path: string): string {
  return `${API_URL}${path}`;
}
