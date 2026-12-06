import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { buildApp, googleToken, hasDb, resetDb, signup, type TestUser } from './helpers';

/** Signs in an account whose email is listed in OFFICIAL_EMAILS (see test/setup.ts). */
async function officialUser(app: ReturnType<typeof buildApp>): Promise<TestUser> {
  return signup(app, 'boss');
}

describe.skipIf(!hasDb)('privacy, activity and channels (needs TEST_DATABASE_URL)', () => {
  const app = buildApp();

  beforeAll(resetDb);
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  describe('discoverability and one-time codes', () => {
    it('hides non-discoverable people from search but not from codes', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      let found = await request(app).get('/users/search?q=bobby').set(alice.auth).expect(200);
      expect(found.body.map((u: { id: string }) => u.id)).toEqual([bob.id]);

      const me = await request(app).patch('/users/me').set(bob.auth).send({ discoverable: false }).expect(200);
      expect(me.body.settings.discoverable).toBe(false);
      found = await request(app).get('/users/search?q=bobby').set(alice.auth).expect(200);
      expect(found.body).toEqual([]);

      const code = await request(app).post('/users/me/find-code').set(bob.auth).expect(201);
      expect(code.body.code).toMatch(/^N-[A-Za-z0-9]{5}$/);
      const redeemed = await request(app).post('/users/find-code/redeem').set(alice.auth).send({ code: code.body.code }).expect(200);
      expect(redeemed.body).toMatchObject({ id: bob.id, username: 'bobby' });
    });

    it('works exactly once, and not for your own code', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const carol = await signup(app, 'carol');
      const { body } = await request(app).post('/users/me/find-code').set(bob.auth).expect(201);

      await request(app).post('/users/find-code/redeem').set(bob.auth).send({ code: body.code }).expect(400);
      await request(app).post('/users/find-code/redeem').set(alice.auth).send({ code: body.code }).expect(200);
      await request(app).post('/users/find-code/redeem').set(carol.auth).send({ code: body.code }).expect(404);
      await request(app).post('/users/find-code/redeem').set(carol.auth).send({ code: 'nonsense' }).expect(404);
    });

    it('rejects expired codes and replaces the old code when a new one is made', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const first = await request(app).post('/users/me/find-code').set(bob.auth).expect(201);
      await prisma.findCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      await request(app).post('/users/find-code/redeem').set(alice.auth).send({ code: first.body.code }).expect(404);

      const second = await request(app).post('/users/me/find-code').set(bob.auth).expect(201);
      const third = await request(app).post('/users/me/find-code').set(bob.auth).expect(201);
      await request(app).post('/users/find-code/redeem').set(alice.auth).send({ code: second.body.code }).expect(404);
      const current = await request(app).get('/users/me/find-code').set(bob.auth).expect(200);
      expect(current.body.code).toBe(third.body.code);
    });
  });

  describe('activity', () => {
    it('shows activity on the profile unless the person hides it', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      await request(app).put('/users/me/activity').set(bob.auth).send({ type: 'LISTENING', text: 'lo-fi beats' }).expect(200);

      let profile = await request(app).get(`/users/${bob.id}/profile`).set(alice.auth).expect(200);
      expect(profile.body.activity).toMatchObject({ type: 'LISTENING', text: 'lo-fi beats' });
      expect(profile.body.online).toBe(false);

      await request(app).patch('/users/me').set(bob.auth).send({ showActivity: false }).expect(200);
      profile = await request(app).get(`/users/${bob.id}/profile`).set(alice.auth).expect(200);
      expect(profile.body.activity).toBeNull();
      expect(profile.body.online).toBeNull();
      // The owner still sees their own.
      const own = await request(app).get(`/users/${bob.id}/profile`).set(bob.auth).expect(200);
      expect(own.body.activity).toMatchObject({ text: 'lo-fi beats' });

      await request(app).delete('/users/me/activity').set(bob.auth).expect(200);
      const cleared = await request(app).get('/users/me').set(bob.auth).expect(200);
      expect(cleared.body.activity).toBeNull();
    });

    it('validates the activity', async () => {
      const bob = await signup(app, 'bobby');
      await request(app).put('/users/me/activity').set(bob.auth).send({ type: 'FLYING', text: 'x' }).expect(400);
      await request(app).put('/users/me/activity').set(bob.auth).send({ type: 'PLAYING', text: '   ' }).expect(400);
    });
  });

  describe('channels', () => {
    it('subscribes every new account to the official channel', async () => {
      const alice = await signup(app, 'alice');
      const list = await request(app).get('/channels').set(alice.auth).expect(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0]).toMatchObject({ handle: 'nusa', name: 'Nusa', verified: true, official: true, following: true, canPost: false });
    });

    it('lets only the official account post, and tells followers', async () => {
      const alice = await signup(app, 'alice');
      const boss = await officialUser(app);
      const [channel] = (await request(app).get('/channels').set(alice.auth).expect(200)).body;

      await request(app).post(`/channels/${channel.id}/posts`).set(alice.auth).send({ body: 'hacked' }).expect(403);
      const post = await request(app).post(`/channels/${channel.id}/posts`).set(boss.auth).send({ body: 'Welcome to NUSA!' }).expect(201);
      expect(post.body.body).toBe('Welcome to NUSA!');

      const list = await request(app).get('/channels').set(alice.auth).expect(200);
      expect(list.body[0].unreadCount).toBe(1);
      expect(list.body[0].lastPost.body).toBe('Welcome to NUSA!');
      const bossList = await request(app).get('/channels').set(boss.auth).expect(200);
      expect(bossList.body[0]).toMatchObject({ canPost: true, unreadCount: 0 });

      const posts = await request(app).get(`/channels/${channel.id}/posts`).set(alice.auth).expect(200);
      expect(posts.body.map((p: { body: string }) => p.body)).toEqual(['Welcome to NUSA!']);

      await request(app).post(`/channels/${channel.id}/read`).set(alice.auth).expect(204);
      const after = await request(app).get('/channels').set(alice.auth).expect(200);
      expect(after.body[0].unreadCount).toBe(0);
    });

    it('follows and unfollows', async () => {
      const alice = await signup(app, 'alice');
      const [channel] = (await request(app).get('/channels').set(alice.auth).expect(200)).body;
      const off = await request(app).delete(`/channels/${channel.id}/follow`).set(alice.auth).expect(200);
      expect(off.body.following).toBe(false);
      expect((await request(app).get('/channels').set(alice.auth).expect(200)).body).toHaveLength(0);
      const discover = await request(app).get('/channels/discover').set(alice.auth).expect(200);
      expect(discover.body.map((c: { id: string }) => c.id)).toEqual([channel.id]);
      const on = await request(app).put(`/channels/${channel.id}/follow`).set(alice.auth).expect(200);
      expect(on.body.following).toBe(true);
    });

    it('lets only verified accounts create channels', async () => {
      const alice = await signup(app, 'alice');
      const boss = await officialUser(app);
      const body = { handle: 'news', name: 'News', description: 'Daily news' };
      await request(app).post('/channels').set(alice.auth).send(body).expect(403);
      const created = await request(app).post('/channels').set(boss.auth).send(body).expect(201);
      expect(created.body).toMatchObject({ handle: 'news', canPost: true, following: true, official: false });
      await request(app).post('/channels').set(boss.auth).send(body).expect(409);
      // The owner of a normal channel can post; nobody else can.
      await request(app).post(`/channels/${created.body.id}/posts`).set(boss.auth).send({ body: 'hello' }).expect(201);
      await request(app).post(`/channels/${created.body.id}/posts`).set(alice.auth).send({ body: 'hi' }).expect(403);
    });
  });

  describe('end-to-end encryption keys', () => {
    it('stores and returns a public key, rejecting malformed ones', async () => {
      const alice = await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      const key = Buffer.alloc(32, 7).toString('base64');
      await request(app).put('/users/me/key').set(bob.auth).send({ publicKey: key }).expect(204);
      const res = await request(app).get(`/users/${bob.id}/key`).set(alice.auth).expect(200);
      expect(res.body.publicKey).toBe(key);
      await request(app).put('/users/me/key').set(bob.auth).send({ publicKey: 'short' }).expect(400);
      const none = await request(app).get(`/users/${alice.id}/key`).set(bob.auth).expect(200);
      expect(none.body.publicKey).toBeNull();
    });
  });

  it('keeps googleToken helper exported for other suites', () => {
    expect(googleToken('x')).toContain('test:x');
  });
});
