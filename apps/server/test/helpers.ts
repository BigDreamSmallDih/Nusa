import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Express } from 'express';
import { io as connectClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { MeDTO } from '@nusa/shared';
import { createApp } from '../src/app';
import type { GoogleVerifier } from '../src/auth/google';
import { unauthorized } from '../src/lib/errors';
import { ensureOfficialChannel } from '../src/channels/channels.service';
import { prisma } from '../src/lib/prisma';
import { LocalStorage } from '../src/media/storage';
import { hub } from '../src/sockets/hub';
import { attachSocketServer } from '../src/sockets/socket';

/** Integration tests need a real PostgreSQL database. */
export const hasDb = Boolean(process.env.TEST_DATABASE_URL);

/** Accepts tokens shaped "test:<sub>:<padding>" and rejects everything else. */
export const fakeGoogleVerifier: GoogleVerifier = {
  async verify(idToken: string) {
    const [prefix, sub] = idToken.split(':');
    if (prefix !== 'test' || !sub) throw unauthorized('Invalid Google credentials');
    return { sub, email: `${sub}@example.test`, name: `User ${sub}` };
  },
};

export const googleToken = (sub: string) => `test:${sub}:${'x'.repeat(24)}`;

export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "RefreshToken","DeviceToken","Attachment","Message","ConversationMember","Conversation","User" RESTART IDENTITY CASCADE',
  );
  // Truncating User cascades to channels; bring back the official one like a fresh server start would.
  await ensureOfficialChannel();
}

export function buildApp(): Express {
  return createApp({
    googleVerifier: fakeGoogleVerifier,
    storage: new LocalStorage(path.join(os.tmpdir(), `nusa-test-storage-${process.pid}`)),
  });
}

export interface TestUser {
  id: string;
  username: string;
  accessToken: string;
  refreshToken: string;
  auth: { Authorization: string };
}

/** Signs in through the real /auth/google endpoint and completes profile setup. */
export async function signup(app: Express, name: string): Promise<TestUser> {
  const login = await request(app).post('/auth/google').send({ idToken: googleToken(name) }).expect(200);
  const auth = { Authorization: `Bearer ${login.body.accessToken as string}` };
  const me = await request(app).patch('/users/me').set(auth).send({ username: name }).expect(200);
  return {
    id: (me.body as MeDTO).id,
    username: name,
    accessToken: login.body.accessToken,
    refreshToken: login.body.refreshToken,
    auth,
  };
}

export async function directConversation(app: Express, from: TestUser, to: TestUser): Promise<string> {
  const res = await request(app).post('/conversations/direct').set(from.auth).send({ userId: to.id }).expect(200);
  return res.body.id as string;
}

export interface TestServer {
  url: string;
  close: () => Promise<void>;
}

/** Starts the real HTTP + Socket.IO stack on an ephemeral port. */
export async function startServer(app: Express): Promise<TestServer> {
  const server = http.createServer(app);
  const io = attachSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        io.close(() => {
          hub.detach();
          resolve();
        });
      }),
  };
}

export function connect(url: string, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connectClient(url, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });
}

export function waitFor<T = any>(socket: Socket, event: string, predicate: (payload: T) => boolean = () => true, ms = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timed out waiting for "${event}"`));
    }, ms);
    const handler = (payload: T) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

export function emitWithAck<T = any>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

/** Smallest valid PNG header followed by padding, enough for content sniffing. */
export function fakePng(extraBytes = 32): Buffer {
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(extraBytes, 1)]);
}
