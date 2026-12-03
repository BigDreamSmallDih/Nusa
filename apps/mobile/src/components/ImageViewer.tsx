import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AttachmentDTO } from '@nusa/shared';
import { mediaUri } from '../config';
import { authHeaders } from '../services/api';
import { shareAttachment } from '../services/files';
import { spacing } from '../theme';
import { AppText } from './ui';

/** Full-screen image preview with a save/share action. */
export function ImageViewer({ attachment, onClose }: { attachment: AttachmentDTO | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (!attachment || busy) return;
    setBusy(true);
    try {
      await shareAttachment(attachment);
    } catch {
      Alert.alert('Could not open file', 'Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!attachment} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {attachment ? (
          <Image source={{ uri: mediaUri(attachment.url), headers: authHeaders() }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityLabel={attachment.fileName} />
        ) : null}
        <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={styles.round}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          <AppText numberOfLines={1} style={{ flex: 1, color: '#FFFFFF', marginHorizontal: spacing.md }}>
            {attachment?.fileName}
          </AppText>
          <Pressable onPress={() => void share()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Share image" style={styles.round}>
            <Ionicons name={busy ? 'hourglass-outline' : 'share-outline'} size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,1,20,0.96)' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingBottom: spacing.sm, backgroundColor: 'rgba(0,0,0,0.35)' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
});
