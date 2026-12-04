import { describe, expect, it } from 'vitest';
import type { ConversationDTO } from '@nusa/shared';
import { conversationTitle, dayLabel, formatBytes, formatListTime, initials, isDifferentDay, makeClientId, messagePreview, replyText } from './format';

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
  const user = (id: string, displayName: string) => ({ id, displayName, username: id, avatarUrl: null, verified: false });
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

describe('dayLabel / isDifferentDay', () => {
  const now = new Date(2026, 11, 3, 12, 0, 0);
  it('labels today, yesterday and older days', () => {
    expect(dayLabel(new Date(2026, 11, 3, 1, 0).toISOString(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 2, 23, 59).toISOString(), now)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 10, 3, 9, 0).toISOString(), now)).toBe('3 Nov 2026');
  });
  it('compares local calendar days', () => {
    expect(isDifferentDay(new Date(2026, 11, 3, 0, 1).toISOString(), new Date(2026, 11, 3, 23, 59).toISOString())).toBe(false);
    expect(isDifferentDay(new Date(2026, 11, 3, 0, 1).toISOString(), new Date(2026, 11, 2, 23, 59).toISOString())).toBe(true);
  });
});

describe('replyText', () => {
  it('prefers text, then attachment info', () => {
    expect(replyText({ body: ' hai ', attachmentName: null, attachmentIsImage: false })).toBe('hai');
    expect(replyText({ body: null, attachmentName: 'a.png', attachmentIsImage: true })).toBe('Photo');
    expect(replyText({ body: null, attachmentName: 'laporan.pdf', attachmentIsImage: false })).toBe('laporan.pdf');
    expect(replyText({ body: null, attachmentName: null, attachmentIsImage: false })).toBe('Message');
  });
});
