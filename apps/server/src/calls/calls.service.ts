import { randomUUID } from 'node:crypto';
import { SocketEvents, type CallEndReason, type CallEndedPayload, type CallIncomingPayload, type CallSignalPayload, type IceServerDTO, type UserDTO } from '@nusa/shared';
import { config } from '../config';
import { toUserDTO, userPublicSelect } from '../lib/dto';
import { directKey } from '../lib/direct-key';
import { AppError, badRequest, forbidden, notFound } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { notifyIncomingCall } from '../notifications/notification.service';
import { hub } from '../sockets/hub';

/** How long a call rings before it counts as missed. */
export const RING_MS = 40_000;
const MAX_SIGNAL_BYTES = 16 * 1024;

interface Call {
  id: string;
  callerId: string;
  calleeId: string;
  caller: UserDTO;
  state: 'ringing' | 'active';
  timer: ReturnType<typeof setTimeout> | null;
}

// Calls are short-lived and live in memory, like presence. A server restart simply drops them.
const calls = new Map<string, Call>();
const callOfUser = new Map<string, string>();

const other = (call: Call, userId: string) => (call.callerId === userId ? call.calleeId : call.callerId);

function requireParticipant(userId: string, callId: string): Call {
  const call = calls.get(callId);
  if (!call || (call.callerId !== userId && call.calleeId !== userId)) throw notFound('Call not found');
  return call;
}

function finish(call: Call, reason: CallEndReason) {
  if (!calls.delete(call.id)) return;
  if (call.timer) clearTimeout(call.timer);
  callOfUser.delete(call.callerId);
  callOfUser.delete(call.calleeId);
  const payload: CallEndedPayload = { callId: call.id, reason };
  hub.emitToUsers([call.callerId, call.calleeId], SocketEvents.CallEnded, payload);
}

function emitIncoming(call: Call) {
  const payload: CallIncomingPayload = { callId: call.id, caller: call.caller };
  hub.emitToUser(call.calleeId, SocketEvents.CallIncoming, payload);
}

/** STUN always; TURN only when the operator configured one. */
export function getIceServers(): IceServerDTO[] {
  const servers: IceServerDTO[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (config.turnUrls.length > 0) {
    servers.push({ urls: config.turnUrls, username: config.TURN_USERNAME, credential: config.TURN_CREDENTIAL });
  }
  return servers;
}

export async function inviteCall(callerId: string, calleeId: string): Promise<{ callId: string }> {
  if (callerId === calleeId) throw badRequest('You cannot call yourself');
  // Only people who already chat with each other can ring each other. This stops cold-call spam.
  const conversation = await prisma.conversation.findUnique({ where: { directKey: directKey(callerId, calleeId) }, select: { id: true } });
  if (!conversation) throw forbidden('Start a chat with this person before calling them');
  if (callOfUser.has(callerId)) throw new AppError(409, 'busy', 'You are already in a call');
  if (callOfUser.has(calleeId)) throw new AppError(409, 'busy', 'This person is on another call');

  const caller = await prisma.user.findUnique({ where: { id: callerId }, select: userPublicSelect });
  if (!caller) throw notFound('User not found');

  const call: Call = { id: randomUUID(), callerId, calleeId, caller: toUserDTO(caller), state: 'ringing', timer: null };
  call.timer = setTimeout(() => finish(call, 'missed'), RING_MS);
  call.timer.unref?.();
  calls.set(call.id, call);
  callOfUser.set(callerId, call.id);
  callOfUser.set(calleeId, call.id);

  if (hub.isOnline(calleeId)) {
    emitIncoming(call);
  } else {
    // Offline phones get a push. If they open NUSA while it is still ringing, onUserConnected rings them.
    void notifyIncomingCall({ recipientId: calleeId, callerName: call.caller.displayName }).catch((err) =>
      logger.warn({ err }, 'incoming call push failed'),
    );
  }
  return { callId: call.id };
}

/** Called when a phone connects: any call still ringing for that person is delivered now. */
export function onUserConnected(userId: string) {
  const call = calls.get(callOfUser.get(userId) ?? '');
  if (call && call.calleeId === userId && call.state === 'ringing') emitIncoming(call);
}

export function acceptCall(userId: string, callId: string) {
  const call = requireParticipant(userId, callId);
  if (call.calleeId !== userId || call.state !== 'ringing') throw badRequest('This call cannot be accepted');
  call.state = 'active';
  if (call.timer) clearTimeout(call.timer);
  call.timer = null;
  hub.emitToUser(call.callerId, SocketEvents.CallAccepted, { callId });
}

export function rejectCall(userId: string, callId: string) {
  const call = requireParticipant(userId, callId);
  if (call.calleeId !== userId || call.state !== 'ringing') throw badRequest('This call cannot be declined');
  finish(call, 'rejected');
}

export function endCall(userId: string, callId: string) {
  const call = requireParticipant(userId, callId);
  finish(call, call.state === 'ringing' && call.callerId === userId ? 'missed' : 'hangup');
}

export function relaySignal(userId: string, callId: string, data: unknown) {
  const call = requireParticipant(userId, callId);
  if (JSON.stringify(data ?? null).length > MAX_SIGNAL_BYTES) throw badRequest('Signal too large');
  const payload: CallSignalPayload = { callId, data };
  hub.emitToUser(other(call, userId), SocketEvents.CallSignal, payload);
}

/** A phone dropped off. If that was the last connection of someone in a call, the call is over. */
export function onUserDisconnected(userId: string) {
  const call = calls.get(callOfUser.get(userId) ?? '');
  if (!call || hub.isOnline(userId)) return;
  // A ringing callee who is simply offline keeps ringing until it times out (they may open the app from the push).
  if (call.state === 'ringing' && call.calleeId === userId) return;
  finish(call, 'failed');
}

/** Test helper: forget every call. */
export function resetCalls() {
  for (const c of calls.values()) if (c.timer) clearTimeout(c.timer);
  calls.clear();
  callOfUser.clear();
}
