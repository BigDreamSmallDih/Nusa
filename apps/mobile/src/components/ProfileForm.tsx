import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { DISPLAY_NAME_MAX, MAX_AVATAR_BYTES, USERNAME_REGEX, type MeDTO } from '@nusa/shared';
import { useAuth } from '../features/auth/AuthContext';
import { ApiError, api } from '../services/api';
import { uploadFile } from '../services/upload';
import { spacing, useTheme } from '../theme';
import { Avatar } from './Avatar';
import { AppText, Button, TextField } from './ui';

/** Shared by first-run profile setup and the edit-profile screen. */
export function ProfileForm({ submitLabel, onDone }: { submitLabel: string; onDone: () => void }) {
  const { user, setUser } = useAuth();
  const { colors } = useTheme();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalized = username.trim().toLowerCase().replace(/^@/, '');
  const usernameError = normalized.length > 0 && !USERNAME_REGEX.test(normalized) ? '3-24 characters: lowercase letters, digits, underscore. Must start with a letter.' : null;
  const canSubmit = displayName.trim().length > 0 && USERNAME_REGEX.test(normalized);

  const pickAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_AVATAR_BYTES) {
      Alert.alert('Image too large', 'Choose a picture smaller than 3 MB.');
      return;
    }
    setUploading(true);
    try {
      const me = await uploadFile<MeDTO>('/users/me/avatar', {
        uri: asset.uri,
        name: asset.fileName ?? 'avatar.jpg',
        mimeType: asset.mimeType ?? 'image/jpeg',
      });
      setUser(me);
    } catch (err) {
      Alert.alert('Could not upload picture', err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await api<MeDTO>('/users/me', { method: 'PATCH', body: { displayName: displayName.trim(), username: normalized } });
      setUser(me);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your profile. Check your connection.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Pressable onPress={pickAvatar} disabled={uploading} style={{ alignSelf: 'center', marginBottom: spacing.xl }} accessibilityRole="button" accessibilityLabel="Change profile picture">
        <Avatar name={displayName || 'You'} url={user?.avatarUrl} size={96} />
        <AppText variant="label" style={{ color: colors.primary, textAlign: 'center', marginTop: spacing.sm }}>
          {uploading ? 'Uploading…' : 'Change picture'}
        </AppText>
      </Pressable>
      <TextField label="Display name" value={displayName} onChangeText={setDisplayName} maxLength={DISPLAY_NAME_MAX} autoCapitalize="words" />
      <TextField label="Username" value={username} onChangeText={setUsername} maxLength={25} placeholder="e.g. budi_santoso" error={usernameError} hint="People find you by this name." />
      {error ? (
        <AppText style={{ color: colors.danger, marginBottom: spacing.md }}>{error}</AppText>
      ) : null}
      <Button title={submitLabel} onPress={submit} loading={busy} disabled={!canSubmit} />
    </View>
  );
}
