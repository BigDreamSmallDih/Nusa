import { describe, expect, it } from 'vitest';
import { flattenMessages, markFailed, markSending, removeByClientId, upsertMessage, type LocalMessage, type MessagesData } from './cache';

const msg = (id: string, over: Partial<LocalMessage> = {}): LocalMessage => ({
  id,
  conversationId: 'c1',
  senderId: 'me',
  body: id,
  clientId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  attachments: [],
  replyTo: null,
  status: 'sent',
  ...over,
});

const data = (...pages: LocalMessage[][]): MessagesData => ({
  pages: pages.map((items, i) => ({ items, nextCursor: i < pages.length - 1 ? 'next' : null })),
  pageParams: pages.map(() => undefined),
});

describe('upsertMessage', () => {
  it('creates the cache when empty', () => {
    expect(flattenMessages(upsertMessage(undefined, msg('a')))).toHaveLength(1);
  });

  it('puts new messages at the top of the first page', () => {
    const next = upsertMessage(data([msg('b')], [msg('a')]), msg('c'));
    expect(flattenMessages(next).map((m) => m.id)).toEqual(['c', 'b', 'a']);
  });

  it('replaces an optimistic message by clientId when the server confirms it', () => {
    const optimistic = msg('local-1', { clientId: 'cid-12345', status: 'sending' });
    const confirmed = msg('server-1', { clientId: 'cid-12345', status: 'sent' });
    const next = upsertMessage(data([optimistic]), confirmed);
    expect(flattenMessages(next)).toEqual([confirmed]);
  });

  it('does not duplicate a message that arrives twice', () => {
    const once = upsertMessage(data([msg('a')]), msg('b'));
    const twice = upsertMessage(once, msg('b', { status: 'delivered' }));
    expect(flattenMessages(twice).map((m) => m.id)).toEqual(['b', 'a']);
    expect(flattenMessages(twice)[0].status).toBe('delivered');
  });

  it('does not mutate its input', () => {
    const original = data([msg('a')]);
    upsertMessage(original, msg('b'));
    expect(flattenMessages(original)).toHaveLength(1);
  });
});

describe('failure handling', () => {
  it('marks a pending message failed and back to sending for retry', () => {
    const pending = data([msg('local-1', { clientId: 'cid-12345', status: 'sending' })]);
    const failed = markFailed(pending, 'cid-12345');
    expect(flattenMessages(failed)[0].status).toBe('failed');
    expect(flattenMessages(markSending(failed, 'cid-12345'))[0].status).toBe('sending');
  });

  it('does not touch already delivered messages', () => {
    const sent = data([msg('a', { clientId: 'cid-12345', status: 'sent' })]);
    expect(flattenMessages(markFailed(sent, 'cid-12345'))[0].status).toBe('sent');
  });

  it('removes a message by clientId', () => {
    const d = data([msg('a', { clientId: 'cid-12345' }), msg('b')]);
    expect(flattenMessages(removeByClientId(d, 'cid-12345')).map((m) => m.id)).toEqual(['b']);
  });
});
