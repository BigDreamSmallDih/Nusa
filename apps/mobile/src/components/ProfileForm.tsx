import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { DISPLAY_NAME_MAX, MAX_AVATAR_BYTES, USERNAME_REGEX, type MeDTO } from '@nusa/shared';
import { useAuth } from '../features/auth/AuthContext';
import { ApiError, api } from '../services/api';
import { uploadFile } from '../services/upload';
import { radius, spacing, useTheme } from '../theme';
import { Avatar } from './Avatar';
import { Glass } from './glass';
import { AppText, Button, TextField } from './ui';
import { VerifiedBadge } from './VerifiedBadge';

/** Shared by first-run profile setup and the edit-profile screen. */
export function ProfileForm({ submitLabel, onDone }: { submitLabel: string; onDone: () => void }) {
  const { user, setUser } = useAuth();
  const { colors } = useTheme();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The server decides who is official; the app only reflects it.
  const isOfficial = Boolean(user?.verified);
  const normalized = username.trim().toLowerCase().replace(/^@/, '');
  const usernameError =
    normalized.length > 0 && !USERNAME_REGEX.test(normalized)
      ? '3-24 characters: lowercase letters, digits, underscore. Must start with a letter.'
      : null;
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
      <Pressable onPress={pickAvatar} disabled={uploading} style={styles.avatarWrap} accessibilityRole="button" accessibilityLabel="Change profile picture">
        <View>
          <Avatar name={displayName || 'You'} url={user?.avatarUrl} size={96} />
          <View style={[styles.cameraBadge, { backgroundColor: colors.primary, borderColor: colors.rim }]}>
            <Ionicons name="camera" size={15} color={colors.onPrimary} />
          </View>
        </View>
        <AppText variant="label" style={{ color: colors.accent, textAlign: 'center', marginTop: spacing.sm }}>
          {uploading ? 'Uploading…' : 'Edit photo'}
        </AppText>
        {isOfficial ? (
          <View style={[styles.officialPill, { backgroundColor: colors.surface, borderColor: colors.rim }]}>
            <AppText variant="caption" style={{ color: colors.text, fontWeight: '600' }}>
              Official NUSA Account
            </AppText>
            <VerifiedBadge size={14} />
          </View>
        ) : null}
      </Pressable>

      <Glass rounded={radius.xl} style={styles.card}>
        <TextField label="Display name" value={displayName} onChangeText={setDisplayName} maxLength={DISPLAY_NAME_MAX} autoCapitalize="words" />
        <TextField
          label="Username"
          value={username}
          onChangeText={(v) => {
            setUsername(v);
            if (error) setError(null);
          }}
          maxLength={25}
          placeholder={isOfficial ? 'e.g. nusa' : 'e.g. budi_santoso'}
          error={usernameError}
          hint={isOfficial ? 'Official account verified — reserved NUSA usernames are unlocked.' : 'People find you by this name.'}
        />
        {error ? (
          <AppText style={{ color: colors.danger, marginBottom: spacing.md }}>{error}</AppText>
        ) : null}
        <Button title={submitLabel} onPress={submit} loading={busy} disabled={!canSubmit} />
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  avatarWrap: { alignSelf: 'center', alignItems: 'center', marginBottom: spacing.xl },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  officialPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  card: { padding: spacing.lg },
});
