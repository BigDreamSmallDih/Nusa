import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { notFound } from '../lib/errors';
import type { GoogleVerifier } from './google';
import { devLogin, loginWithGoogle, logout, refreshSession } from './auth.service';

const googleSchema = z.object({ idToken: z.string().min(20).max(4096) });
const refreshSchema = z.object({ refreshToken: z.string().min(20).max(512) });
const devSchema = z.object({ email: z.string().email().max(254), name: z.string().min(1).max(60) });

export function authRouter(verifier: GoogleVerifier): Router {
  const router = Router();

  router.post('/google', async (req, res) => {
    const { idToken } = googleSchema.parse(req.body);
    const profile = await verifier.verify(idToken);
    res.json(await loginWithGoogle(profile));
  });

  router.post('/refresh', async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    res.json(await refreshSession(refreshToken));
  });

  router.post('/logout', async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    await logout(refreshToken);
    res.status(204).end();
  });

  // DEVELOPMENT ONLY: skips Google. Rejected at startup in production, and 404 here unless enabled.
  router.post('/dev', async (req, res) => {
    if (!config.allowDevLogin) throw notFound('Route not found');
    const { email, name } = devSchema.parse(req.body);
    res.json(await devLogin(email, name));
  });

  return router;
}
