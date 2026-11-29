import { Redirect } from 'expo-router';

// The auth gate in _layout.tsx moves signed-out users to the login screen.
export default function Index() {
  return <Redirect href="/(tabs)" />;
}
