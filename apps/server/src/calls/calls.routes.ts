import { Router } from 'express';
import { getIceServers } from './calls.service';

export const callsRouter = Router();

/** STUN/TURN servers a phone should use for a voice call. */
callsRouter.get('/ice', (_req, res) => {
  res.json({ iceServers: getIceServers() });
});
