import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { REPLY_PREVIEW_LENGTH, type AttachmentDTO, type ReplyPreviewDTO } from '@nusa/shared';
import { Avatar } from '../../src/components/Avatar';
import { Composer, type ReplyDraft } from '../../src/components/Composer';
import { GlassSheet, MessageListSkeleton, type SheetAction } from '../../src/components/glass';
import { ImageViewer } from '../../src/components/ImageViewer';
import { MessageBubble } from '../../src/components/MessageBubble';
import { VerifiedName } from '../../src/components/VerifiedBadge';
import { AppText, EmptyState, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useCall } from '../../src/features/calls/CallProvider';
import { usePeerEncryption } from '../../src/features/e2ee/usePeerEncryption';
import { flattenMessages } from '../../src/features/chats/cache';
import { markConversationRead, useConversation, useMessages, useSendMessage } from '../../src/features/chats/hooks';
import { useRealtime } from '../../src/features/chats/RealtimeProvider';
import { emitTyping } from '../../src/services/socket';
import { radius, spacing, useTheme } from '../../src/theme';
import { conversationTitle, dayLabel, isDifferentDay, messagePreview, peerOf, replyText } from '../../src/utils/format';
import { impact, success } from '../../src/utils/haptics';
import type { LocalMessage } from '../../src/features/chats/cache';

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
  const { startCall, phase: callPhase } = useCall();
  const encrypted = usePeerEncryption(peer?.id);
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

  const [replyTo, setReplyTo] = useState<ReplyPreviewDTO | null>(null);
  const [menuFor, setMenuFor] = useState<LocalMessage | null>(null);
  const [viewing, setViewing] = useState<AttachmentDTO | null>(null);

  const nameOf = useCallback(
    (userId: string) => (userId === myId ? 'You' : (conv?.members.find((m) => m.user.id === userId)?.user.displayName ?? 'Someone')),
    [conv, myId],
  );

  const onSend = useCallback(
    (body: string, attachments: AttachmentDTO[]) => {
      void send(body, attachments, replyTo);
      setReplyTo(null);
    },
    [send, replyTo],
  );
  const onRetry = useCallback((m: LocalMessage) => void retry(m), [retry]);
  const onLongPress = useCallback((m: LocalMessage) => {
    impact();
    setMenuFor(m);
  }, []);

  const menuActions = useMemo<SheetAction[]>(() => {
    const m = menuFor;
    if (!m) return [];
    const actions: SheetAction[] = [];
    if (m.status === 'failed') actions.push({ label: 'Retry sending', icon: 'refresh-outline', onPress: () => void retry(m) });
    if (!m.id.startsWith('local-')) {
      actions.push({
        label: 'Reply',
        icon: 'return-up-back-outline',
        onPress: () => {
          const first = m.attachments[0];
          setReplyTo({
            id: m.id,
            senderId: m.senderId,
            body: m.body ? m.body.slice(0, REPLY_PREVIEW_LENGTH) : null,
            attachmentName: first?.fileName ?? null,
            attachmentIsImage: first?.isImage ?? false,
          });
        },
      });
    }
    if (m.body) {
      actions.push({
        label: 'Copy text',
        icon: 'copy-outline',
        onPress: () => {
          void Clipboard.setStringAsync(m.body ?? '').then(() => success());
        },
      });
    }
    return actions;
  }, [menuFor, retry]);

  const replyDraft: ReplyDraft | null = replyTo ? { id: replyTo.id, author: nameOf(replyTo.senderId), text: replyText(replyTo) } : null;
  const onTyping = useCallback(() => void emitTyping(id), [id]);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable disabled={!isGroup && !peer} onPress={() => (isGroup ? router.push(`/chat/info/${id}`) : peer && router.push(`/user/${peer.id}`))} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="button">
              {conv ? <Avatar name={title} url={peer?.avatarUrl} size={36} /> : null}
              <View style={{ marginLeft: spacing.sm }}>
                <VerifiedName name={title} verified={!isGroup && peer?.verified} style={{ fontSize: 16 }} />
                {typingNames.length > 0 ? (
                  <AppText variant="caption" style={{ color: colors.accent }}>
                    {typingNames.join(', ')} typing…
                  </AppText>
                ) : isGroup ? (
                  <AppText variant="caption" muted>
                    {conv?.members.length} members
                  </AppText>
                ) : encrypted ? (
                  <AppText variant="caption" muted>
                    <Ionicons name="lock-closed" size={10} color={colors.textMuted} /> End-to-end encrypted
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
            ) : peer ? (
              <Pressable disabled={callPhase !== 'idle'} onPress={() => startCall(peer)} hitSlop={10} accessibilityLabel="Voice call" accessibilityRole="button" style={{ opacity: callPhase !== 'idle' ? 0.4 : 1 }}>
                <Ionicons name="call-outline" size={23} color={colors.text} />
              </Pressable>
            ) : null,
        }}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        {messagesQuery.isLoading ? (
          <MessageListSkeleton />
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
            ListFooterComponent={
              <View>
                {messagesQuery.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ margin: spacing.md }} /> : null}
                {!isGroup && conv && encrypted !== undefined ? (
                  // The list is inverted, so the footer sits above the oldest message.
                  <View style={{ alignItems: 'center', marginHorizontal: spacing.xl, marginVertical: spacing.md }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceStrong, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md }}>
                      <Ionicons name={encrypted ? 'lock-closed' : 'lock-open-outline'} size={16} color={colors.textMuted} style={{ marginRight: spacing.sm }} />
                      <AppText variant="caption" muted style={{ flex: 1 }}>
                        {encrypted
                          ? 'Messages in this chat are end-to-end encrypted. Only you and this person can read them. Photos and files are not encrypted.'
                          : 'This chat is not end-to-end encrypted yet: it starts once both of you are on the latest version of NUSA.'}
                      </AppText>
                    </View>
                  </View>
                ) : null}
              </View>
            }
            contentContainerStyle={{ paddingVertical: spacing.sm }}
            initialNumToRender={15}
            windowSize={9}
            removeClippedSubviews={Platform.OS === 'android'}
            ListEmptyComponent={
              // The list is inverted, so the empty state is flipped back upright.
              <View style={{ transform: [{ scaleY: -1 }], flex: 1 }}>
                <EmptyState icon="chatbubble-outline" title="Say hello" message="Messages you send appear here." />
              </View>
            }
            renderItem={({ item, index }) => {
              const mine = item.senderId === myId;
              const older = messages[index + 1];
              const newer = messages[index - 1];
              // A day chip goes above the first message of each calendar day (the list is inverted, so "older" is index + 1).
              const showDay = !older || isDifferentDay(older.createdAt, item.createdAt);
              const isFirstInGroup = showDay || older?.senderId !== item.senderId;
              const isLastInGroup = !newer || isDifferentDay(item.createdAt, newer.createdAt) || newer.senderId !== item.senderId;
              // In groups, label the first message of a run from the same sender.
              const showName = isGroup && !mine && isFirstInGroup;
              const sender = showName ? conv?.members.find((m) => m.user.id === item.senderId)?.user : undefined;
              const name = sender?.displayName;
              return (
                <>
                  {showDay ? (
                    <View style={{ alignItems: 'center', marginVertical: spacing.md }}>
                      <View style={{ backgroundColor: colors.surfaceStrong, borderColor: colors.border, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4 }}>
                        <AppText variant="caption" muted style={{ fontWeight: '600', fontSize: 11.5 }}>
                          {dayLabel(item.createdAt)}
                        </AppText>
                      </View>
                    </View>
                  ) : null}
                  <MessageBubble
                    message={item}
                    mine={mine}
                    isFirstInGroup={isFirstInGroup}
                    isLastInGroup={isLastInGroup}
                    senderName={name}
                    senderVerified={sender?.verified}
                    replyAuthor={item.replyTo ? nameOf(item.replyTo.senderId) : undefined}
                    onRetry={onRetry}
                    onLongPress={onLongPress}
                    onOpenImage={setViewing}
                  />
                </>
              );
            }}
          />
        )}
        <Composer onSend={onSend} onTyping={onTyping} reply={replyDraft} onCancelReply={() => setReplyTo(null)} />
      </KeyboardAvoidingView>
      <GlassSheet visible={!!menuFor} title={menuFor ? messagePreview(menuFor) : undefined} actions={menuActions} onClose={() => setMenuFor(null)} />
      <ImageViewer attachment={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}
