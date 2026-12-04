import * as SecureStore from 'expo-secure-store';

const KEY = 'nusa.lastCrash';

interface GlobalErrorUtils {
  getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
}

/**
 * Release builds close silently on an uncaught JS error. Keep the last fatal one so the next
 * launch can show what happened (there is no logcat on a phone-only workflow).
 */
export function installCrashLog(): void {
  const utils = (globalThis as unknown as { ErrorUtils?: GlobalErrorUtils }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    if (isFatal) {
      const e = error instanceof Error ? error : new Error(String(error));
      const text = `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 6).join('\n')}`.slice(0, 1500);
      SecureStore.setItemAsync(KEY, text).catch(() => undefined);
    }
    previous(error, isFatal);
  });
}

/** Returns and clears the crash saved by the previous run, if any. */
export async function takeLastCrash(): Promise<string | null> {
  try {
    const text = await SecureStore.getItemAsync(KEY);
    if (text) await SecureStore.deleteItemAsync(KEY);
    return text;
  } catch {
    return null;
  }
}
