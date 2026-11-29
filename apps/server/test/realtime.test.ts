import request from 'supertest';
import type { Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SocketEvents, type MessageDTO, type ReceiptUpdatePayload } from '@nusa/shared';
import { prisma } from '../src/lib/prisma';
import { setPushSender } from '../src/notifications/notification.service';
import {
  buildApp,
  connect,
  directConversation,
  emitWithAck,
  hasDb,
  resetDb,
  signup,
  startServer,
  waitFor,
  type TestServer,
  type TestUser,
} from './helpers';

describe.skipIf(!hasDb)('realtime messaging (needs TEST_DATABASE_URL)', () => {
  const app = buildApp();
  let server: TestServer;
  let sockets: Socket[] = [];

  const open = async (user: TestUser) => {
    const s = await connect(server.url, user.accessToken);
    sockets.push(s);
    return s;
  };

  beforeAll(async () => {
    setPushSender({ send: async () => undefined });
    server = await startServer(app);
  });
  beforeEach(resetDb);
  afterEach(() => {
    sockets.forEach((s) => s.close());
    sockets = [];
  });
  afterAll(async () => {
    await server.close();
    await prisma.$disconnect();
  });

  it('rejects unauthenticated and invalid connections', async () => {
    await expect(connect(server.url, '')).rejects.toThrow(/unauthorized/);
    await expect(connect(server.url, 'garbage')).rejects.toThrow(/unauthorized/);
    const alice = await signup(app, 'alice');
    const forged = alice.accessToken.slice(0, -3) + 'abc';
    await expect(connect(server.url, forged)).rejects.toThrow(/unauthorized/);
  });

  it('persists a message before acknowledging it and delivers it to the recipient in real time', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const a = await open(alice);
    const b = await open(bob);

    const incoming = waitFor<MessageDTO>(b, SocketEvents.NewMessage);
    const ack = await emitWithAck(a, SocketEvents.SendMessage, { conversationId: id, body: 'halo bob', clientId: 'client-rt-0001' });

    expect(ack.ok).toBe(true);
    expect(ack.data.body).toBe('halo bob');
    // At acknowledgement time the row must already be committed.
    expect(await prisma.message.count({ where: { id: ack.data.id } })).toBe(1);

    const received = await incoming;
    expect(received.id).toBe(ack.data.id);
    expect(received.senderId).toBe(alice.id);
    expect(received.clientId).toBe('client-rt-0001');
  });

  it('echoes the message to the sender’s other devices', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const phone = await open(alice);
    const tablet = await open(alice);
    const echoed = waitFor<MessageDTO>(tablet, SocketEvents.NewMessage);
    await emitWithAck(phone, SocketEvents.SendMessage, { conversationId: id, body: 'sync' });
    expect((await echoed).body).toBe('sync');
  });

  it('retries with the same clientId do not duplicate messages', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const a = await open(alice);
    const payload = { conversationId: id, body: 'once', clientId: 'client-rt-dupe' };
    const first = await emitWithAck(a, SocketEvents.SendMessage, payload);
    const second = await emitWithAck(a, SocketEvents.SendMessage, payload);
    expect(second.data.id).toBe(first.data.id);
    expect(await prisma.message.count()).toBe(1);
  });

  it('reports delivery to the sender when the recipient is online, and read when they read', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const a = await open(alice);
    const b = await open(bob);

    const delivered = waitFor<ReceiptUpdatePayload>(a, SocketEvents.ReceiptUpdate, (p) => p.userId === bob.id && !!p.deliveredAt);
    const ack = await emitWithAck(a, SocketEvents.SendMessage, { conversationId: id, body: 'status?' });
    expect(ack.ok).toBe(true);
    await delivered;

    let history = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
    expect(history.body.items[0].status).toBe('delivered');

    const read = waitFor<ReceiptUpdatePayload>(a, SocketEvents.ReceiptUpdate, (p) => p.userId === bob.id && !!p.readAt);
    expect((await emitWithAck(b, SocketEvents.MarkRead, { conversationId: id })).ok).toBe(true);
    await read;

    history = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
    expect(history.body.items[0].status).toBe('read');
  });

  it('marks messages delivered when an offline recipient connects', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const a = await open(alice);

    await emitWithAck(a, SocketEvents.SendMessage, { conversationId: id, body: 'while you were out' });
    let history = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
    expect(history.body.items[0].status).toBe('sent');

    const delivered = waitFor<ReceiptUpdatePayload>(a, SocketEvents.ReceiptUpdate, (p) => p.userId === bob.id && !!p.deliveredAt);
    await open(bob);
    await delivered;

    history = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
    expect(history.body.items[0].status).toBe('delivered');
  });

  it('refuses to send into conversations the user is not a member of', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const mallory = await signup(app, 'mallory');
    const id = await directConversation(app, alice, bob);
    const m = await open(mallory);
    const a = await open(alice);

    const spy = waitFor(a, SocketEvents.NewMessage, () => true, 500).then(() => 'leaked', () => 'nothing');
    const ack = await emitWithAck(m, SocketEvents.SendMessage, { conversationId: id, body: 'intrusion' });
    expect(ack.ok).toBe(false);
    expect(ack.error.code).toBe('not_found');
    expect(await spy).toBe('nothing');
    expect(await prisma.message.count()).toBe(0);

    const readAck = await emitWithAck(m, SocketEvents.MarkRead, { conversationId: id });
    expect(readAck.ok).toBe(false);
  });

  it('validates socket payloads', async () => {
    const alice = await signup(app, 'alice');
    const a = await open(alice);
    const bad = await emitWithAck(a, SocketEvents.SendMessage, { body: 'no conversation' });
    expect(bad.ok).toBe(false);
    expect(bad.error.code).toBe('validation_error');
  });

  it('rate limits bursts of messages per user', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const a = await open(alice);
    const acks = await Promise.all(
      Array.from({ length: 25 }, (_, i) => emitWithAck(a, SocketEvents.SendMessage, { conversationId: id, body: `spam ${i}` })),
    );
    expect(acks.some((r) => !r.ok && r.error.code === 'rate_limited')).toBe(true);
    expect(acks.some((r) => r.ok)).toBe(true);
  });

  it('broadcasts typing indicators to other members only', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const id = await directConversation(app, alice, bob);
    const a = await open(alice);
    const b = await open(bob);
    const typing = waitFor<{ conversationId: string; userId: string }>(b, SocketEvents.TypingUpdate);
    a.emit(SocketEvents.Typing, { conversationId: id });
    expect(await typing).toEqual({ conversationId: id, userId: alice.id });
  });

  it('delivers group messages to every member', async () => {
    const owner = await signup(app, 'owner');
    const bob = await signup(app, 'bobby');
    const carol = await signup(app, 'carol');
    const group = await request(app).post('/conversations/group').set(owner.auth).send({ title: 'Tim', memberIds: [bob.id, carol.id] }).expect(201);
    const o = await open(owner);
    const b = await open(bob);
    const c = await open(carol);
    const gotB = waitFor<MessageDTO>(b, SocketEvents.NewMessage);
    const gotC = waitFor<MessageDTO>(c, SocketEvents.NewMessage);
    await emitWithAck(o, SocketEvents.SendMessage, { conversationId: group.body.id, body: 'rapat jam 3' });
    expect((await gotB).body).toBe('rapat jam 3');
    expect((await gotC).body).toBe('rapat jam 3');
  });
});
