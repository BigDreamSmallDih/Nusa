import { describe, expect, it } from 'vitest';
import type { ConversationDTO } from '@nusa/shared';
import { conversationTitle, formatBytes, formatListTime, initials, makeClientId, messagePreview } from './format';

describe('initials', () => {
  it('uses first and last word', () => {
    expect(initials('Budi Santoso')).toBe('BS');
    expect(initials('budi')).toBe('B');
    expect(initials('  ')).toBe('?');
    expect(initials('Ana Maria de Souza')).toBe('AS');
  });
});

describe('formatListTime', () => {
  const now = new Date(2026, 10, 29, 15, 0, 0); // Sun 29 Nov 2026, local time
  it('shows the clock for today', () => {
    expect(formatListTime(new Date(2026, 10, 29, 9, 5).toISOString(), now)).toBe('09:05');
  });
  it('shows Yesterday, weekday, then date', () => {
    expect(formatListTime(new Date(2026, 10, 28, 23, 0).toISOString(), now)).toBe('Yesterday');
    expect(formatListTime(new Date(2026, 10, 25, 10, 0).toISOString(), now)).toBe('Wed');
    expect(formatListTime(new Date(2026, 9, 1, 10, 0).toISOString(), now)).toBe('01/10/26');
  });
});

describe('formatBytes', () => {
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('conversationTitle', () => {
  const user = (id: string, displayName: string) => ({ id, displayName, username: id, avatarUrl: null });
  const base = { unreadCount: 0, lastMessage: null, createdAt: '', lastMessageAt: null, myRole: 'MEMBER' as const };

  it('uses the other person for direct chats and the title for groups', () => {
    const direct: ConversationDTO = {
      ...base,
      id: 'c1',
      type: 'DIRECT',
      title: null,
      members: [
        { user: user('me', 'Me'), role: 'MEMBER' },
        { user: user('bob', 'Bob'), role: 'MEMBER' },
      ],
    };
    expect(conversationTitle(direct, 'me')).toBe('Bob');
    expect(conversationTitle({ ...direct, type: 'GROUP', title: 'Tim' }, 'me')).toBe('Tim');
  });
});

describe('messagePreview', () => {
  it('prefers the body and falls back to attachments', () => {
    expect(messagePreview({ body: ' hi ', attachments: [] })).toBe('hi');
    const file = { id: 'a', fileName: 'laporan.pdf', mimeType: 'application/pdf', sizeBytes: 1, url: '/media/a', isImage: false };
    expect(messagePreview({ body: null, attachments: [file] })).toBe('laporan.pdf');
    expect(messagePreview({ body: null, attachments: [{ ...file, isImage: true }] })).toBe('Photo');
  });
});

describe('makeClientId', () => {
  it('matches what the server accepts and is unique', () => {
    const a = makeClientId();
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(makeClientId()).not.toBe(a);
  });
});
