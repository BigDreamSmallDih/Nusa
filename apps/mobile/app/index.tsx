import { Redirect } from 'expo-router';
import { useAuth } from '../src/features/auth/AuthContext';

/**
 * Entry route: send each auth state to its own screen. Sending everyone to the tabs first made a
 * signed-out start render the chat list without a user and crash before the gate could redirect.
 */
export default function Index() {
  const { status } = useAuth();
  if (status === 'signedOut') return <Redirect href="/(auth)/login" />;
  if (status === 'needsProfile') return <Redirect href="/(auth)/setup" />;
  if (status === 'ready') return <Redirect href="/(tabs)" />;
  return null;
}
