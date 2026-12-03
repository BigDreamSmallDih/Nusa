import type { ConversationDTO } from '@nusa/shared';
import { conversationTitle, messagePreview } from '../../utils/format';

export const MAX_PINNED = 5;

/** Adds the id when absent (unless the limit is hit), removes it when present. */
export function togglePin(ids: string[], id: string, max: number = MAX_PINNED): string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  if (ids.length >= max) return ids;
  return [...ids, id];
}

/** Pinned chats first, everything else keeps the server order (newest activity first). */
export function orderConversations(conversations: ConversationDTO[], pinned: string[]): ConversationDTO[] {
  if (pinned.length === 0) return conversations;
  const set = new Set(pinned);
  return [...conversations.filter((c) => set.has(c.id)), ...conversations.filter((c) => !set.has(c.id))];
}

/** Case-insensitive match on chat title, member usernames and the last message preview. */
export function filterConversations(conversations: ConversationDTO[], query: string, myId: string): ConversationDTO[] {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  if (!q) return conversations;
  return conversations.filter((c) => {
    if (conversationTitle(c, myId).toLowerCase().includes(q)) return true;
    if (c.members.some((m) => m.user.id !== myId && (m.user.username ?? '').toLowerCase().includes(q))) return true;
    return c.lastMessage ? messagePreview(c.lastMessage).toLowerCase().includes(q) : false;
  });
}
