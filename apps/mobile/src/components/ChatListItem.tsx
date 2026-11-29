import { Pressable, StyleSheet, View } from 'react-native';
import type { ConversationDTO } from '@nusa/shared';
import { spacing, radius, useTheme } from '../theme';
import { conversationTitle, formatListTime, messagePreview, peerOf } from '../utils/format';
import { Avatar } from './Avatar';
import { MessageStatusIcon } from './MessageStatusIcon';
import { AppText } from './ui';

export function ChatListItem({ conversation, myId, onPress }: { conversation: ConversationDTO; myId: string; onPress: () => void }) {
  const { colors } = useTheme();
  const title = conversationTitle(conversation, myId);
  const last = conversation.lastMessage;
  const peer = peerOf(conversation, myId);
  const mine = last?.senderId === myId;
  const senderName = last && conversation.type === 'GROUP' && !mine ? conversation.members.find((m) => m.user.id === last.senderId)?.user.displayName.split(' ')[0] : null;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surface : 'transparent' }]}>
      <Avatar name={title} url={peer?.avatarUrl} size={52} />
      <View style={styles.body}>
        <View style={styles.line}>
          <AppText variant="label" numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: conversation.unreadCount > 0 ? '700' : '600' }}>
            {title}
          </AppText>
          {conversation.lastMessageAt ? (
            <AppText variant="caption" style={{ color: conversation.unreadCount > 0 ? colors.primary : colors.textMuted }}>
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
          <AppText numberOfLines={1} muted style={{ flex: 1 }}>
            {last ? `${senderName ? `${senderName}: ` : ''}${messagePreview(last)}` : 'No messages yet'}
          </AppText>
          {conversation.unreadCount > 0 ? (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  body: { flex: 1, marginLeft: spacing.md, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center' },
  badge: { minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm },
});
