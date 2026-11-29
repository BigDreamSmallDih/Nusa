import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import type { MeDTO, UserSettings } from '@nusa/shared';
import { Avatar } from '../../src/components/Avatar';
import { AppText, Button, Divider, Screen, SectionHeader } from '../../src/components/ui';
import { useAuth } from '../../src/features/auth/AuthContext';
import { api } from '../../src/services/api';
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
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.border }} thumbColor="#FFFFFF" />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, mode, setMode } = useTheme();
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

  const modes: { value: ThemeMode; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
        <Pressable onPress={() => router.push('/edit-profile')} style={[styles.profile, { borderColor: colors.border }]} accessibilityRole="button">
          <Avatar name={user.displayName} url={user.avatarUrl} size={64} />
          <View style={{ marginLeft: spacing.lg, flex: 1 }}>
            <AppText variant="heading">{user.displayName}</AppText>
            <AppText muted>@{user.username}</AppText>
            <AppText variant="caption" muted>
              {user.email}
            </AppText>
          </View>
        </Pressable>

        <SectionHeader title="Appearance" />
        <View style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {modes.map((m) => (
            <Pressable key={m.value} onPress={() => setMode(m.value)} accessibilityRole="button" accessibilityState={{ selected: mode === m.value }} style={[styles.segmentItem, mode === m.value && { backgroundColor: colors.primary }]}>
              <AppText variant="label" style={{ color: mode === m.value ? colors.onPrimary : colors.text }}>
                {m.label}
              </AppText>
            </Pressable>
          ))}
        </View>

        <SectionHeader title="Notifications" />
        <ToggleRow title="Message notifications" value={user.settings.notifyMessages} onChange={(v) => void update({ notifyMessages: v })} />
        <Divider />
        <ToggleRow title="Show message previews" description="When off, notifications only say “New message”." value={user.settings.notifyPreview} onChange={(v) => void update({ notifyPreview: v })} />

        <SectionHeader title="Privacy" />
        <ToggleRow title="Read receipts" description="If you turn this off, others won’t see when you read their messages." value={user.settings.showReadReceipts} onChange={(v) => void update({ showReadReceipts: v })} />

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
  profile: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  segment: { flexDirection: 'row', marginHorizontal: spacing.lg, borderRadius: radius.md, borderWidth: 1, padding: 3 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md - 3 },
});
