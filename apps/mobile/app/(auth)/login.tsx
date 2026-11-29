import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { APP_TAGLINE } from '@nusa/shared';
import { AppText, Button, Screen, TextField } from '../../src/components/ui';
import { DEV_LOGIN_ENABLED, GOOGLE_ANDROID_CLIENT_ID, GOOGLE_CONFIGURED, GOOGLE_WEB_CLIENT_ID } from '../../src/config';
import { useAuth } from '../../src/features/auth/AuthContext';
import { ApiError } from '../../src/services/api';
import { spacing, useTheme } from '../../src/theme';

WebBrowser.maybeCompleteAuthSession();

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
      const idToken = response.params.id_token;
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

export default function LoginScreen() {
  const { colors } = useTheme();
  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: spacing.xxl * 1.5 }}>
            <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}>
              <AppText style={{ color: '#FFFFFF', fontSize: 36, fontWeight: '700' }}>N</AppText>
            </View>
            <AppText variant="title" style={{ marginTop: spacing.lg, letterSpacing: 4 }}>
              NUSA
            </AppText>
            <AppText muted style={{ marginTop: spacing.xs }}>
              {APP_TAGLINE}
            </AppText>
          </View>

          {GOOGLE_CONFIGURED ? (
            <GoogleSignIn />
          ) : (
            <AppText muted style={{ textAlign: 'center' }}>
              Google sign-in is not configured in this build. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID.
            </AppText>
          )}

          <AppText variant="caption" muted style={{ textAlign: 'center', marginTop: spacing.xl }}>
            By continuing you agree to use NUSA responsibly. Messages are protected in transit with TLS; they are not end-to-end encrypted.
          </AppText>

          {DEV_LOGIN_ENABLED ? <DevLogin /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
