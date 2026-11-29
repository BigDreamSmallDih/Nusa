import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import type { AttachmentDTO } from '@nusa/shared';
import { Avatar } from '../../src/components/Avatar';
import { Composer } from '../../src/components/Composer';
import { MessageBubble } from '../../src/components/MessageBubble';
import { AppText, EmptyState, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/features/auth/AuthContext';
import { flattenMessages } from '../../src/features/chats/cache';
import { markConversationRead, useConversation, useMessages, useSendMessage } from '../../src/features/chats/hooks';
import { useRealtime } from '../../src/features/chats/RealtimeProvider';
import { emitTyping } from '../../src/services/socket';
import { spacing, useTheme } from '../../src/theme';
import { conversationTitle, peerOf } from '../../src/utils/format';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { typingIn } = useRealtime();

  const conversation = useConversation(id);
  const messagesQuery = useMessages(id);
  const { send, retry } = useSendMessage(id);
  const messages = useMemo(() => flattenMessages(messagesQuery.data), [messagesQuery.data]);

  const conv = conversation.data;
  const myId = user!.id;
  const title = conv ? conversationTitle(conv, myId) : '';
  const peer = conv ? peerOf(conv, myId) : null;
  const isGroup = conv?.type === 'GROUP';
  const typingNames = typingIn(id)
    .map((uid) => conv?.members.find((m) => m.user.id === uid)?.user.displayName.split(' ')[0])
    .filter(Boolean);

  // Mark as read whenever a newer incoming message is on screen and the app is in the foreground.
  const newest = messages[0];
  const newestIncomingId = newest && newest.senderId !== myId && !newest.id.startsWith('local-') ? newest.id : null;
  const unread = conv?.unreadCount ?? 0;
  useEffect(() => {
    if (!id || (!newestIncomingId && unread === 0)) return;
    if (AppState.currentState === 'active') void markConversationRead(id);
  }, [id, newestIncomingId, unread]);

  const onSend = useCallback((body: string, attachments: AttachmentDTO[]) => void send(body, attachments), [send]);
  const onTyping = useCallback(() => void emitTyping(id), [id]);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable disabled={!isGroup} onPress={() => router.push(`/chat/info/${id}`)} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole={isGroup ? 'button' : 'header'}>
              {conv ? <Avatar name={title} url={peer?.avatarUrl} size={36} /> : null}
              <View style={{ marginLeft: spacing.sm }}>
                <AppText variant="label" style={{ fontSize: 16 }} numberOfLines={1}>
                  {title}
                </AppText>
                {typingNames.length > 0 ? (
                  <AppText variant="caption" style={{ color: colors.primary }}>
                    {typingNames.join(', ')} typing…
                  </AppText>
                ) : isGroup ? (
                  <AppText variant="caption" muted>
                    {conv?.members.length} members
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          ),
          headerRight: () =>
            isGroup ? (
              <Pressable onPress={() => router.push(`/chat/info/${id}`)} hitSlop={10} accessibilityLabel="Group info">
                <Ionicons name="information-circle-outline" size={24} color={colors.text} />
              </Pressable>
            ) : null,
        }}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        {messagesQuery.isLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            inverted
            data={messages}
            keyExtractor={(m) => m.clientId ?? m.id}
            keyboardShouldPersistTaps="handled"
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) void messagesQuery.fetchNextPage();
            }}
            ListFooterComponent={messagesQuery.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={{ margin: spacing.md }} /> : null}
            ListEmptyComponent={
              // The list is inverted, so the empty state is flipped back upright.
              <View style={{ transform: [{ scaleY: -1 }], flex: 1 }}>
                <EmptyState icon="chatbubble-outline" title="Say hello" message="Messages you send appear here." />
              </View>
            }
            renderItem={({ item, index }) => {
              const mine = item.senderId === myId;
              const older = messages[index + 1];
              // In groups, label the first message of a run from the same sender.
              const showName = isGroup && !mine && older?.senderId !== item.senderId;
              const name = showName ? conv?.members.find((m) => m.user.id === item.senderId)?.user.displayName : undefined;
              return <MessageBubble message={item} mine={mine} senderName={name} onRetry={() => void retry(item)} />;
            }}
          />
        )}
        <Composer onSend={onSend} onTyping={onTyping} />
      </KeyboardAvoidingView>
    </Screen>
  );
}
