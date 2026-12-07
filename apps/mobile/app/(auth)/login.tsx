import * as Google from 'expo-auth-session/providers/google';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { APP_TAGLINE } from '@nusa/shared';
import { Glass } from '../../src/components/glass';
import { AppText, Button, Screen, TextField } from '../../src/components/ui';
import { DEV_LOGIN_ENABLED, GOOGLE_ANDROID_CLIENT_ID, GOOGLE_CONFIGURED, GOOGLE_WEB_CLIENT_ID } from '../../src/config';
import { useAuth } from '../../src/features/auth/AuthContext';
import { extractIdToken } from '../../src/features/auth/google';
import { ApiError } from '../../src/services/api';
import { radius, spacing, useTheme } from '../../src/theme';

WebBrowser.maybeCompleteAuthSession();

const LOGO = require('../../assets/logo.png');

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.status === 401 ? 'Google sign-in was rejected. Please try again.' : err.message;
  return 'Could not sign in. Check your connection and try again.';
}

/** Separate component so the Google hook only runs when client IDs are configured. */
function GoogleSignIn() {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { colors } = useTheme();

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
  });

  useEffect(() => {
    if (!response) return;
    if (response.type === 'success') {
      const idToken = extractIdToken(response);
      if (!idToken) {
        setError('Google did not return an identity token.');
        return;
      }
      setBusy(true);
      // The server verifies this token with Google; the app never sends an email address on its own.
      signInWithGoogle(idToken)
        .catch((err) => setError(errorMessage(err)))
        .finally(() => setBusy(false));
    } else if (response.type === 'error') {
      setError('Google sign-in failed. Please try again.');
    }
  }, [response, signInWithGoogle]);

  return (
    <View>
      <Button title="Continue with Google" icon="logo-google" onPress={() => void promptAsync()} loading={busy} disabled={!request} />
      {error ? (
        <AppText style={{ color: colors.danger, marginTop: spacing.md, textAlign: 'center' }}>{error}</AppText>
      ) : null}
    </View>
  );
}

/** DEVELOPMENT ONLY: visible in dev builds when EXPO_PUBLIC_ENABLE_DEV_LOGIN=true. */
function DevLogin() {
  const { signInDev } = useAuth();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { colors } = useTheme();

  return (
    <View style={{ marginTop: spacing.xxl, paddingTop: spacing.xl, borderTopWidth: 1, borderTopColor: colors.border }}>
      <AppText variant="caption" muted style={{ marginBottom: spacing.md }}>
        DEVELOPMENT ONLY – bypasses Google. Requires ALLOW_DEV_LOGIN=true on the server.
      </AppText>
      <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <TextField label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
      <Button
        title="Dev login"
        variant="secondary"
        loading={busy}
        disabled={!email.includes('@') || !name.trim()}
        onPress={() => {
          setBusy(true);
          setError(null);
          signInDev(email.trim(), name.trim())
            .catch((err) => setError(errorMessage(err)))
            .finally(() => setBusy(false));
        }}
      />
      {error ? <AppText style={{ color: colors.danger, marginTop: spacing.md }}>{error}</AppText> : null}
    </View>
  );
}

/** Logo and tagline. Static, so it is memoised and never re-renders while the user types or signs in. */
const Hero = memo(function Hero() {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', marginBottom: spacing.xxl * 1.5 }}>
      <Image source={LOGO} style={{ width: 240, height: 80, tintColor: colors.text }} resizeMode="contain" accessibilityLabel="NUSA" />
      <AppText muted style={{ marginTop: spacing.md, letterSpacing: 0.4 }}>
        {APP_TAGLINE}
      </AppText>
    </View>
  );
});

/** Short fade + rise on the native thread; nothing on the JS thread is animated. */
function useEntrance() {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [progress]);
  return {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
  };
}

export default function LoginScreen() {
  const entrance = useEntrance();
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl }} keyboardShouldPersistTaps="handled">
          <Animated.View style={entrance}>
            <Hero />
            <Glass rounded={radius.xl} style={{ padding: spacing.xl }}>
              {GOOGLE_CONFIGURED ? (
                <GoogleSignIn />
              ) : (
                <AppText muted style={{ textAlign: 'center' }}>
                  Google sign-in is not configured in this build. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID.
                </AppText>
              )}
            </Glass>

            <AppText variant="caption" muted style={{ textAlign: 'center', marginTop: spacing.xl }}>
              By continuing you agree to the{' '}
              <AppText variant="caption" onPress={() => router.push('/legal/terms')} style={{ color: colors.accent, textDecorationLine: 'underline' }}>
                Terms of Service
              </AppText>{' '}
              and{' '}
              <AppText variant="caption" onPress={() => router.push('/legal/privacy')} style={{ color: colors.accent, textDecorationLine: 'underline' }}>
                Privacy Policy
              </AppText>
              . Text messages in one-to-one chats are end-to-end encrypted; groups, channels and files are protected in transit only.
            </AppText>

            {DEV_LOGIN_ENABLED ? <DevLogin /> : null}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
