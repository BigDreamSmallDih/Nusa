import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import type { MeDTO, UserSettings } from '@nusa/shared';
import { Avatar } from '../../src/components/Avatar';
import { Glass, useTabInset } from '../../src/components/glass';
import { AppText, Button, Divider, Screen, SectionHeader } from '../../src/components/ui';
import { useAuth } from '../../src/features/auth/AuthContext';
import { api } from '../../src/services/api';
import { clearDownloads } from '../../src/services/files';
import { formatBytes } from '../../src/utils/format';
import { tap } from '../../src/utils/haptics';
import { radius, spacing, useTheme, type ThemeMode } from '../../src/theme';

function ToggleRow({ title, description, value, onChange }: { title: string; description?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <AppText>{title}</AppText>
        {description ? (
          <AppText variant="caption" muted>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch value={value} onValueChange={(v) => {
          tap();
          onChange(v);
        }} trackColor={{ true: colors.primary, false: colors.surface }} thumbColor="#FFFFFF" />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, mode, setMode, effects, setEffects, haptics, setHaptics } = useTheme();
  const inset = useTabInset();
  const { user, setUser, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const update = async (patch: Partial<UserSettings>) => {
    // Optimistic: flip the switch immediately and roll back if the server rejects it.
    const previous = user;
    setUser({ ...user, settings: { ...user.settings, ...patch } });
    try {
      setUser(await api<MeDTO>('/users/me', { method: 'PATCH', body: patch }));
    } catch {
      setUser(previous);
      Alert.alert('Could not save', 'Check your connection and try again.');
    }
  };

  const confirmSignOut = () =>
    Alert.alert('Log out?', 'You will need to sign in with Google again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          await signOut();
        },
      },
    ]);

  const freeSpace = () =>
    clearDownloads()
      .then((bytes) => Alert.alert('Downloads cleared', bytes > 0 ? `Freed ${formatBytes(bytes)}.` : 'Nothing to clear.'))
      .catch(() => Alert.alert('Could not clear downloads', 'Please try again.'));

  const modes: { value: ThemeMode; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={{ paddingBottom: inset, paddingTop: spacing.sm }}>
        <Pressable onPress={() => router.push('/edit-profile')} accessibilityRole="button">
        <Glass blur style={styles.profile}>
          <Avatar name={user.displayName} url={user.avatarUrl} size={64} />
          <View style={{ marginLeft: spacing.lg, flex: 1 }}>
            <AppText variant="heading">{user.displayName}</AppText>
            <AppText muted>@{user.username}</AppText>
            <AppText variant="caption" muted>
              {user.email}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Glass>
        </Pressable>

        <SectionHeader title="Appearance" />
        <View style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {modes.map((m) => (
            <Pressable key={m.value} onPress={() => {
                tap();
                setMode(m.value);
              }} accessibilityRole="button" accessibilityState={{ selected: mode === m.value }} style={[styles.segmentItem, mode === m.value && { backgroundColor: colors.primary }]}>
              <AppText variant="label" style={{ color: mode === m.value ? colors.onPrimary : colors.text }}>
                {m.label}
              </AppText>
            </Pressable>
          ))}
        </View>

        <Glass style={[styles.group, { marginTop: spacing.md }]}>
          <ToggleRow title="Glass effects" description="Blur and glow. Turn off on slower phones to save battery." value={effects} onChange={setEffects} />
          <Divider />
          <ToggleRow title="Haptic feedback" description="Small vibrations when you tap, send and long-press." value={haptics} onChange={setHaptics} />
        </Glass>

        <SectionHeader title="Notifications" />
        <Glass style={styles.group}>
        <ToggleRow title="Message notifications" value={user.settings.notifyMessages} onChange={(v) => void update({ notifyMessages: v })} />
        <Divider />
        <ToggleRow title="Show message previews" description="When off, notifications only say “New message”." value={user.settings.notifyPreview} onChange={(v) => void update({ notifyPreview: v })} />
        </Glass>

        <SectionHeader title="Privacy" />
        <Glass style={styles.group}>
        <ToggleRow title="Read receipts" description="If you turn this off, others won’t see when you read their messages." value={user.settings.showReadReceipts} onChange={(v) => void update({ showReadReceipts: v })} />
        </Glass>

        <SectionHeader title="Storage" />
        <View style={{ paddingHorizontal: spacing.lg }}>
          <Button title="Clear downloaded files" variant="secondary" icon="trash-outline" onPress={() => void freeSpace()} />
          <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
            Removes photos and documents NUSA saved on this phone for viewing. Your messages stay.
          </AppText>
        </View>

        <SectionHeader title="Account" />
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <Button title="Edit profile" variant="secondary" onPress={() => router.push('/edit-profile')} />
          <Button title="Log out" variant="danger" onPress={confirmSignOut} loading={signingOut} />
        </View>

        <SectionHeader title="About" />
        <View style={{ paddingHorizontal: spacing.lg }}>
          <AppText muted>NUSA {Constants.expoConfig?.version ?? ''} · Connect Beyond Boundaries.</AppText>
          <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
            Messages are encrypted in transit (HTTPS/TLS) but are not end-to-end encrypted.
          </AppText>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, marginHorizontal: spacing.lg },
  group: { marginHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  segment: { flexDirection: 'row', marginHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, padding: 3 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.pill },
});
