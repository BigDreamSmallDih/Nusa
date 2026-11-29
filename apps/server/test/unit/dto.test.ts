import { describe, expect, it } from 'vitest';
import { computeStatus, type MemberReceipt } from '../../src/lib/dto';

const T0 = new Date('2026-01-01T10:00:00Z');
const after = (s: number) => new Date(T0.getTime() + s * 1000);
const message = { createdAt: T0, senderId: 'a' };

const member = (userId: string, over: Partial<MemberReceipt> = {}): MemberReceipt => ({
  userId,
  lastDeliveredAt: null,
  lastReadAt: null,
  showReadReceipts: true,
  ...over,
});

describe('computeStatus', () => {
  it('is "sent" until the recipient receives it', () => {
    expect(computeStatus(message, [member('a'), member('b')])).toBe('sent');
  });

  it('is "delivered" once the recipient was delivered at or after the message time', () => {
    expect(computeStatus(message, [member('a'), member('b', { lastDeliveredAt: after(1) })])).toBe('delivered');
  });

  it('is not delivered if the recipient last connected before the message', () => {
    expect(computeStatus(message, [member('a'), member('b', { lastDeliveredAt: after(-5) })])).toBe('sent');
  });

  it('is "read" once the recipient read it', () => {
    const b = member('b', { lastDeliveredAt: after(1), lastReadAt: after(2) });
    expect(computeStatus(message, [member('a'), b])).toBe('read');
  });

  it('never reports "read" for recipients who disabled read receipts', () => {
    const b = member('b', { lastDeliveredAt: after(1), lastReadAt: after(2), showReadReceipts: false });
    expect(computeStatus(message, [member('a'), b])).toBe('delivered');
  });

  it('in groups, needs every other member', () => {
    const b = member('b', { lastDeliveredAt: after(1), lastReadAt: after(2) });
    const c = member('c', { lastDeliveredAt: after(1) });
    expect(computeStatus(message, [member('a'), b, c])).toBe('delivered');
    const cRead = member('c', { lastDeliveredAt: after(1), lastReadAt: after(3) });
    expect(computeStatus(message, [member('a'), b, cRead])).toBe('read');
    expect(computeStatus(message, [member('a'), b, member('c')])).toBe('sent');
  });
});
