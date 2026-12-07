import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlassBackground } from '../src/components/glass';
import { AppText, Button } from '../src/components/ui';
import { API_URL_MISSING } from '../src/config';
import { installCrashLog, takeLastCrash } from '../src/services/crashLog';
import { AuthProvider, useAuth } from '../src/features/auth/AuthContext';
import { CallProvider } from '../src/features/calls/CallProvider';
import { RealtimeProvider } from '../src/features/chats/RealtimeProvider';
import { ThemeProvider, spacing, useTheme } from '../src/theme';

void SplashScreen.preventAutoHideAsync();
installCrashLog();

/** Rendered by expo-router when a screen throws, instead of closing the app. Providers are gone here, so no theme. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: '#18181B', padding: 24, justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginBottom: 8 }}>NUSA hit a problem</Text>
      <ScrollView style={{ maxHeight: 260, marginBottom: 16 }}>
        <Text selectable style={{ color: 'rgba(255,255,255,0.8)' }}>
          {error.message}
        </Text>
      </ScrollView>
      <Text onPress={() => void retry()} style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600', padding: 12, textAlign: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 14 }}>
        Try again
      </Text>
    </View>
  );
}

function Gate() {
  const { status, retry } = useAuth();
  const { colors, isDark } = useTheme();
  const segments = useSegments() as string[];
  const router = useRouter();

  useEffect(() => {
    void takeLastCrash().then((text) => {
      if (text) Alert.alert('NUSA closed unexpectedly last time', text);
    });
  }, []);

  useEffect(() => {
    if (status === 'loading' || status === 'error') return;
    void SplashScreen.hideAsync();
    const group = segments[0];
    // Returning from Google's sign-in page: let the login screen finish the sign-in first.
    if (group === 'oauthredirect') return;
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
        <AppText variant="heading">{API_URL_MISSING ? 'Server address missing' : 'Can’t reach NUSA'}</AppText>
        <AppText muted style={{ textAlign: 'center', marginVertical: spacing.md }}>
          {API_URL_MISSING
            ? 'This build was made without EXPO_PUBLIC_API_URL. Add it in the Expo environment variables and build again.'
            : 'Check your connection and try again.'}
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
          animation: 'slide_from_right',
          animationDuration: 260,
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="oauthredirect" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="chat/[id]" options={{ title: '' }} />
        <Stack.Screen name="chat/new-group" options={{ title: 'New group', animation: 'fade_from_bottom' }} />
        <Stack.Screen name="chat/info/[id]" options={{ title: 'Group info' }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Edit profile', animation: 'fade_from_bottom' }} />
        <Stack.Screen name="about" options={{ title: 'About NUSA' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity' }} />
        <Stack.Screen name="channel/[id]" options={{ title: '' }} />
        <Stack.Screen name="channel/new" options={{ title: 'New channel', animation: 'fade_from_bottom' }} />
        <Stack.Screen name="user/[id]" options={{ title: '' }} />
        <Stack.Screen name="legal/privacy" options={{ title: 'Privacy Policy' }} />
        <Stack.Screen name="legal/terms" options={{ title: 'Terms of Service' }} />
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
              <CallProvider>
                <GlassBackground />
                <Gate />
              </CallProvider>
            </RealtimeProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
