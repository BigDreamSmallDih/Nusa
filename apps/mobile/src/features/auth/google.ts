/** The parts of an expo-auth-session success result that can carry the Google ID token. */
export interface GoogleAuthResult {
  params?: Record<string, string | undefined>;
  authentication?: { idToken?: string | null } | null;
}

/**
 * Web flows put the token in the redirect (`params.id_token`). Android uses the code flow, and the
 * hook exchanges the code itself, so the token arrives in `authentication.idToken` instead.
 */
export function extractIdToken(result: GoogleAuthResult): string | null {
  return result.params?.id_token || result.authentication?.idToken || null;
}
