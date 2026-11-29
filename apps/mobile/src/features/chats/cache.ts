import type { InfiniteData } from '@tanstack/react-query';
import type { MessageDTO, MessageStatus, Page } from '@nusa/shared';

/** A message as shown in the UI: server messages plus not-yet-confirmed local ones. */
export type LocalStatus = MessageStatus | 'sending' | 'failed';
export type LocalMessage = Omit<MessageDTO, 'status'> & { status: LocalStatus };
export type MessagesData = InfiniteData<Page<LocalMessage>, string | undefined>;

function mapItems(data: MessagesData, fn: (m: LocalMessage) => LocalMessage): MessagesData {
  return { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map(fn) })) };
}

/**
 * Insert a message at the top of the newest page, or replace the existing copy.
 * Matching by id handles server pushes; matching by clientId replaces optimistic local messages.
 */
export function upsertMessage(data: MessagesData | undefined, message: LocalMessage): MessagesData {
  if (!data) return { pages: [{ items: [message], nextCursor: null }], pageParams: [undefined] };

  let found = false;
  const replaced = mapItems(data, (m) => {
    const same = m.id === message.id || (message.clientId !== null && m.clientId === message.clientId);
    if (!same) return m;
    found = true;
    return message;
  });
  if (found) return replaced;

  const [first, ...rest] = data.pages;
  return { ...data, pages: [{ ...first, items: [message, ...first.items] }, ...rest] };
}

export function markFailed(data: MessagesData | undefined, clientId: string): MessagesData | undefined {
  if (!data) return data;
  return mapItems(data, (m) => (m.clientId === clientId && m.status === 'sending' ? { ...m, status: 'failed' } : m));
}

export function markSending(data: MessagesData | undefined, clientId: string): MessagesData | undefined {
  if (!data) return data;
  return mapItems(data, (m) => (m.clientId === clientId && m.status === 'failed' ? { ...m, status: 'sending' } : m));
}

export function removeByClientId(data: MessagesData | undefined, clientId: string): MessagesData | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.filter((m) => m.clientId !== clientId) })) };
}

/** Newest first, matching the server order and an inverted FlatList. */
export function flattenMessages(data: MessagesData | undefined): LocalMessage[] {
  return data ? data.pages.flatMap((p) => p.items) : [];
}
