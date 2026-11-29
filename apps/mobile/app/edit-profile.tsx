import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { ProfileForm } from '../src/components/ProfileForm';
import { Screen } from '../src/components/ui';
import { spacing } from '../src/theme';

export default function EditProfileScreen() {
  const router = useRouter();
  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: spacing.xl }} keyboardShouldPersistTaps="handled">
          <ProfileForm submitLabel="Save" onDone={() => router.back()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
