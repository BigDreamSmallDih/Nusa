import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ALLOWED_UPLOAD_MIME, MAX_ATTACHMENTS_PER_MESSAGE, MAX_MESSAGE_LENGTH, MAX_UPLOAD_BYTES, type AttachmentDTO } from '@nusa/shared';
import { ApiError } from '../services/api';
import { uploadFile, type LocalFile } from '../services/upload';
import { radius, spacing, useTheme } from '../theme';
import { formatBytes } from '../utils/format';
import { impact } from '../utils/haptics';
import { Glass } from './glass';
import { AppText } from './ui';

interface Pending {
  key: string;
  name: string;
  progress: number;
  attachment?: AttachmentDTO;
  error?: string;
}

export interface ReplyDraft {
  id: string;
  author: string;
  text: string;
}

export function Composer({
  onSend,
  onTyping,
  reply,
  onCancelReply,
}: {
  onSend: (body: string, attachments: AttachmentDTO[]) => void;
  onTyping?: () => void;
  /** Message being replied to; shown as a quote bar above the input. */
  reply?: ReplyDraft | null;
  onCancelReply?: () => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const lastTyping = useRef(0);

  const uploading = pending.some((p) => !p.attachment && !p.error);
  const ready = pending.filter((p) => p.attachment).map((p) => p.attachment!);
  const canSend = !uploading && (text.trim().length > 0 || ready.length > 0);

  const sendScale = useRef(new Animated.Value(canSend ? 1 : 0.9)).current;
  useEffect(() => {
    Animated.spring(sendScale, {
      toValue: canSend ? 1 : 0.9,
      useNativeDriver: true,
      speed: 45,
      bounciness: 8,
    }).start();
  }, [canSend, sendScale]);

  const upload = async (file: LocalFile, size?: number) => {
    if (size && size > MAX_UPLOAD_BYTES) {
      Alert.alert('File too large', `Files can be up to ${formatBytes(MAX_UPLOAD_BYTES)}.`);
      return;
    }
    if (!ALLOWED_UPLOAD_MIME.includes(file.mimeType)) {
      Alert.alert('Unsupported file', 'Send images, PDF, text, CSV, or Office documents.');
      return;
    }
    if (pending.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      Alert.alert('Too many attachments', `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`);
      return;
    }
    const key = `${Date.now()}-${Math.random()}`;
    setPending((p) => [...p, { key, name: file.name, progress: 0 }]);
    try {
      const attachment = await uploadFile<AttachmentDTO>('/media', file, (progress) =>
        setPending((p) => p.map((x) => (x.key === key ? { ...x, progress } : x))),
      );
      setPending((p) => p.map((x) => (x.key === key ? { ...x, progress: 1, attachment } : x)));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Upload failed';
      setPending((p) => p.map((x) => (x.key === key ? { ...x, error: message } : x)));
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    await upload({ uri: a.uri, name: a.fileName ?? 'photo.jpg', mimeType: a.mimeType ?? 'image/jpeg' }, a.fileSize);
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    await upload({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/octet-stream' }, a.size);
  };

  const attach = () =>
    Alert.alert('Attach', undefined, [
      { text: 'Photo', onPress: () => void pickImage() },
      { text: 'Document', onPress: () => void pickDocument() },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const handleChange = (value: string) => {
    setText(value);
    const now = Date.now();
    if (onTyping && value.length > 0 && now - lastTyping.current > 2500) {
      lastTyping.current = now;
      onTyping();
    }
  };

  const send = () => {
    if (!canSend) return;
    impact();
    onSend(text, ready);
    setText('');
    setPending([]);
  };

  return (
    <Glass blur strong rounded={radius.xl} style={styles.container}>
      {reply ? (
        <View style={[styles.replyBar, { backgroundColor: colors.surface, borderLeftColor: colors.accent }]}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" numberOfLines={1} style={{ color: colors.accent, fontWeight: '700' }}>
              {reply.author}
            </AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {reply.text}
            </AppText>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel reply">
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : null}
      {pending.length > 0 ? (
        <View style={styles.pendingRow}>
          {pending.map((p) => (
            <View key={p.key} style={[styles.chip, { backgroundColor: colors.surface, borderColor: p.error ? colors.danger : colors.border }]}>
              <Ionicons
                name={p.error ? 'alert-circle' : p.attachment ? 'checkmark-circle' : 'cloud-upload-outline'}
                size={16}
                color={p.error ? colors.danger : p.attachment ? colors.success : colors.textMuted}
              />
              <AppText variant="caption" numberOfLines={1} style={{ maxWidth: 120, marginLeft: 4 }}>
                {p.error ? p.error : p.attachment ? p.name : `${p.name} ${Math.round(p.progress * 100)}%`}
              </AppText>
              <Pressable hitSlop={8} onPress={() => setPending((all) => all.filter((x) => x.key !== p.key))} accessibilityLabel={`Remove ${p.name}`}>
                <Ionicons name="close" size={16} color={colors.textMuted} style={{ marginLeft: 6 }} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.row}>
        <Pressable onPress={attach} hitSlop={8} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Attach a file">
          <Ionicons name="add" size={28} color={colors.accent} />
        </Pressable>
        <TextInput
          value={text}
          onChangeText={handleChange}
          placeholder="Message"
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={MAX_MESSAGE_LENGTH}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />
        <Animated.View style={{ transform: [{ scale: sendScale }] }}>
          <Pressable
            onPress={send}
            disabled={!canSend}
            style={[
              styles.send,
              {
                backgroundColor: canSend ? colors.primary : colors.surface,
                borderColor: canSend ? colors.rim : colors.border,
                opacity: canSend ? 1 : 0.6,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            <Ionicons name="arrow-up" size={20} color={canSend ? colors.onPrimary : colors.textMuted} />
          </Pressable>
        </Animated.View>
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  container: { marginHorizontal: spacing.sm, marginBottom: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 7 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3.5,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    marginBottom: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  iconButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 38,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 9,
    paddingBottom: 9,
    fontSize: 16,
  },
  send: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.xs + 2, marginBottom: 1 },
  pendingRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.xs, paddingBottom: spacing.sm, gap: spacing.xs },
  chip: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4 },
});
