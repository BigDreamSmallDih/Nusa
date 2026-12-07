import request from 'supertest';
import { io as connectClient, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SocketEvents, type CallEndedPayload, type CallIncomingPayload, type CallSignalPayload, E2EE_PREFIX } from '@nusa/shared';
import { resetCalls } from '../src/calls/calls.service';
import { prisma } from '../src/lib/prisma';
import { setPushSender, type PushMessage } from '../src/notifications/notification.service';
import { buildApp, connect, directConversation, emitWithAck, hasDb, resetDb, signup, startServer, waitFor, type TestServer, type TestUser } from './helpers';

describe.skipIf(!hasDb)('voice call signaling and encrypted messages (needs TEST_DATABASE_URL)', () => {
  const app = buildApp();
  let server: TestServer;
  let sockets: Socket[] = [];
  let pushes: PushMessage[] = [];

  const open = async (user: TestUser) => {
    const s = await connect(server.url, user.accessToken);
    sockets.push(s);
    return s;
  };

  beforeAll(async () => {
    setPushSender({
      send: async (m) => {
        pushes.push(...m);
      },
    });
    server = await startServer(app);
  });
  beforeEach(async () => {
    await resetDb();
    resetCalls();
    pushes = [];
  });
  afterEach(() => {
    sockets.forEach((s) => s.close());
    sockets = [];
  });
  afterAll(async () => {
    await server.close();
    await prisma.$disconnect();
  });

  it('rings, connects, relays signals and ends a call', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    await directConversation(app, alice, bob);
    const a = await open(alice);
    const b = await open(bob);

    const incoming = waitFor<CallIncomingPayload>(b, SocketEvents.CallIncoming);
    const invite = await emitWithAck(a, SocketEvents.CallInvite, { userId: bob.id });
    expect(invite.ok).toBe(true);
    const ring = await incoming;
    expect(ring.callId).toBe(invite.data.callId);
    expect(ring.caller).toMatchObject({ id: alice.id, username: 'alice' });

    const accepted = waitFor(a, SocketEvents.CallAccepted);
    expect((await emitWithAck(b, SocketEvents.CallAccept, { callId: ring.callId })).ok).toBe(true);
    await accepted;

    const offer = waitFor<CallSignalPayload>(b, SocketEvents.CallSignal);
    await emitWithAck(a, SocketEvents.CallSignal, { callId: ring.callId, data: { sdp: 'offer' } });
    expect((await offer).data).toEqual({ sdp: 'offer' });

    const ended = waitFor<CallEndedPayload>(a, SocketEvents.CallEnded);
    await emitWithAck(b, SocketEvents.CallEnd, { callId: ring.callId });
    expect(await ended).toEqual({ callId: ring.callId, reason: 'hangup' });

    // Signals for a finished call are refused.
    const late = await emitWithAck(a, SocketEvents.CallSignal, { callId: ring.callId, data: {} });
    expect(late.ok).toBe(false);
  });

  it('tells the caller when the call is declined', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    await directConversation(app, alice, bob);
    const a = await open(alice);
    const b = await open(bob);
    const incoming = waitFor<CallIncomingPayload>(b, SocketEvents.CallIncoming);
    await emitWithAck(a, SocketEvents.CallInvite, { userId: bob.id });
    const ring = await incoming;
    const ended = waitFor<CallEndedPayload>(a, SocketEvents.CallEnded);
    await emitWithAck(b, SocketEvents.CallReject, { callId: ring.callId });
    expect((await ended).reason).toBe('rejected');
  });

  it('only lets people who already chat call each other, and reports busy lines', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const carol = await signup(app, 'carol');
    const a = await open(alice);
    await open(bob);
    const c = await open(carol);

    const stranger = await emitWithAck(a, SocketEvents.CallInvite, { userId: bob.id });
    expect(stranger).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect((await emitWithAck(a, SocketEvents.CallInvite, { userId: alice.id })).ok).toBe(false);

    await directConversation(app, alice, bob);
    await directConversation(app, carol, bob);
    expect((await emitWithAck(a, SocketEvents.CallInvite, { userId: bob.id })).ok).toBe(true);
    const busy = await emitWithAck(c, SocketEvents.CallInvite, { userId: bob.id });
    expect(busy).toMatchObject({ ok: false, error: { code: 'busy' } });
  });

  it('pushes to an offline phone and rings it as soon as it connects', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    await directConversation(app, alice, bob);
    await prisma.deviceToken.create({ data: { userId: bob.id, token: 'ExponentPushToken[bob-phone]', platform: 'ANDROID' } });
    const a = await open(alice);

    const invite = await emitWithAck(a, SocketEvents.CallInvite, { userId: bob.id });
    expect(invite.ok).toBe(true);
    // The push is sent in the background after the invite is acknowledged.
    for (let i = 0; i < 40 && pushes.length === 0; i++) await new Promise((r) => setTimeout(r, 50));
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ title: 'Incoming call', data: { type: 'call' } });

    // Listen before connecting: the ring arrives the moment the phone comes online.
    const b = connectClient(server.url, { auth: { token: bob.accessToken }, transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(b);
    const ring = await new Promise<CallIncomingPayload>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no ring after connecting')), 4000);
      b.on(SocketEvents.CallIncoming, (p: CallIncomingPayload) => {
        clearTimeout(timer);
        resolve(p);
      });
    });
    expect(ring.callId).toBe(invite.data.callId);
  });

  it('serves ICE servers', async () => {
    const alice = await signup(app, 'alice');
    const res = await request(app).get('/calls/ice').set(alice.auth).expect(200);
    expect(res.body.iceServers[0].urls[0]).toMatch(/^stun:/);
  });

  it('keeps encrypted messages out of push notifications and reply previews', async () => {
    const alice = await signup(app, 'alice');
    const bob = await signup(app, 'bobby');
    const conversationId = await directConversation(app, alice, bob);
    await prisma.deviceToken.create({ data: { userId: bob.id, token: 'ExponentPushToken[bob-phone]', platform: 'ANDROID' } });

    const secret = `${E2EE_PREFIX}${'A'.repeat(43)}=.${'B'.repeat(43)}=.${'c'.repeat(5000)}`;
    const sent = await request(app).post(`/conversations/${conversationId}/messages`).set(alice.auth).send({ body: secret, clientId: 'client-e2e-0001' }).expect(201);
    expect(sent.body.body).toBe(secret);
    await new Promise((r) => setTimeout(r, 200));
    const bodies = pushes.map((p) => p.body);
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) expect(b).not.toContain('ccccc');

    const reply = await request(app)
      .post(`/conversations/${conversationId}/messages`)
      .set(bob.auth)
      .send({ body: `${E2EE_PREFIX}x`, clientId: 'client-e2e-0002', replyToId: sent.body.id })
      .expect(201);
    expect(reply.body.replyTo.body).toBe(secret);

    // Plain text keeps its normal limit; only encrypted envelopes may be longer.
    await request(app).post(`/conversations/${conversationId}/messages`).set(alice.auth).send({ body: 'x'.repeat(4001), clientId: 'client-e2e-0003' }).expect(400);
  });
});
