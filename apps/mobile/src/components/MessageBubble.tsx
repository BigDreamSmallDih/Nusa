import { Ionicons } from '@expo/vector-icons';
import { memo, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import type { AttachmentDTO } from '@nusa/shared';
import { mediaUri } from '../config';
import type { LocalMessage } from '../features/chats/cache';
import { authHeaders } from '../services/api';
import { shareAttachment } from '../services/files';
import { radius, spacing, useTheme } from '../theme';
import { formatBytes, formatClock, replyText } from '../utils/format';
import { MessageStatusIcon } from './MessageStatusIcon';
import { AppText } from './ui';
import { VerifiedName } from './VerifiedBadge';

function AttachmentView({ attachment, onMine, onOpenImage }: { attachment: AttachmentDTO; onMine: boolean; onOpenImage: (a: AttachmentDTO) => void }) {
  const { colors } = useTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const fg = onMine ? colors.bubbleMineText : colors.bubbleTheirsText;

  if (attachment.isImage && !imageFailed) {
    return (
      <Image
        source={{ uri: mediaUri(attachment.url), headers: authHeaders() }}
        onError={() => setImageFailed(true)}
        style={styles.image}
        resizeMode="cover"
        accessibilityLabel={attachment.fileName}
      />
    );
  }
  return (
    <Pressable
      onPress={() => shareAttachment(attachment).catch(() => Alert.alert('Could not open file', 'Check your connection and try again.'))}
      style={styles.file}
      accessibilityRole="button"
    >
      <Ionicons name="document-text-outline" size={28} color={fg} />
      <View style={{ flex: 1, marginLeft: spacing.sm }}>
        <AppText numberOfLines={1} style={{ color: fg, fontWeight: '600' }}>
          {attachment.fileName}
        </AppText>
        <AppText variant="caption" style={{ color: fg, opacity: 0.75 }}>
          {formatBytes(attachment.sizeBytes)}
        </AppText>
      </View>
    </Pressable>
  );
}

interface Props {
  message: LocalMessage;
  mine: boolean;
  /** First message in a consecutive run from the same sender. */
  isFirstInGroup?: boolean;
  /** Last message in a consecutive run from the same sender (gets the WhatsApp iOS tail corner). */
  isLastInGroup?: boolean;
  /** Shown above incoming messages in group chats. */
  senderName?: string;
  senderVerified?: boolean;
  /** Display name of the author of the quoted message, when this is a reply. */
  replyAuthor?: string;
  onRetry?: (message: LocalMessage) => void;
  onLongPress?: (message: LocalMessage) => void;
  onOpenImage: (attachment: AttachmentDTO) => void;
}

function MessageBubbleBase({
  message,
  mine,
  isFirstInGroup = true,
  isLastInGroup = true,
  senderName,
  senderVerified,
  replyAuthor,
  onRetry,
  onLongPress,
  onOpenImage,
}: Props) {
  const { colors } = useTheme();
  const bg = mine ? colors.bubbleMine : colors.bubbleTheirs;
  const fg = mine ? colors.bubbleMineText : colors.bubbleTheirsText;
  const failed = message.status === 'failed';
  const sending = message.status === 'sending';
  const image = message.attachments.find((a) => a.isImage);

  // Only messages that just arrived (or are being sent) pop in; history that scrolls into view stays still.
  const fresh = useRef(message.status === 'sending' || Date.now() - Date.parse(message.createdAt) < 4000).current;
  const enter = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  useEffect(() => {
    if (fresh) Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 26, bounciness: 5 }).start();
  }, [enter, fresh]);

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          alignItems: mine ? 'flex-end' : 'flex-start',
          marginTop: isFirstInGroup ? 6 : 1.5,
          marginBottom: isLastInGroup ? 2 : 1.5,
          opacity: enter,
          transform: [
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
      ]}
    >
      <Pressable
        onPress={() => {
          if (failed) onRetry?.(message);
          else if (image && !message.body) onOpenImage(image);
        }}
        onLongPress={sending ? undefined : () => onLongPress?.(message)}
        delayLongPress={280}
        accessibilityHint="Long press for message options"
        style={({ pressed }) => [
          styles.bubble,
          {
            backgroundColor: bg,
            borderColor: mine ? colors.rim : colors.border,
            borderRadius: 18,
            borderBottomRightRadius: mine && isLastInGroup ? 4 : 18,
            borderBottomLeftRadius: !mine && isLastInGroup ? 4 : 18,
            opacity: sending ? 0.85 : pressed ? 0.92 : 1,
          },
        ]}
      >
        {senderName ? (
          <View style={{ marginBottom: 2 }}>
            <VerifiedName name={senderName} verified={senderVerified} variant="caption" size={13} style={{ color: colors.accent, fontWeight: '700' }} />
          </View>
        ) : null}
        {message.replyTo ? (
          <View style={[styles.quote, { backgroundColor: mine ? 'rgba(255,255,255,0.14)' : colors.surface, borderLeftColor: colors.accent }]}>
            <AppText variant="caption" numberOfLines={1} style={{ color: colors.accent, fontWeight: '700' }}>
              {replyAuthor ?? 'Message'}
            </AppText>
            <AppText variant="caption" numberOfLines={2} style={{ color: fg, opacity: 0.85 }}>
              {replyText(message.replyTo)}
            </AppText>
          </View>
        ) : null}
        {message.attachments.map((a) => (
          <Pressable key={a.id} disabled={!a.isImage} onPress={() => onOpenImage(a)} onLongPress={() => onLongPress?.(message)} delayLongPress={280}>
            <AttachmentView attachment={a} onMine={mine} onOpenImage={onOpenImage} />
          </Pressable>
        ))}
        {message.body ? (
          <AppText style={{ color: fg, fontSize: 15.5, lineHeight: 21, marginTop: message.attachments.length ? spacing.xs : 0 }}>{message.body}</AppText>
        ) : null}
        <View style={styles.meta}>
          <AppText variant="caption" style={{ color: fg, opacity: 0.68, fontSize: 11 }}>
            {formatClock(message.createdAt)}
          </AppText>
          {mine ? (
            <View style={{ marginLeft: 3 }}>
              <MessageStatusIcon status={message.status} size={13.5} onMine />
            </View>
          ) : null}
        </View>
      </Pressable>
      {failed ? (
        <AppText variant="caption" style={{ color: colors.danger, marginTop: 2 }}>
          Not sent. Tap to retry.
        </AppText>
      ) : null}
    </Animated.View>
  );
}

export const MessageBubble = memo(MessageBubbleBase);

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md },
  bubble: { maxWidth: '80%', borderWidth: 1, paddingHorizontal: 12, paddingTop: 7, paddingBottom: 6 },
  quote: { borderLeftWidth: 3.5, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 5, marginBottom: spacing.xs },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 2 },
  image: { width: 224, height: 224, borderRadius: 12 },
  file: { flexDirection: 'row', alignItems: 'center', minWidth: 180, paddingVertical: spacing.xs },
});
