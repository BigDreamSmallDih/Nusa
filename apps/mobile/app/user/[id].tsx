import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import type { ComponentProps } from 'react';
import { Avatar } from '../../src/components/Avatar';
import { Glass, ProfileSkeleton } from '../../src/components/glass';
import { FadeIn } from '../../src/components/motion';
import { AppText, Button, EmptyState, Screen } from '../../src/components/ui';
import { VerifiedName } from '../../src/components/VerifiedBadge';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useCall } from '../../src/features/calls/CallProvider';
import { useStartDirectChat } from '../../src/features/chats/hooks';
import { ACTIVITY_META, useProfile } from '../../src/features/profile/hooks';
import { ApiError } from '../../src/services/api';
import { radius, spacing, useTheme } from '../../src/theme';

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { user: me } = useAuth();
  const profile = useProfile(id);
  const start = useStartDirectChat();
  const { startCall } = useCall();

  if (profile.isLoading) return <ProfileSkeleton />;
  const p = profile.data;
  if (!p) return <EmptyState icon="person-outline" title="Profile not found" message="This person may have left NUSA." />;

  const isMe = p.user.id === me?.id;
  const activity = p.activity;
  const meta = activity ? ACTIVITY_META[activity.type] : null;
  const activityLine = activity ? (meta?.verb ? `${meta.verb} ${activity.text}` : activity.text) : null;

  const message = () =>
    start.mutate(p.user.id, {
      onSuccess: (conv) => router.replace(`/chat/${conv.id}`),
      onError: (err) => Alert.alert('Could not open chat', err instanceof ApiError ? err.message : 'Please try again.'),
    });

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, alignItems: 'center' }}>
        <FadeIn style={{ alignItems: 'center', marginTop: spacing.lg }}>
          <View>
            <Avatar name={p.user.displayName} url={p.user.avatarUrl} size={110} />
            {p.online ? <View style={[styles.dot, { backgroundColor: colors.success, borderColor: colors.background }]} /> : null}
          </View>
          <View style={{ marginTop: spacing.md, alignItems: 'center' }}>
            <VerifiedName name={p.user.displayName} verified={p.user.verified} variant="heading" size={21} style={{ fontSize: 22, fontWeight: '700' }} />
          </View>
          <AppText muted>@{p.user.username}</AppText>
          {p.online !== null ? (
            <AppText variant="caption" style={{ color: p.online ? colors.success : colors.textMuted, marginTop: 2 }}>
              {p.online ? 'Online' : 'Offline'}
            </AppText>
          ) : null}
        </FadeIn>

        <FadeIn delay={90} style={{ alignSelf: 'stretch' }}>
          <Glass rounded={radius.lg} style={styles.card}>
            <AppText variant="caption" muted style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
              Activity
            </AppText>
            {activity && meta ? (
              <View style={styles.activity}>
                <View style={[styles.activityIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Ionicons name={meta.icon as ComponentProps<typeof Ionicons>['name']} size={20} color={colors.text} />
                </View>
                <AppText style={{ flex: 1, marginLeft: spacing.md, fontSize: 16 }}>{activityLine}</AppText>
              </View>
            ) : (
              <AppText muted style={{ marginTop: spacing.sm }}>
                {isMe ? 'You have not set an activity. Set one in Settings → Activity.' : `${p.user.displayName.split(' ')[0]} is not sharing an activity right now.`}
              </AppText>
            )}
          </Glass>
        </FadeIn>

        {!isMe ? (
          <FadeIn delay={160} style={{ alignSelf: 'stretch', marginTop: spacing.lg }}>
            <Button title="Message" icon="chatbubble-outline" onPress={message} loading={start.isPending} />
            <Button
              title="Voice call"
              icon="call-outline"
              variant="secondary"
              style={{ marginTop: spacing.md }}
              onPress={() =>
                start.mutate(p.user.id, {
                  // Calls are only allowed between people who already have a chat, so make sure one exists.
                  onSuccess: () => startCall(p.user),
                  onError: (err) => Alert.alert('Could not start the call', err instanceof ApiError ? err.message : 'Please try again.'),
                })
              }
            />
          </FadeIn>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, marginTop: spacing.xl },
  activity: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  activityIcon: { width: 40, height: 40, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 6, bottom: 6, width: 18, height: 18, borderRadius: 9, borderWidth: 3 },
});
