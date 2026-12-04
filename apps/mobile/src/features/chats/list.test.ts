import { describe, expect, it } from 'vitest';
import type { ConversationDTO, MessageDTO, UserDTO } from '@nusa/shared';
import { filterConversations, MAX_PINNED, orderConversations, togglePin } from './list';

const user = (id: string, name: string, username = id): UserDTO => ({ id, username, displayName: name, avatarUrl: null, verified: false });

const last = (body: string): MessageDTO => ({
  id: 'm',
  conversationId: 'c',
  senderId: 'bob',
  body,
  clientId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  attachments: [],
  replyTo: null,
  status: 'sent',
});

const conv = (id: string, other: UserDTO, lastBody?: string): ConversationDTO => ({
  id,
  type: 'DIRECT',
  title: null,
  members: [
    { user: user('me', 'Me'), role: 'MEMBER' },
    { user: other, role: 'MEMBER' },
  ],
  myRole: 'MEMBER',
  lastMessage: lastBody ? last(lastBody) : null,
  unreadCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  lastMessageAt: null,
});

describe('togglePin', () => {
  it('pins, unpins and respects the limit', () => {
    expect(togglePin([], 'a')).toEqual(['a']);
    expect(togglePin(['a', 'b'], 'a')).toEqual(['b']);
    const full = Array.from({ length: MAX_PINNED }, (_, i) => `p${i}`);
    expect(togglePin(full, 'extra')).toBe(full);
  });
});

describe('orderConversations', () => {
  it('moves pinned chats to the top and keeps the rest in order', () => {
    const list = [conv('1', user('a', 'A')), conv('2', user('b', 'B')), conv('3', user('c', 'C'))];
    expect(orderConversations(list, ['3']).map((c) => c.id)).toEqual(['3', '1', '2']);
    expect(orderConversations(list, [])).toBe(list);
  });
});

describe('filterConversations', () => {
  const list = [conv('1', user('a', 'Budi Santoso', 'budi'), 'rapat jam 3'), conv('2', user('b', 'Citra', 'citra99'))];
  it('matches name, username and last message', () => {
    expect(filterConversations(list, 'budi', 'me').map((c) => c.id)).toEqual(['1']);
    expect(filterConversations(list, '@citra', 'me').map((c) => c.id)).toEqual(['2']);
    expect(filterConversations(list, 'RAPAT', 'me').map((c) => c.id)).toEqual(['1']);
    expect(filterConversations(list, 'zzz', 'me')).toEqual([]);
  });
  it('returns everything for an empty query', () => {
    expect(filterConversations(list, '  ', 'me')).toBe(list);
  });
});
