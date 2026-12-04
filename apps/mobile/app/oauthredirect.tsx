import { useRouter } from 'expo-router';
import { useEffect } from 'react';

/**
 * Google sends the user back to nusa://oauthredirect. expo-auth-session reads that link itself;
 * this route only exists so the router does not show "Unmatched Route" and then steps away,
 * leaving the login screen (which is waiting for the result) mounted underneath.
 */
export default function OAuthRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);
  return null;
}
