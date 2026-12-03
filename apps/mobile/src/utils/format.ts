import type { ConversationDTO, MessageDTO, UserDTO } from '@nusa/shared';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const second = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
  return (first + second).toUpperCase();
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Chat-list style timestamp: time today, "Yesterday", weekday this week, otherwise dd/mm/yy. */
export function formatListTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days <= 0) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)}`;
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function peerOf(conv: ConversationDTO, myId: string): UserDTO | null {
  if (conv.type !== 'DIRECT') return null;
  return conv.members.find((m) => m.user.id !== myId)?.user ?? null;
}

export function conversationTitle(conv: ConversationDTO, myId: string): string {
  if (conv.type === 'GROUP') return conv.title ?? 'Group';
  return peerOf(conv, myId)?.displayName ?? 'Conversation';
}

export function messagePreview(message: Pick<MessageDTO, 'body' | 'attachments'>): string {
  if (message.body?.trim()) return message.body.trim();
  const first = message.attachments[0];
  if (!first) return '';
  return first.isImage ? 'Photo' : first.fileName;
}

/** Client generated id used to make retried sends idempotent (server accepts [A-Za-z0-9_-]{8,64}). */
export function makeClientId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Label for the day separator in a conversation: Today, Yesterday, or "3 Nov 2026". */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** True when two timestamps fall on different local calendar days. */
export function isDifferentDay(a: string, b: string): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() !== y.getFullYear() || x.getMonth() !== y.getMonth() || x.getDate() !== y.getDate();
}

/** One-line description of a quoted message (used by reply previews). */
export function replyText(reply: { body: string | null; attachmentName: string | null; attachmentIsImage: boolean }): string {
  if (reply.body?.trim()) return reply.body.trim();
  if (reply.attachmentName) return reply.attachmentIsImage ? 'Photo' : reply.attachmentName;
  return 'Message';
}
