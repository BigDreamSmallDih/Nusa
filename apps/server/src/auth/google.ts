import { OAuth2Client } from 'google-auth-library';
import { unauthorized } from '../lib/errors';

export interface GoogleProfile {
  sub: string;
  email: string;
  name?: string;
}

export interface GoogleVerifier {
  verify(idToken: string): Promise<GoogleProfile>;
}

/**
 * Verifies Google ID tokens on the server (signature, issuer, expiry and audience).
 * The email address is only ever taken from a verified token, never from the client.
 */
export function createGoogleVerifier(clientIds: string[]): GoogleVerifier {
  const client = new OAuth2Client();
  return {
    async verify(idToken: string): Promise<GoogleProfile> {
      if (clientIds.length === 0) throw unauthorized('Google sign-in is not configured on this server');
      try {
        const ticket = await client.verifyIdToken({ idToken, audience: clientIds });
        const p = ticket.getPayload();
        if (!p?.sub || !p.email || p.email_verified !== true) throw new Error('unverified');
        return { sub: p.sub, email: p.email.toLowerCase(), name: p.name };
      } catch {
        throw unauthorized('Invalid Google credentials');
      }
    },
  };
}
