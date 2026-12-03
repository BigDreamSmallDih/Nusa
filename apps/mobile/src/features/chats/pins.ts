import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { MAX_PINNED, togglePin } from './list';

// Pins are a per-device preference, so they live in local storage rather than on the server.
const KEY = 'nusa.pinnedChats';
let pinned: string[] = [];
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

SecureStore.getItemAsync(KEY)
  .then((raw) => {
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      pinned = parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_PINNED);
      emit();
    }
  })
  .catch(() => undefined);

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function usePinnedChats(): string[] {
  return useSyncExternalStore(subscribe, () => pinned);
}

/** Returns false when the pin limit blocked the change. */
export function togglePinnedChat(id: string): boolean {
  const next = togglePin(pinned, id);
  // togglePin hands back the same array when the pin limit blocks the change.
  if (next === pinned) return false;
  pinned = next;
  emit();
  SecureStore.setItemAsync(KEY, JSON.stringify(pinned)).catch(() => undefined);
  return true;
}
