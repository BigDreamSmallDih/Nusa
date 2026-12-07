import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { FIND_CODE_TTL_MINUTES, type MeDTO, type UserSettings } from '@nusa/shared';
import { Glass } from '../src/components/glass';
import { FadeIn } from '../src/components/motion';
import { AppText, Button, Screen, SectionHeader } from '../src/components/ui';
import { useAuth } from '../src/features/auth/AuthContext';
import { useCreateFindCode, useFindCode } from '../src/features/profile/hooks';
import { ApiError, api } from '../src/services/api';
import { radius, spacing, useTheme } from '../src/theme';
import { success, tap } from '../src/utils/haptics';

function ToggleRow({ title, description, value, onChange }: { title: string; description: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <AppText style={{ fontSize: 16 }}>{title}</AppText>
        <AppText variant="caption" muted style={{ marginTop: 1 }}>
          {description}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          tap();
          onChange(v);
        }}
        trackColor={{ true: colors.primary, false: colors.surface }}
        thumbColor={value ? colors.onPrimary : colors.textMuted}
      />
    </View>
  );
}

function minutesLeft(iso: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 60_000));
}

export default function PrivacyScreen() {
  const { colors } = useTheme();
  const { user, setUser } = useAuth();
  const code = useFindCode();
  const create = useCreateFindCode();
  const [now, setNow] = useState(Date.now());
  const [fresh, setFresh] = useState<{ code: string; expiresAt: string } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!user) return null;

  const update = async (patch: Partial<UserSettings>) => {
    // Optimistic, rolled back if the server says no.
    const previous = user;
    setUser({ ...user, settings: { ...user.settings, ...patch } });
    try {
      setUser(await api<MeDTO>('/users/me', { method: 'PATCH', body: patch }));
    } catch {
      setUser(previous);
      Alert.alert('Could not save', 'Check your connection and try again.');
    }
  };

  const active = fresh ?? code.data ?? null;
  const left = active ? minutesLeft(active.expiresAt, now) : 0;
  const liveCode = active && left > 0 ? active : null;
  const live = liveCode !== null;

  const generate = () =>
    create.mutate(undefined, {
      onSuccess: (c) => {
        setFresh(c);
        success();
      },
      onError: (err) => Alert.alert('Could not create a code', err instanceof ApiError ? err.message : 'Please try again.'),
    });

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
        <FadeIn>
          <Glass rounded={radius.lg}>
            <ToggleRow
              title="Appear in search"
              description="When off, people cannot find you by name or username. They can still reach you with a one-time code."
              value={user.settings.discoverable}
              onChange={(v) => void update({ discoverable: v })}
            />
            <View style={[styles.hairline, { backgroundColor: colors.border }]} />
            <ToggleRow
              title="Show activity and online status"
              description="Lets people see your activity and whether you are online on your profile."
              value={user.settings.showActivity}
              onChange={(v) => void update({ showActivity: v })}
            />
            <View style={[styles.hairline, { backgroundColor: colors.border }]} />
            <ToggleRow
              title="Read receipts"
              description="If you turn this off, others won’t see when you read their messages."
              value={user.settings.showReadReceipts}
              onChange={(v) => void update({ showReadReceipts: v })}
            />
          </Glass>
        </FadeIn>

        <SectionHeader title="One-time code" />
        <FadeIn delay={90}>
          <Glass rounded={radius.lg} style={{ padding: spacing.lg, alignItems: 'center' }}>
            <AppText muted style={{ textAlign: 'center' }}>
              Give this code to someone and they can find you once, even if you are hidden from search.
            </AppText>
            <View style={[styles.codeBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <AppText selectable style={[styles.code, { color: live ? colors.text : colors.textMuted }]} accessibilityLabel="One-time code">
                {liveCode ? liveCode.code : 'N-•••••'}
              </AppText>
            </View>
            <AppText variant="caption" muted style={{ marginBottom: spacing.md }}>
              {live ? `Works once · expires in ${left} min` : `Valid for ${FIND_CODE_TTL_MINUTES} minutes and works one time only`}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.md, alignSelf: 'stretch' }}>
              <Button title={live ? 'New code' : 'Generate code'} onPress={generate} loading={create.isPending} style={{ flex: 1 }} />
              {live ? (
                <Button
                  title="Copy"
                  variant="secondary"
                  icon="copy-outline"
                  onPress={() => void Clipboard.setStringAsync(liveCode?.code ?? '').then(() => success())}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', marginTop: spacing.md }}>
              <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
              <AppText variant="caption" muted style={{ flex: 1, marginLeft: 6 }}>
                Making a new code cancels the old one. Others enter it in the People tab.
              </AppText>
            </View>
          </Glass>
        </FadeIn>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md + 2, paddingVertical: 12 },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: spacing.md + 2 },
  codeBox: { marginVertical: spacing.lg, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  code: { fontSize: 34, fontWeight: '700', letterSpacing: 3 },
});
