import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlassBackground } from '../src/components/glass';
import { AppText, Button } from '../src/components/ui';
import { AuthProvider, useAuth } from '../src/features/auth/AuthContext';
import { RealtimeProvider } from '../src/features/chats/RealtimeProvider';
import { ThemeProvider, spacing, useTheme } from '../src/theme';

void SplashScreen.preventAutoHideAsync();

function Gate() {
  const { status, retry } = useAuth();
  const { colors, isDark } = useTheme();
  const segments = useSegments() as string[];
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading' || status === 'error') return;
    void SplashScreen.hideAsync();
    const group = segments[0];
    const inSetup = group === '(auth)' && segments[1] === 'setup';
    if (status === 'signedOut' && !(group === '(auth)' && segments[1] === 'login')) router.replace('/(auth)/login');
    else if (status === 'needsProfile' && !inSetup) router.replace('/(auth)/setup');
    else if (status === 'ready' && group === '(auth)') router.replace('/(tabs)');
  }, [status, segments, router]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (status === 'error') {
    void SplashScreen.hideAsync();
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        <AppText variant="heading">Can’t reach NUSA</AppText>
        <AppText muted style={{ textAlign: 'center', marginVertical: spacing.md }}>
          Check your connection and try again.
        </AppText>
        <Button title="Retry" onPress={retry} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: 'transparent' },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: 'transparent' },
          animation: 'fade_from_bottom',
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="chat/[id]" options={{ title: '' }} />
        <Stack.Screen name="chat/new-group" options={{ title: 'New group' }} />
        <Stack.Screen name="chat/info/[id]" options={{ title: 'Group info' }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Edit profile' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <RealtimeProvider>
              <GlassBackground />
              <Gate />
            </RealtimeProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
