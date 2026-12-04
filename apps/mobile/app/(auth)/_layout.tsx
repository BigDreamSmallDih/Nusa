import { Stack } from 'expo-router';

// Transparent so the app-wide glass backdrop shows through (a nested stack does not inherit the root options).
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} />;
}
