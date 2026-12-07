import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import type { ChannelDTO } from '@nusa/shared';
import { ChannelAvatar } from '../../src/components/ChannelAvatar';
import { ChatListSkeleton, useTabInset } from '../../src/components/glass';
import { FadeIn, PressableScale, staggerDelay, staggers } from '../../src/components/motion';
import { AppText, Button, EmptyState, Screen, SectionHeader } from '../../src/components/ui';
import { VerifiedName } from '../../src/components/VerifiedBadge';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useChannels, useDiscoverChannels, useFollowChannel } from '../../src/features/channels/hooks';
import { spacing, useTheme } from '../../src/theme';
import { formatListTime } from '../../src/utils/format';

function ChannelRow({ channel, onPress }: { channel: ChannelDTO; onPress: () => void }) {
  const { colors } = useTheme();
  const unread = channel.unreadCount > 0;
  return (
    <PressableScale scaleTo={0.985} onPress={onPress} accessibilityRole="button" style={styles.row}>
      <ChannelAvatar name={channel.name} official={channel.official} size={54} />
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <View style={styles.line}>
          <VerifiedName name={channel.name} verified={channel.verified} style={{ fontSize: 16.5, fontWeight: '600' }} />
          <View style={{ flex: 1 }} />
          {channel.lastPost ? (
            <AppText variant="caption" style={{ color: unread ? colors.accent : colors.textMuted }}>
              {formatListTime(channel.lastPost.createdAt)}
            </AppText>
          ) : null}
        </View>
        <View style={[styles.line, { marginTop: 3 }]}>
          <AppText numberOfLines={1} muted={!unread} style={{ flex: 1, fontSize: 14.5 }}>
            {channel.lastPost ? channel.lastPost.body : channel.description || 'No posts yet'}
          </AppText>
          {unread ? (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
              <AppText variant="caption" style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 11.5 }}>
                {channel.unreadCount > 99 ? '99+' : channel.unreadCount}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

function DiscoverRow({ channel, onPress }: { channel: ChannelDTO; onPress: () => void }) {
  const follow = useFollowChannel(channel.id);
  return (
    <PressableScale scaleTo={0.985} onPress={onPress} accessibilityRole="button" style={styles.row}>
      <ChannelAvatar name={channel.name} official={channel.official} size={46} />
      <View style={{ flex: 1, marginLeft: spacing.md, marginRight: spacing.sm }}>
        <VerifiedName name={channel.name} verified={channel.verified} style={{ fontSize: 16, fontWeight: '600' }} />
        <AppText variant="caption" muted numberOfLines={1}>
          {channel.followerCount} {channel.followerCount === 1 ? 'follower' : 'followers'}
        </AppText>
      </View>
      <Button title="Follow" variant="secondary" loading={follow.isPending} onPress={() => follow.mutate(true)} style={{ minHeight: 38, paddingHorizontal: spacing.md }} />
    </PressableScale>
  );
}

export default function ChannelsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const inset = useTabInset();
  const { user } = useAuth();
  const followed = useChannels();
  const discover = useDiscoverChannels();

  const refreshing = followed.isRefetching || discover.isRefetching;
  const refresh = () => {
    void followed.refetch();
    void discover.refetch();
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen
        options={{
          headerRight: () =>
            user?.verified ? (
              <Pressable onPress={() => router.push('/channel/new')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Create a channel" style={{ paddingHorizontal: spacing.md }}>
                <Ionicons name="add-circle-outline" size={26} color={colors.accent} />
              </Pressable>
            ) : null,
        }}
      />
      <FlatList
        data={followed.data ?? []}
        keyExtractor={(c) => c.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
        contentContainerStyle={{ paddingBottom: inset, flexGrow: 1 }}
        renderItem={({ item, index }) => (
          <FadeIn delay={staggerDelay(index)} animate={staggers(index)} distance={8}>
            <ChannelRow channel={item} onPress={() => router.push(`/channel/${item.id}`)} />
          </FadeIn>
        )}
        ListEmptyComponent={
          followed.isLoading ? (
            <ChatListSkeleton rows={4} label="Loading channels" />
          ) : (
            <EmptyState icon="megaphone-outline" title="No channels yet" message="Follow a channel to get news and updates here." />
          )
        }
        ListFooterComponent={
          (discover.data?.length ?? 0) > 0 ? (
            <View>
              <SectionHeader title="Find channels" />
              {discover.data!.map((c) => (
                <DiscoverRow key={c.id} channel={c} onPress={() => router.push(`/channel/${c.id}`)} />
              ))}
            </View>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 11 },
  line: { flexDirection: 'row', alignItems: 'center' },
  badge: { minWidth: 21, height: 21, borderRadius: 999, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm },
});
