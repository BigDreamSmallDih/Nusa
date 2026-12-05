import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SUPPORT_EMAIL, type MeDTO, type UserSettings } from '@nusa/shared';
import { Avatar } from '../../src/components/Avatar';
import { Glass, useTabInset } from '../../src/components/glass';
import { FadeIn, PressableScale } from '../../src/components/motion';
import { AppText, Button, Screen, SectionHeader } from '../../src/components/ui';
import { VerifiedName } from '../../src/components/VerifiedBadge';
import { useAuth } from '../../src/features/auth/AuthContext';
import { api } from '../../src/services/api';
import { clearDownloads } from '../../src/services/files';
import { formatBytes } from '../../src/utils/format';
import { tap } from '../../src/utils/haptics';
import { radius, spacing, useTheme, type ThemeMode } from '../../src/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function IconBadge({ icon, bg }: { icon: IconName; bg: string }) {
  return (
    <View style={[styles.iconBadge, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={17} color="#FFFFFF" />
    </View>
  );
}

function InsetDivider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 58 }} />;
}

function ToggleRow({
  icon,
  iconBg,
  title,
  description,
  value,
  onChange,
}: {
  icon: IconName;
  iconBg: string;
  title: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <IconBadge icon={icon} bg={iconBg} />
      <View style={{ flex: 1, marginLeft: spacing.md, paddingRight: spacing.md }}>
        <AppText style={{ fontSize: 16 }}>{title}</AppText>
        {description ? (
          <AppText variant="caption" muted style={{ marginTop: 1 }}>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          tap();
          onChange(v);
        }}
        trackColor={{ true: colors.primary, false: colors.surface }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

function LinkRow({ icon, iconBg, title, onPress }: { icon: IconName; iconBg: string; title: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surface : 'transparent' }]}
    >
      <IconBadge icon={icon} bg={iconBg} />
      <AppText style={{ flex: 1, marginLeft: spacing.md, fontSize: 16 }}>{title}</AppText>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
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
        <FadeIn>
          <PressableScale scaleTo={0.985} onPress={() => router.push('/edit-profile')} accessibilityRole="button">
            <Glass blur rounded={radius.lg} style={styles.profile}>
              <Avatar name={user.displayName} url={user.avatarUrl} size={62} />
              <View style={{ marginLeft: spacing.md + 2, flex: 1 }}>
                <VerifiedName name={user.displayName} verified={user.verified} variant="heading" size={19} />
                <AppText muted style={{ marginTop: 1 }}>
                  @{user.username}
                </AppText>
                <AppText variant="caption" muted>
                  {user.email}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Glass>
          </PressableScale>
        </FadeIn>

        <SectionHeader title="Appearance" />
        <View style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {modes.map((m) => (
            <Pressable
              key={m.value}
              onPress={() => {
                tap();
                setMode(m.value);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === m.value }}
              style={[styles.segmentItem, mode === m.value && { backgroundColor: colors.primary }]}
            >
              <AppText variant="label" style={{ color: mode === m.value ? colors.onPrimary : colors.text }}>
                {m.label}
              </AppText>
            </Pressable>
          ))}
        </View>

        <Glass rounded={radius.lg} style={[styles.group, { marginTop: spacing.md }]}>
          <ToggleRow icon="sparkles" iconBg="#5856D6" title="Glass effects" description="Blur and glow. Turn off on slower phones to save battery." value={effects} onChange={setEffects} />
          <InsetDivider />
          <ToggleRow icon="phone-portrait-outline" iconBg="#007AFF" title="Haptic feedback" description="Small vibrations when you tap, send and long-press." value={haptics} onChange={setHaptics} />
        </Glass>

        <SectionHeader title="Notifications" />
        <Glass rounded={radius.lg} style={styles.group}>
          <ToggleRow icon="notifications" iconBg="#FF3B30" title="Message notifications" value={user.settings.notifyMessages} onChange={(v) => void update({ notifyMessages: v })} />
          <InsetDivider />
          <ToggleRow icon="eye-outline" iconBg="#FF9500" title="Show message previews" description="When off, notifications only say “New message”." value={user.settings.notifyPreview} onChange={(v) => void update({ notifyPreview: v })} />
        </Glass>

        <SectionHeader title="Privacy" />
        <Glass rounded={radius.lg} style={styles.group}>
          <ToggleRow icon="checkmark-done" iconBg="#34C759" title="Read receipts" description="If you turn this off, others won’t see when you read their messages." value={user.settings.showReadReceipts} onChange={(v) => void update({ showReadReceipts: v })} />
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
        <Glass rounded={radius.lg} style={styles.group}>
          <LinkRow icon="information-circle" iconBg="#5AC8FA" title="About NUSA" onPress={() => router.push('/about')} />
          <InsetDivider />
          <LinkRow icon="shield-checkmark" iconBg="#34C759" title="Privacy Policy" onPress={() => router.push('/legal/privacy')} />
          <InsetDivider />
          <LinkRow icon="document-text" iconBg="#8E8E93" title="Terms of Service" onPress={() => router.push('/legal/terms')} />
          <InsetDivider />
          <LinkRow icon="mail" iconBg="#007AFF" title="Contact support" onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=NUSA%20support`)} />
        </Glass>
        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.md }}>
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
  profile: { flexDirection: 'row', alignItems: 'center', padding: spacing.md + 2, marginHorizontal: spacing.lg },
  group: { marginHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md + 2, paddingVertical: 11 },
  iconBadge: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', marginHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, padding: 3 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.pill },
});
