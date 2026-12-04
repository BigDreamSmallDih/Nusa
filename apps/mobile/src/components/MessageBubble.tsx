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
  /** Shown above incoming messages in group chats. */
  senderName?: string;
  senderVerified?: boolean;
  /** Display name of the author of the quoted message, when this is a reply. */
  replyAuthor?: string;
  onRetry?: (message: LocalMessage) => void;
  onLongPress?: (message: LocalMessage) => void;
  onOpenImage: (attachment: AttachmentDTO) => void;
}

function MessageBubbleBase({ message, mine, senderName, senderVerified, replyAuthor, onRetry, onLongPress, onOpenImage }: Props) {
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
    if (fresh) Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 6 }).start();
  }, [enter, fresh]);

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          alignItems: mine ? 'flex-end' : 'flex-start',
          opacity: enter,
          transform: [
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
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
        delayLongPress={300}
        accessibilityHint="Long press for message options"
        style={[
          styles.bubble,
          {
            backgroundColor: bg,
            borderColor: mine ? colors.rim : colors.border,
            borderBottomRightRadius: mine ? 6 : radius.lg,
            borderBottomLeftRadius: mine ? radius.lg : 6,
            opacity: sending ? 0.85 : 1,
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
          <Pressable key={a.id} disabled={!a.isImage} onPress={() => onOpenImage(a)} onLongPress={() => onLongPress?.(message)} delayLongPress={300}>
            <AttachmentView attachment={a} onMine={mine} onOpenImage={onOpenImage} />
          </Pressable>
        ))}
        {message.body ? (
          <AppText style={{ color: fg, marginTop: message.attachments.length ? spacing.xs : 0 }}>{message.body}</AppText>
        ) : null}
        <View style={styles.meta}>
          <AppText variant="caption" style={{ color: fg, opacity: 0.7 }}>
            {formatClock(message.createdAt)}
          </AppText>
          {mine ? (
            <View style={{ marginLeft: 4 }}>
              <MessageStatusIcon status={message.status} onMine />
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
  wrap: { paddingHorizontal: spacing.md, marginVertical: 2 },
  bubble: { maxWidth: '82%', borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  quote: { borderLeftWidth: 3, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 4, marginBottom: spacing.xs },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 2 },
  image: { width: 220, height: 220, borderRadius: radius.md },
  file: { flexDirection: 'row', alignItems: 'center', minWidth: 180, paddingVertical: spacing.xs },
});
