import { io, type Socket } from 'socket.io-client';
import { SocketEvents, type MessageDTO, type SendMessagePayload, type SocketAck } from '@nusa/shared';
import { API_URL } from '../config';
import { refreshSession } from './api';
import * as tokenStore from './tokenStore';

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  return socket;
}

export function connectSocket(): Socket {
  if (socket) {
    if (!socket.connected) socket.connect();
    return socket;
  }
  socket = io(API_URL, {
    // Evaluated on every (re)connect so a refreshed access token is always used.
    auth: (cb) => cb({ token: tokenStore.getAccessToken() ?? '' }),
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelayMax: 10_000,
  });
  // Server-side auth rejections are not retried automatically by socket.io: refresh and try again.
  socket.on('connect_error', async (err) => {
    if (err.message === 'unauthorized' && (await refreshSession()) === 'ok') socket?.connect();
  });
  return socket;
}

export function disconnectSocket() {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}

function emitWithAck<T>(event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!socket || !socket.connected) {
      reject(new Error('offline'));
      return;
    }
    socket.timeout(8000).emit(event, payload, (timeout: Error | null, res: SocketAck<T>) => {
      if (timeout) reject(timeout);
      else if (res?.ok) resolve(res.data);
      else reject(new Error(res?.error?.message ?? 'Request failed'));
    });
  });
}

export const sendMessageViaSocket = (payload: SendMessagePayload) => emitWithAck<MessageDTO>(SocketEvents.SendMessage, payload);
export const markReadViaSocket = (conversationId: string) => emitWithAck<null>(SocketEvents.MarkRead, { conversationId });
export const emitTyping = (conversationId: string) => socket?.connected && socket.emit(SocketEvents.Typing, { conversationId });
