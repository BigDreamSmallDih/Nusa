import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import type { AttachmentDTO } from '@nusa/shared';
import { mediaUri } from '../config';
import type { LocalMessage } from '../features/chats/cache';
import { authHeaders } from '../services/api';
import { radius, spacing, useTheme } from '../theme';
import { formatBytes, formatClock } from '../utils/format';
import { MessageStatusIcon } from './MessageStatusIcon';
import { AppText } from './ui';

/** Downloads through the authenticated endpoint into the cache, then hands the file to the share sheet. */
async function openAttachment(a: AttachmentDTO) {
  try {
    const target = `${FileSystem.cacheDirectory}${a.id}-${a.fileName.replace(/[^\w.\-]+/g, '_')}`;
    const info = await FileSystem.getInfoAsync(target);
    if (!info.exists) {
      const res = await FileSystem.downloadAsync(mediaUri(a.url), target, { headers: authHeaders() });
      if (res.status !== 200) throw new Error(`status ${res.status}`);
    }
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(target, { mimeType: a.mimeType });
  } catch {
    Alert.alert('Could not open file', 'Check your connection and try again.');
  }
}

function AttachmentView({ attachment, onMine }: { attachment: AttachmentDTO; onMine: boolean }) {
  const { colors } = useTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const fg = onMine ? colors.bubbleMineText : colors.bubbleTheirsText;

  if (attachment.isImage && !imageFailed) {
    return (
      <Pressable onPress={() => openAttachment(attachment)}>
        <Image
          source={{ uri: mediaUri(attachment.url), headers: authHeaders() }}
          onError={() => setImageFailed(true)}
          style={styles.image}
          resizeMode="cover"
          accessibilityLabel={attachment.fileName}
        />
      </Pressable>
    );
  }
  return (
    <Pressable onPress={() => openAttachment(attachment)} style={styles.file} accessibilityRole="button">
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

export function MessageBubble({
  message,
  mine,
  senderName,
  onRetry,
}: {
  message: LocalMessage;
  mine: boolean;
  /** Shown above incoming messages in group chats. */
  senderName?: string;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const bg = mine ? colors.bubbleMine : colors.bubbleTheirs;
  const fg = mine ? colors.bubbleMineText : colors.bubbleTheirsText;
  const failed = message.status === 'failed';

  return (
    <View style={[styles.wrap, { alignItems: mine ? 'flex-end' : 'flex-start' }]}>
      <Pressable
        disabled={!failed}
        onPress={onRetry}
        style={[styles.bubble, { backgroundColor: bg, borderBottomRightRadius: mine ? 4 : radius.lg, borderBottomLeftRadius: mine ? radius.lg : 4 }]}
      >
        {senderName ? (
          <AppText variant="caption" style={{ color: colors.primary, fontWeight: '700', marginBottom: 2 }}>
            {senderName}
          </AppText>
        ) : null}
        {message.attachments.map((a) => (
          <AttachmentView key={a.id} attachment={a} onMine={mine} />
        ))}
        {message.body ? (
          <AppText selectable style={{ color: fg, marginTop: message.attachments.length ? spacing.xs : 0 }}>
            {message.body}
          </AppText>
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md, marginVertical: 2 },
  bubble: { maxWidth: '82%', borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 2 },
  image: { width: 220, height: 220, borderRadius: radius.md },
  file: { flexDirection: 'row', alignItems: 'center', minWidth: 180, paddingVertical: spacing.xs },
});
