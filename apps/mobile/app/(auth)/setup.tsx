import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { AppText, Screen } from '../../src/components/ui';
import { ProfileForm } from '../../src/components/ProfileForm';
import { spacing } from '../../src/theme';

// The auth gate redirects to the tabs once the profile (username) exists.
export default function SetupScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: spacing.xl }} keyboardShouldPersistTaps="handled">
          <AppText variant="title">Set up your profile</AppText>
          <AppText muted style={{ marginTop: spacing.xs, marginBottom: spacing.xl }}>
            Choose how you appear in NUSA.
          </AppText>
          <ProfileForm submitLabel="Continue" onDone={() => undefined} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
