import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { buildApp, googleToken, hasDb, resetDb, signup } from './helpers';

describe.skipIf(!hasDb)('auth and users (needs TEST_DATABASE_URL)', () => {
  const app = buildApp();

  beforeAll(resetDb);
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  it('creates an account from a verified Google token', async () => {
    const res = await request(app).post('/auth/google').send({ idToken: googleToken('alice') }).expect(200);
    expect(res.body.user.email).toBe('alice@example.test');
    expect(res.body.user.needsProfile).toBe(true);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });

  it('logs the same Google account into the same user', async () => {
    const a = await request(app).post('/auth/google').send({ idToken: googleToken('alice') }).expect(200);
    const b = await request(app).post('/auth/google').send({ idToken: googleToken('alice') }).expect(200);
    expect(b.body.user.id).toBe(a.body.user.id);
    expect(await prisma.user.count()).toBe(1);
  });

  it('rejects tokens the Google verifier does not accept, and never trusts a client-sent email', async () => {
    await request(app).post('/auth/google').send({ idToken: 'not-a-valid-google-token-at-all' }).expect(401);
    await request(app)
      .post('/auth/google')
      .send({ idToken: 'not-a-valid-google-token-at-all', email: 'victim@example.com' })
      .expect(401);
    expect(await prisma.user.count()).toBe(0);
  });

  it('validates the request body', async () => {
    await request(app).post('/auth/google').send({}).expect(400);
    await request(app).post('/auth/refresh').send({ refreshToken: 'short' }).expect(400);
  });

  it('protects every non-auth route', async () => {
    await request(app).get('/users/me').expect(401);
    await request(app).get('/users/me').set('Authorization', 'Bearer garbage').expect(401);
    await request(app).get('/conversations').expect(401);
    await request(app).post('/media').expect(401);
    await request(app).get('/media/anything').expect(401);
  });

  it('disables the dev login route unless explicitly enabled', async () => {
    await request(app).post('/auth/dev').send({ email: 'dev@example.test', name: 'Dev' }).expect(404);
  });

  it('rotates refresh tokens and revokes every session when a used token is replayed', async () => {
    const login = await request(app).post('/auth/google').send({ idToken: googleToken('alice') }).expect(200);
    const first = login.body.refreshToken as string;

    const rotated = await request(app).post('/auth/refresh').send({ refreshToken: first }).expect(200);
    const second = rotated.body.refreshToken as string;
    expect(second).not.toBe(first);
    await request(app).get('/users/me').set('Authorization', `Bearer ${rotated.body.accessToken}`).expect(200);

    // Replaying the old token is treated as theft...
    await request(app).post('/auth/refresh').send({ refreshToken: first }).expect(401);
    // ...and kills the newer token too.
    await request(app).post('/auth/refresh').send({ refreshToken: second }).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const login = await request(app).post('/auth/google').send({ idToken: googleToken('alice') }).expect(200);
    await request(app).post('/auth/logout').send({ refreshToken: login.body.refreshToken }).expect(204);
    await request(app).post('/auth/refresh').send({ refreshToken: login.body.refreshToken }).expect(401);
  });

  it('stores refresh tokens only as hashes', async () => {
    const login = await request(app).post('/auth/google').send({ idToken: googleToken('alice') }).expect(200);
    const rows = await prisma.refreshToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(login.body.refreshToken);
  });

  describe('profile', () => {
    it('initializes and updates the profile', async () => {
      const alice = await signup(app, 'alice');
      const me = await request(app).get('/users/me').set(alice.auth).expect(200);
      expect(me.body.username).toBe('alice');
      expect(me.body.needsProfile).toBe(false);

      const updated = await request(app)
        .patch('/users/me')
        .set(alice.auth)
        .send({ displayName: 'Alice A.', showReadReceipts: false, notifyPreview: false })
        .expect(200);
      expect(updated.body.displayName).toBe('Alice A.');
      expect(updated.body.settings).toMatchObject({ showReadReceipts: false, notifyPreview: false, notifyMessages: true });
    });

    it('keeps reserved usernames and the blue check for official accounts only', async () => {
      const bob = await signup(app, 'bobby');
      const res = await request(app).patch('/users/me').set(bob.auth).send({ username: 'nusa' }).expect(400);
      expect(res.body.error.message).toMatch(/reserved/i);
      const me = await request(app).get('/users/me').set(bob.auth).expect(200);
      expect(me.body.verified).toBe(false);

      // "boss@example.test" is listed in OFFICIAL_EMAILS (test setup); the fake verifier derives the email from the sub.
      const login = await request(app).post('/auth/google').send({ idToken: googleToken('boss') }).expect(200);
      expect(login.body.user.verified).toBe(true);
      const auth = { Authorization: `Bearer ${login.body.accessToken as string}` };
      const official = await request(app).patch('/users/me').set(auth).send({ username: 'nusa' }).expect(200);
      expect(official.body).toMatchObject({ username: 'nusa', verified: true });
      const found = await request(app).get('/users/search?q=nusa').set(bob.auth).expect(200);
      expect(found.body[0]).toMatchObject({ username: 'nusa', verified: true });
    });

    it('cannot be made verified by a client', async () => {
      const bob = await signup(app, 'bobby');
      await request(app).patch('/users/me').set(bob.auth).send({ verified: true }).expect(400);
    });

    it('enforces unique, well-formed usernames', async () => {
      await signup(app, 'alice');
      const bob = await signup(app, 'bobby');
      await request(app).patch('/users/me').set(bob.auth).send({ username: 'alice' }).expect(409);
      await request(app).patch('/users/me').set(bob.auth).send({ username: 'ab' }).expect(400);
      await request(app).patch('/users/me').set(bob.auth).send({ username: 'admin' }).expect(400);
      await request(app).patch('/users/me').set(bob.auth).send({ email: 'x@y.z' }).expect(400);
    });

    it('accepts a valid avatar image and rejects non-images', async () => {
      const alice = await signup(app, 'alice');
      const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
      const ok = await request(app).post('/users/me/avatar').set(alice.auth).attach('file', png, { filename: 'me.png', contentType: 'image/png' }).expect(200);
      expect(ok.body.avatarUrl).toContain(`/users/${alice.id}/avatar`);
      await request(app).get(`/users/${alice.id}/avatar`).set(alice.auth).expect(200).expect('Content-Type', /image\/png/);

      await request(app).post('/users/me/avatar').set(alice.auth).attach('file', Buffer.from('%PDF-1.4 hi'), { filename: 'a.pdf', contentType: 'application/pdf' }).expect(415);
    });
  });

  describe('search', () => {
    it('finds users by username prefix or name, excludes self and never exposes email', async () => {
      const alice = await signup(app, 'alice');
      await signup(app, 'alina');
      await signup(app, 'bobby');
      await request(app).post('/auth/google').send({ idToken: googleToken('nouser') }).expect(200); // no username yet

      const res = await request(app).get('/users/search').query({ q: 'ali' }).set(alice.auth).expect(200);
      expect(res.body.map((u: { username: string }) => u.username)).toEqual(['alina']);
      expect(JSON.stringify(res.body)).not.toContain('example.test');

      const none = await request(app).get('/users/search').query({ q: 'nouser' }).set(alice.auth).expect(200);
      expect(none.body).toEqual([]);
      const tooShort = await request(app).get('/users/search').query({ q: 'a' }).set(alice.auth).expect(200);
      expect(tooShort.body).toEqual([]);
    });
  });
});
