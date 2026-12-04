import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ConversationDTO } from '@nusa/shared';
import { spacing, radius, useTheme } from '../theme';
import { conversationTitle, formatListTime, messagePreview, peerOf } from '../utils/format';
import { Avatar } from './Avatar';
import { MessageStatusIcon } from './MessageStatusIcon';
import { AppText } from './ui';
import { VerifiedBadge } from './VerifiedBadge';

interface Props {
  conversation: ConversationDTO;
  myId: string;
  pinned?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}

function ChatListItemBase({ conversation, myId, pinned, onPress, onLongPress }: Props) {
  const { colors } = useTheme();
  const title = conversationTitle(conversation, myId);
  const last = conversation.lastMessage;
  const peer = peerOf(conversation, myId);
  const mine = last?.senderId === myId;
  const unread = conversation.unreadCount > 0;
  const senderName = last && conversation.type === 'GROUP' && !mine ? conversation.members.find((m) => m.user.id === last.senderId)?.user.displayName.split(' ')[0] : null;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityHint="Long press for more options"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surfaceStrong : colors.surface, borderColor: unread ? colors.rim : colors.border },
      ]}
    >
      <Avatar name={title} url={peer?.avatarUrl} size={52} />
      <View style={styles.body}>
        <View style={styles.line}>
          {pinned ? <Ionicons name="pin" size={13} color={colors.accent} style={{ marginRight: 4 }} /> : null}
          <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1, fontSize: 16, fontWeight: unread ? '700' : '600' }}>
            {title}
          </AppText>
          {peer?.verified ? <VerifiedBadge size={15} /> : null}
          <View style={{ flex: 1 }} />
          {conversation.lastMessageAt ? (
            <AppText variant="caption" style={{ color: unread ? colors.accent : colors.textMuted }}>
              {formatListTime(conversation.lastMessageAt)}
            </AppText>
          ) : null}
        </View>
        <View style={styles.line}>
          {last && mine ? (
            <View style={{ marginRight: spacing.xs }}>
              <MessageStatusIcon status={last.status} />
            </View>
          ) : null}
          <AppText numberOfLines={1} muted={!unread} style={{ flex: 1 }}>
            {last ? `${senderName ? `${senderName}: ` : ''}${messagePreview(last)}` : 'No messages yet'}
          </AppText>
          {unread ? (
            <View style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.rim }]}>
              <AppText variant="caption" style={{ color: colors.onPrimary, fontWeight: '700' }}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export const ChatListItem = memo(ChatListItemBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginVertical: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  body: { flex: 1, marginLeft: spacing.md, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center' },
  badge: { minWidth: 22, height: 22, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm },
});
