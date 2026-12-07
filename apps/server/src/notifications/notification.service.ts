import { isEncryptedBody } from '@nusa/shared';
import { config } from '../config';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushSender {
  send(messages: PushMessage[]): Promise<void>;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const EXPO_TOKEN_REGEX = /^Expo(nent)?PushToken\[[^\]]+\]$/;

/** Sends through the Expo push service, which forwards to FCM on Android. */
export class ExpoPushSender implements PushSender {
  async send(messages: PushMessage[]): Promise<void> {
    if (messages.length === 0) return;
    // Expo accepts at most 100 messages per request.
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100).map((m) => ({ ...m, sound: 'default', channelId: 'messages' }));
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(config.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${config.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) {
        logger.warn({ status: res.status }, 'expo push request failed');
        continue;
      }
      const json = (await res.json()) as { data?: Array<{ status: string; details?: { error?: string } }> };
      const dead: string[] = [];
      json.data?.forEach((ticket, idx) => {
        if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
          dead.push(messages[i + idx].to);
        }
      });
      if (dead.length) await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
    }
  }
}

let sender: PushSender = new ExpoPushSender();

/** Tests replace the sender so no network calls are made. */
export function setPushSender(next: PushSender) {
  sender = next;
}

export async function notifyNewMessage(input: {
  recipientIds: string[];
  conversationId: string;
  senderName: string;
  conversationTitle: string | null;
  body: string | null;
  hasAttachment: boolean;
}): Promise<void> {
  if (input.recipientIds.length === 0) return;

  const recipients = await prisma.user.findMany({
    where: { id: { in: input.recipientIds }, notifyMessages: true },
    select: { id: true, notifyPreview: true, deviceTokens: { select: { token: true } } },
  });

  // The server cannot read encrypted messages, so their notifications never carry a text preview.
  const preview = isEncryptedBody(input.body)
    ? 'Sent a message'
    : input.body?.trim()
      ? input.body.trim().slice(0, 140)
      : input.hasAttachment
        ? 'Sent an attachment'
        : '';
  const title = input.conversationTitle ?? input.senderName;
  const messages: PushMessage[] = [];

  for (const r of recipients) {
    const body = r.notifyPreview
      ? input.conversationTitle
        ? `${input.senderName}: ${preview}`
        : preview
      : 'New message';
    for (const { token } of r.deviceTokens) {
      messages.push({ to: token, title, body, data: { conversationId: input.conversationId } });
    }
  }

  await sender.send(messages);
}

/** Push notification for a new channel post. Followers who turned message notifications off are skipped. */
export async function notifyChannelPost(input: {
  recipientIds: string[];
  channelId: string;
  channelName: string;
  body: string;
}): Promise<void> {
  if (input.recipientIds.length === 0) return;
  const recipients = await prisma.user.findMany({
    where: { id: { in: input.recipientIds }, notifyMessages: true },
    select: { deviceTokens: { select: { token: true } } },
  });
  const body = input.body.trim().slice(0, 140);
  const messages: PushMessage[] = [];
  for (const r of recipients) {
    for (const { token } of r.deviceTokens) {
      messages.push({ to: token, title: input.channelName, body, data: { channelId: input.channelId } });
    }
  }
  await sender.send(messages);
}

/** Push for a call that is ringing while the callee's phone is not connected. */
export async function notifyIncomingCall(input: { recipientId: string; callerName: string }): Promise<void> {
  const recipient = await prisma.user.findUnique({
    where: { id: input.recipientId },
    select: { deviceTokens: { select: { token: true } } },
  });
  const messages: PushMessage[] = (recipient?.deviceTokens ?? []).map(({ token }) => ({
    to: token,
    title: 'Incoming call',
    body: `${input.callerName} is calling you on NUSA`,
    data: { type: 'call' },
  }));
  await sender.send(messages);
}
