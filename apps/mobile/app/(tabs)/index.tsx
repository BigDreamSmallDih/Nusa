import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, TextInput, View } from 'react-native';
import type { ConversationDTO } from '@nusa/shared';
import { FadeIn, staggerDelay, staggers } from '../../src/components/motion';
import { ChatListItem } from '../../src/components/ChatListItem';
import { ChatListSkeleton, GlassSheet, useTabInset, type SheetAction } from '../../src/components/glass';
import { AppText, Button, EmptyState, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useConversations } from '../../src/features/chats/hooks';
import { filterConversations, MAX_PINNED, orderConversations } from '../../src/features/chats/list';
import { togglePinnedChat, usePinnedChats } from '../../src/features/chats/pins';
import { spacing, useTheme } from '../../src/theme';
import { conversationTitle } from '../../src/utils/format';
import { impact, warning } from '../../src/utils/haptics';

export default function ChatsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const inset = useTabInset();
  const { data, isLoading, isError, refetch, isRefetching } = useConversations();
  const pinned = usePinnedChats();
  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState<ConversationDTO | null>(null);
  const myId = user!.id;

  const visible = useMemo(() => orderConversations(filterConversations(data ?? [], query, myId), pinned), [data, query, myId, pinned]);
  const pinnedSet = useMemo(() => new Set(pinned), [pinned]);

  const open = useCallback((id: string) => router.push(`/chat/${id}`), [router]);
  const openMenu = useCallback((c: ConversationDTO) => {
    impact();
    setMenuFor(c);
  }, []);

  const menuActions: SheetAction[] = menuFor
    ? [
        {
          label: pinnedSet.has(menuFor.id) ? 'Unpin chat' : 'Pin to top',
          icon: pinnedSet.has(menuFor.id) ? 'pin-outline' : 'pin',
          onPress: () => {
            if (!togglePinnedChat(menuFor.id)) warning();
          },
        },
        { label: 'Open chat', icon: 'chatbubble-outline', onPress: () => open(menuFor.id) },
      ]
    : [];

  return (
    <Screen edges={[]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/chat/new-group')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Create a group"
              style={{ paddingHorizontal: spacing.md }}
            >
              <Ionicons name="create-outline" size={24} color={colors.accent} />
            </Pressable>
          ),
        }}
      />
      {isLoading ? (
        <ChatListSkeleton />
      ) : isError ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
          <AppText muted style={{ marginBottom: spacing.md }}>
            Could not load your chats.
          </AppText>
          <Button title="Try again" variant="secondary" onPress={() => void refetch()} />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          windowSize={9}
          ListHeaderComponent={
            (data?.length ?? 0) > 0 ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginHorizontal: spacing.lg,
                  marginTop: spacing.xs,
                  marginBottom: spacing.sm,
                  paddingHorizontal: spacing.md,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <Ionicons name="search" size={17} color={colors.textMuted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search"
                  placeholderTextColor={colors.textMuted}
                  autoCorrect={false}
                  returnKeyType="search"
                  accessibilityLabel="Search chats"
                  style={{ flex: 1, minHeight: 38, marginLeft: spacing.sm, color: colors.text, fontSize: 16 }}
                />
                {query ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                    <Ionicons name="close-circle" size={17} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ) : null
          }
          renderItem={({ item, index }) => (
            <FadeIn delay={staggerDelay(index)} animate={staggers(index)} distance={8}>
              <ChatListItem
                conversation={item}
                myId={myId}
                pinned={pinnedSet.has(item.id)}
                isLast={index === visible.length - 1}
                onPress={() => open(item.id)}
                onLongPress={() => openMenu(item)}
              />
            </FadeIn>
          )}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.accent} />}
          contentContainerStyle={[{ paddingBottom: inset }, visible.length ? null : { flexGrow: 1 }]}
          ListEmptyComponent={
            query ? (
              <EmptyState icon="search-outline" title="No matching chats" message="Try a different name or word." />
            ) : (
              <EmptyState icon="chatbubble-ellipses-outline" title="No conversations yet" message="Open the People tab to find someone by username and say hello." />
            )
          }
        />
      )}
      <GlassSheet
        visible={!!menuFor}
        title={menuFor ? `${conversationTitle(menuFor, myId)}${pinned.length >= MAX_PINNED && !pinnedSet.has(menuFor.id) ? ` · ${MAX_PINNED} pins max` : ''}` : undefined}
        actions={menuActions}
        onClose={() => setMenuFor(null)}
      />
    </Screen>
  );
}
