import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ConversationDTO } from '@nusa/shared';
import { spacing, radius, useTheme } from '../theme';
import { conversationTitle, formatListTime, messagePreview, peerOf } from '../utils/format';
import { Avatar } from './Avatar';
import { MessageStatusIcon } from './MessageStatusIcon';
import { PressableScale } from './motion';
import { AppText } from './ui';
import { VerifiedBadge } from './VerifiedBadge';

interface Props {
  conversation: ConversationDTO;
  myId: string;
  pinned?: boolean;
  isLast?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}

function ChatListItemBase({ conversation, myId, pinned, isLast, onPress, onLongPress }: Props) {
  const { colors } = useTheme();
  const title = conversationTitle(conversation, myId);
  const last = conversation.lastMessage;
  const peer = peerOf(conversation, myId);
  const mine = last?.senderId === myId;
  const unread = conversation.unreadCount > 0;
  const senderName =
    last && conversation.type === 'GROUP' && !mine
      ? conversation.members.find((m) => m.user.id === last.senderId)?.user.displayName.split(' ')[0]
      : null;

  return (
    <PressableScale
      scaleTo={0.985}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityHint="Long press for more options"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <Avatar name={title} url={peer?.avatarUrl} size={54} />
      <View style={styles.bodyWrap}>
        <View style={styles.body}>
          <View style={styles.topLine}>
            <View style={styles.titleWrap}>
              <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1, fontSize: 16.5, fontWeight: '600' }}>
                {title}
              </AppText>
              {peer?.verified ? <VerifiedBadge size={15} /> : null}
            </View>
            {conversation.lastMessageAt ? (
              <AppText variant="caption" style={{ color: unread ? colors.accent : colors.textMuted, fontWeight: unread ? '600' : '400', marginLeft: spacing.sm }}>
                {formatListTime(conversation.lastMessageAt)}
              </AppText>
            ) : null}
          </View>
          <View style={styles.bottomLine}>
            {last && mine ? (
              <View style={{ marginRight: 4, marginTop: 1 }}>
                <MessageStatusIcon status={last.status} size={15} />
              </View>
            ) : null}
            <AppText numberOfLines={1} muted={!unread} style={{ flex: 1, fontSize: 14.5, lineHeight: 20 }}>
              {last ? `${senderName ? `${senderName}: ` : ''}${messagePreview(last)}` : 'No messages yet'}
            </AppText>
            {pinned ? <Ionicons name="pin" size={14} color={colors.textMuted} style={{ marginLeft: spacing.xs }} /> : null}
            {unread ? (
              <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                <AppText variant="caption" style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 11.5 }}>
                  {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
        {!isLast ? <View style={[styles.hairline, { backgroundColor: colors.border }]} /> : null}
      </View>
    </PressableScale>
  );
}

export const ChatListItem = memo(ChatListItemBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
  },
  bodyWrap: { flex: 1, marginLeft: spacing.md },
  body: { paddingVertical: 11, paddingRight: spacing.lg, gap: 3 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleWrap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  bottomLine: { flexDirection: 'row', alignItems: 'center' },
  badge: {
    minWidth: 21,
    height: 21,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs + 2,
  },
  hairline: { height: StyleSheet.hairlineWidth, width: '100%' },
});
