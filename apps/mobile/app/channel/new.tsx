import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { CHANNEL_DESCRIPTION_MAX, CHANNEL_NAME_MAX, USERNAME_REGEX } from '@nusa/shared';
import { Glass } from '../../src/components/glass';
import { Button, Screen, TextField } from '../../src/components/ui';
import { useCreateChannel } from '../../src/features/channels/hooks';
import { ApiError } from '../../src/services/api';
import { radius, spacing } from '../../src/theme';

export default function NewChannelScreen() {
  const router = useRouter();
  const create = useCreateChannel();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [description, setDescription] = useState('');

  const normalized = handle.trim().toLowerCase().replace(/^@/, '');
  const handleError = normalized.length > 0 && !USERNAME_REGEX.test(normalized) ? '3-24 characters: lowercase letters, digits, underscore. Must start with a letter.' : null;
  const canCreate = name.trim().length > 0 && USERNAME_REGEX.test(normalized);

  const submit = () =>
    create.mutate(
      { name: name.trim(), handle: normalized, description: description.trim() },
      {
        onSuccess: (channel) => router.replace(`/channel/${channel.id}`),
        onError: (err) => Alert.alert('Could not create channel', err instanceof ApiError ? err.message : 'Please try again.'),
      },
    );

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Glass rounded={radius.xl} style={{ padding: spacing.lg }}>
          <TextField label="Channel name" value={name} onChangeText={setName} maxLength={CHANNEL_NAME_MAX} autoCapitalize="words" />
          <TextField label="Handle" value={handle} onChangeText={setHandle} maxLength={25} placeholder="e.g. campus_news" error={handleError} hint="A short unique name for your channel." />
          <TextField label="Description" value={description} onChangeText={setDescription} maxLength={CHANNEL_DESCRIPTION_MAX} multiline style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: spacing.md }} />
          <Button title="Create channel" onPress={submit} loading={create.isPending} disabled={!canCreate} />
        </Glass>
      </ScrollView>
    </Screen>
  );
}
