import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { setPushSender, type PushMessage } from '../src/notifications/notification.service';
import { buildApp, directConversation, fakePng, hasDb, resetDb, signup } from './helpers';

describe.skipIf(!hasDb)('conversations, messages, media (needs TEST_DATABASE_URL)', () => {
  const app = buildApp();

  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  describe('direct conversations', () => {
    it('creates exactly one conversation per pair regardless of who starts it', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const a = await directConversation(app, alice, bob);
      const b = await directConversation(app, bob, alice);
      expect(b).toBe(a);
      expect(await prisma.conversation.count()).toBe(1);
    });

    it('rejects self-chats and unknown users', async () => {
      const alice = await signup(app, 'alice');
      await request(app).post('/conversations/direct').set(alice.auth).send({ userId: alice.id }).expect(400);
      await request(app).post('/conversations/direct').set(alice.auth).send({ userId: 'missing' }).expect(404);
    });

    it('hides empty direct conversations from the chat list until a message is sent', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const id = await directConversation(app, alice, bob);
      expect((await request(app).get('/conversations').set(alice.auth).expect(200)).body).toHaveLength(0);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'hi' }).expect(201);
      expect((await request(app).get('/conversations').set(bob.auth).expect(200)).body).toHaveLength(1);
    });
  });

  describe('authorization', () => {
    it('does not let outsiders read, write or mark-read a conversation', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const mallory = await signup(app, 'mallory');
      const id = await directConversation(app, alice, bob);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'secret' }).expect(201);

      await request(app).get(`/conversations/${id}`).set(mallory.auth).expect(404);
      await request(app).get(`/conversations/${id}/messages`).set(mallory.auth).expect(404);
      await request(app).post(`/conversations/${id}/messages`).set(mallory.auth).send({ body: 'hi' }).expect(404);
      await request(app).post(`/conversations/${id}/read`).set(mallory.auth).expect(404);
      expect(await prisma.message.count()).toBe(1);
      expect((await request(app).get('/conversations').set(mallory.auth).expect(200)).body).toHaveLength(0);
    });
  });

  describe('messages', () => {
    it('persists messages and returns history newest first with unread counts', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const id = await directConversation(app, alice, bob);

      const sent = await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: '  halo  ' }).expect(201);
      expect(sent.body.body).toBe('halo');
      expect(sent.body.status).toBe('sent');
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'apa kabar' }).expect(201);

      const history = await request(app).get(`/conversations/${id}/messages`).set(bob.auth).expect(200);
      expect(history.body.items.map((m: { body: string }) => m.body)).toEqual(['apa kabar', 'halo']);
      expect(history.body.nextCursor).toBeNull();

      const list = await request(app).get('/conversations').set(bob.auth).expect(200);
      expect(list.body[0].unreadCount).toBe(2);
      expect(list.body[0].lastMessage.body).toBe('apa kabar');
      expect((await request(app).get('/conversations').set(alice.auth)).body[0].unreadCount).toBe(0);

      await request(app).post(`/conversations/${id}/read`).set(bob.auth).expect(204);
      expect((await request(app).get('/conversations').set(bob.auth)).body[0].unreadCount).toBe(0);
      const afterRead = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
      expect(afterRead.body.items.every((m: { status: string }) => m.status === 'read')).toBe(true);
    });

    it('does not report "read" when the reader disabled read receipts', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      await request(app).patch('/users/me').set(bob.auth).send({ showReadReceipts: false }).expect(200);
      const id = await directConversation(app, alice, bob);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'hi' }).expect(201);
      await request(app).post(`/conversations/${id}/read`).set(bob.auth).expect(204);
      const history = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
      expect(history.body.items[0].status).toBe('delivered');
    });

    it('is idempotent for retries with the same clientId', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const id = await directConversation(app, alice, bob);
      const payload = { body: 'once', clientId: 'client-abc-123' };
      const first = await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send(payload).expect(201);
      const second = await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send(payload).expect(201);
      expect(second.body.id).toBe(first.body.id);
      expect(await prisma.message.count()).toBe(1);
    });

    it('stores replies and returns a compact quote of the original', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const id = await directConversation(app, alice, bob);
      const original = await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'x'.repeat(300) }).expect(201);
      expect(original.body.replyTo).toBeNull();
      const reply = await request(app)
        .post(`/conversations/${id}/messages`)
        .set(bob.auth)
        .send({ body: 'got it', replyToId: original.body.id })
        .expect(201);
      expect(reply.body.replyTo).toMatchObject({ id: original.body.id, senderId: alice.id, attachmentName: null });
      expect(reply.body.replyTo.body.length).toBeLessThanOrEqual(141);
      const history = await request(app).get(`/conversations/${id}/messages`).set(alice.auth).expect(200);
      expect(history.body.items[0].replyTo.id).toBe(original.body.id);
      const list = await request(app).get('/conversations').set(alice.auth).expect(200);
      expect(list.body[0].lastMessage.replyTo.id).toBe(original.body.id);
    });

    it('rejects replies to messages from another conversation or that do not exist', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const carol = await signup(app, 'carol');
      const one = await directConversation(app, alice, bob);
      const two = await directConversation(app, alice, carol);
      const elsewhere = await request(app).post(`/conversations/${two}/messages`).set(alice.auth).send({ body: 'private' }).expect(201);
      await request(app).post(`/conversations/${one}/messages`).set(alice.auth).send({ body: 'hi', replyToId: elsewhere.body.id }).expect(400);
      await request(app).post(`/conversations/${one}/messages`).set(alice.auth).send({ body: 'hi', replyToId: 'missing' }).expect(400);
    });

    it('validates message content', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const id = await directConversation(app, alice, bob);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({}).expect(400);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: '   ' }).expect(400);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'x'.repeat(4001) }).expect(400);
    });

    it('paginates with a cursor without gaps or duplicates', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const id = await directConversation(app, alice, bob);
      for (let i = 1; i <= 5; i++) {
        await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: `m${i}` }).expect(201);
      }
      const seen: string[] = [];
      let cursor: string | null = null;
      for (let guard = 0; guard < 5; guard++) {
        const res: request.Response = await request(app)
          .get(`/conversations/${id}/messages`)
          .query({ limit: 2, ...(cursor ? { cursor } : {}) })
          .set(bob.auth)
          .expect(200);
        seen.push(...res.body.items.map((m: { body: string }) => m.body));
        cursor = res.body.nextCursor;
        if (!cursor) break;
      }
      expect(seen).toEqual(['m5', 'm4', 'm3', 'm2', 'm1']);
    });
  });

  describe('groups', () => {
    it('supports creating, adding, removing, leaving and ownership transfer', async () => {
      const owner = await signup(app, 'owner');
      const bob = await signup(app, 'bobby');
      const carol = await signup(app, 'carol');
      const dave = await signup(app, 'dave');

      const created = await request(app).post('/conversations/group').set(owner.auth).send({ title: 'Tim', memberIds: [bob.id, carol.id] }).expect(201);
      const id = created.body.id as string;
      expect(created.body.members).toHaveLength(3);
      expect(created.body.myRole).toBe('OWNER');

      // plain members cannot add or rename
      await request(app).post(`/conversations/${id}/members`).set(bob.auth).send({ userIds: [dave.id] }).expect(403);
      await request(app).patch(`/conversations/${id}`).set(bob.auth).send({ title: 'Hack' }).expect(403);
      // non-members cannot see it at all
      await request(app).get(`/conversations/${id}`).set(dave.auth).expect(404);

      const added = await request(app).post(`/conversations/${id}/members`).set(owner.auth).send({ userIds: [dave.id] }).expect(200);
      expect(added.body.members).toHaveLength(4);
      await request(app).patch(`/conversations/${id}`).set(owner.auth).send({ title: 'Tim NUSA' }).expect(200);

      // group messaging reaches everyone
      await request(app).post(`/conversations/${id}/messages`).set(bob.auth).send({ body: 'halo tim' }).expect(201);
      const seenByDave = await request(app).get(`/conversations/${id}/messages`).set(dave.auth).expect(200);
      expect(seenByDave.body.items[0].body).toBe('halo tim');

      // members cannot remove others; the owner can
      await request(app).delete(`/conversations/${id}/members/${carol.id}`).set(bob.auth).expect(403);
      await request(app).delete(`/conversations/${id}/members/${carol.id}`).set(owner.auth).expect(204);
      await request(app).get(`/conversations/${id}/messages`).set(carol.auth).expect(404);

      // a member can leave
      await request(app).delete(`/conversations/${id}/members/${dave.id}`).set(dave.auth).expect(204);

      // owner leaves: ownership transfers to the remaining member
      await request(app).delete(`/conversations/${id}/members/${owner.id}`).set(owner.auth).expect(204);
      const asBob = await request(app).get(`/conversations/${id}`).set(bob.auth).expect(200);
      expect(asBob.body.myRole).toBe('OWNER');
      expect(asBob.body.members).toHaveLength(1);
    });

    it('validates group creation', async () => {
      const owner = await signup(app, 'owner');
      await request(app).post('/conversations/group').set(owner.auth).send({ title: 'Solo', memberIds: [owner.id] }).expect(400);
      await request(app).post('/conversations/group').set(owner.auth).send({ title: '', memberIds: ['x'] }).expect(400);
      await request(app).post('/conversations/group').set(owner.auth).send({ title: 'Ghost', memberIds: ['nobody'] }).expect(400);
    });

    it('does not allow member management on direct conversations', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const carol = await signup(app, 'carol');
      const id = await directConversation(app, alice, bob);
      await request(app).post(`/conversations/${id}/members`).set(alice.auth).send({ userIds: [carol.id] }).expect(400);
    });
  });

  describe('attachments', () => {
    it('uploads, attaches and serves files only to conversation members', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const mallory = await signup(app, 'mallory');
      const id = await directConversation(app, alice, bob);

      const up = await request(app).post('/media').set(alice.auth).attach('file', fakePng(), { filename: 'foto.png', contentType: 'image/png' }).expect(201);
      expect(up.body).toMatchObject({ fileName: 'foto.png', mimeType: 'image/png', isImage: true });

      // an unattached upload is private to the uploader
      await request(app).get(up.body.url).set(alice.auth).expect(200);
      await request(app).get(up.body.url).set(bob.auth).expect(404);

      const msg = await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ attachmentIds: [up.body.id] }).expect(201);
      expect(msg.body.attachments).toHaveLength(1);

      const download = await request(app).get(up.body.url).set(bob.auth).expect(200);
      expect(download.headers['content-type']).toMatch(/image\/png/);
      expect(download.headers['x-content-type-options']).toBe('nosniff');
      await request(app).get(up.body.url).set(mallory.auth).expect(404);
      await request(app).get(up.body.url).expect(401);

      // an attachment cannot be reused or stolen by another user
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ attachmentIds: [up.body.id] }).expect(400);
      const up2 = await request(app).post('/media').set(alice.auth).attach('file', fakePng(), { filename: 'b.png', contentType: 'image/png' }).expect(201);
      await request(app).post(`/conversations/${id}/messages`).set(bob.auth).send({ attachmentIds: [up2.body.id] }).expect(400);
    });

    it('serves documents as downloads', async () => {
      const alice = await signup(app, 'alice');
      const up = await request(app).post('/media').set(alice.auth).attach('file', Buffer.from('%PDF-1.7 test'), { filename: 'laporan.pdf', contentType: 'application/pdf' }).expect(201);
      const res = await request(app).get(up.body.url).set(alice.auth).expect(200);
      expect(res.headers['content-disposition']).toMatch(/^attachment/);
    });

    it('validates MIME type, content and size', async () => {
      const alice = await signup(app, 'alice');
      const upload = (buf: Buffer, filename: string, contentType: string) =>
        request(app).post('/media').set(alice.auth).attach('file', buf, { filename, contentType });

      await upload(Buffer.from('MZ binary'), 'virus.exe', 'application/x-msdownload').expect(415);
      await upload(Buffer.from('<html></html>'), 'photo.png', 'image/png').expect(415); // wrong content for the declared type
      await upload(Buffer.alloc(0), 'empty.png', 'image/png').expect(415);
      const tooBig = Buffer.concat([fakePng(), Buffer.alloc(10 * 1024 * 1024)]);
      await upload(tooBig, 'big.png', 'image/png').expect(413);
      await request(app).post('/media').set(alice.auth).expect(400);
    });
  });

  describe('push notifications', () => {
    it('notifies offline recipients who enabled notifications, respecting preview settings', async () => {
      const sent: PushMessage[] = [];
      setPushSender({ send: async (m) => void sent.push(...m) });

      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const carol = await signup(app, 'carol');
      const id = await directConversation(app, alice, bob);

      await request(app).post('/devices').set(bob.auth).send({ token: 'ExponentPushToken[bob-device]', platform: 'android' }).expect(204);
      await request(app).post('/devices').set(bob.auth).send({ token: 'not-a-token' }).expect(400);
      await request(app).post('/devices').set(carol.auth).send({ token: 'ExponentPushToken[carol-device]' }).expect(204);

      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'ping' }).expect(201);
      await new Promise((r) => setTimeout(r, 100));
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ to: 'ExponentPushToken[bob-device]', title: 'User alice', body: 'ping' });
      expect(sent[0].data).toEqual({ conversationId: id });

      sent.length = 0;
      await request(app).patch('/users/me').set(bob.auth).send({ notifyPreview: false }).expect(200);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'private text' }).expect(201);
      await new Promise((r) => setTimeout(r, 100));
      expect(sent[0].body).toBe('New message');

      sent.length = 0;
      await request(app).patch('/users/me').set(bob.auth).send({ notifyMessages: false }).expect(200);
      await request(app).post(`/conversations/${id}/messages`).set(alice.auth).send({ body: 'silent' }).expect(201);
      await new Promise((r) => setTimeout(r, 100));
      expect(sent).toHaveLength(0);

      await request(app).delete('/devices').set(bob.auth).send({ token: 'ExponentPushToken[bob-device]' }).expect(204);
      expect(await prisma.deviceToken.count({ where: { userId: bob.id } })).toBe(0);
    });
  });
});
