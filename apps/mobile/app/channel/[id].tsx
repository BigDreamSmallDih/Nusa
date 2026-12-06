import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CHANNEL_POST_MAX, type ChannelPostDTO } from '@nusa/shared';
import { ChannelAvatar } from '../../src/components/ChannelAvatar';
import { Glass } from '../../src/components/glass';
import { FadeIn } from '../../src/components/motion';
import { AppText, Button, EmptyState, Screen } from '../../src/components/ui';
import { VerifiedName } from '../../src/components/VerifiedBadge';
import { markChannelRead, useChannel, useChannelPosts, useFollowChannel, usePostToChannel } from '../../src/features/channels/hooks';
import { ApiError } from '../../src/services/api';
import { radius, spacing, useTheme } from '../../src/theme';
import { dayLabel, formatClock } from '../../src/utils/format';
import { success } from '../../src/utils/haptics';

function PostCard({ post }: { post: ChannelPostDTO }) {
  return (
    <FadeIn distance={8} duration={220}>
      <Glass strong style={styles.post}>
        <AppText selectable style={{ fontSize: 15.5, lineHeight: 22 }}>
          {post.body}
        </AppText>
        <AppText variant="caption" muted style={{ alignSelf: 'flex-end', marginTop: spacing.xs }}>
          {dayLabel(post.createdAt)} · {formatClock(post.createdAt)}
        </AppText>
      </Glass>
    </FadeIn>
  );
}

export default function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const channel = useChannel(id);
  const posts = useChannelPosts(id);
  const follow = useFollowChannel(id);
  const post = usePostToChannel(id);
  const [draft, setDraft] = useState('');

  const c = channel.data;
  const newest = posts.data?.[0]?.id;
  useEffect(() => {
    if (c?.following) void markChannelRead(id);
  }, [id, c?.following, newest]);

  const send = () => {
    const body = draft.trim();
    if (!body) return;
    post.mutate(body, {
      onSuccess: () => {
        setDraft('');
        success();
      },
      onError: (err) => Alert.alert('Could not post', err instanceof ApiError ? err.message : 'Please try again.'),
    });
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen
        options={{
          headerTitle: () => (c ? <VerifiedName name={c.name} verified={c.verified} style={{ fontSize: 17, fontWeight: '600' }} size={18} /> : null),
        }}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {posts.isLoading || channel.isLoading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
        ) : (
          <FlatList
            inverted
            data={posts.data ?? []}
            keyExtractor={(p) => p.id}
            contentContainerStyle={{ padding: spacing.md, flexGrow: 1 }}
            renderItem={({ item }) => <PostCard post={item} />}
            ListEmptyComponent={
              <View style={{ transform: [{ scaleY: -1 }], flex: 1 }}>
                <EmptyState icon="megaphone-outline" title="No posts yet" message="News and updates will show up here." />
              </View>
            }
            ListFooterComponent={
              c ? (
                <FadeIn>
                  <Glass rounded={radius.xl} style={styles.info}>
                    <ChannelAvatar name={c.name} official={c.official} size={72} />
                    <View style={{ marginTop: spacing.md, alignItems: 'center' }}>
                      <VerifiedName name={c.name} verified={c.verified} variant="heading" size={20} />
                    </View>
                    <AppText variant="caption" muted style={{ marginTop: 2 }}>
                      {c.followerCount} {c.followerCount === 1 ? 'follower' : 'followers'} · @{c.handle}
                    </AppText>
                    {c.description ? (
                      <AppText muted style={{ textAlign: 'center', marginTop: spacing.md }}>
                        {c.description}
                      </AppText>
                    ) : null}
                    <Button
                      title={c.following ? 'Unfollow' : 'Follow'}
                      variant={c.following ? 'secondary' : 'primary'}
                      loading={follow.isPending}
                      onPress={() => follow.mutate(!c.following)}
                      style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}
                    />
                  </Glass>
                </FadeIn>
              ) : null
            }
          />
        )}
        {c?.canPost ? (
          <Glass strong style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Post an update"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={CHANNEL_POST_MAX}
              style={[styles.input, { color: colors.text }]}
              accessibilityLabel="Channel post"
            />
            <Pressable
              onPress={send}
              disabled={!draft.trim() || post.isPending}
              accessibilityRole="button"
              accessibilityLabel="Publish post"
              style={[styles.send, { backgroundColor: draft.trim() ? colors.primary : colors.surface }]}
            >
              {post.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Ionicons name="arrow-up" size={20} color={draft.trim() ? colors.onPrimary : colors.textMuted} />}
            </Pressable>
          </Glass>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  post: { padding: spacing.md, marginVertical: 4, borderRadius: radius.lg, alignSelf: 'stretch' },
  info: { padding: spacing.xl, alignItems: 'center', marginVertical: spacing.lg },
  composer: { flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: spacing.sm, marginBottom: spacing.xs, padding: spacing.sm },
  input: { flex: 1, maxHeight: 140, minHeight: 38, paddingHorizontal: spacing.md, paddingTop: 9, paddingBottom: 9, fontSize: 16 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.xs },
});
