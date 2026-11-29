import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator } from 'react-native';
import type { LocalStatus } from '../features/chats/cache';
import { useTheme } from '../theme';

/** Delivery indicator for messages sent by the current user. */
export function MessageStatusIcon({ status, size = 14, onMine }: { status: LocalStatus; size?: number; onMine?: boolean }) {
  const { colors } = useTheme();
  const muted = onMine ? 'rgba(255,255,255,0.7)' : colors.textMuted;
  switch (status) {
    case 'sending':
      return <ActivityIndicator size="small" color={muted} style={{ transform: [{ scale: 0.6 }] }} />;
    case 'failed':
      return <Ionicons name="alert-circle" size={size + 2} color={colors.danger} />;
    case 'sent':
      return <Ionicons name="checkmark" size={size} color={muted} />;
    case 'delivered':
      return <Ionicons name="checkmark-done" size={size} color={muted} />;
    case 'read':
      return <Ionicons name="checkmark-done" size={size} color={onMine ? '#9CC0FF' : colors.tick} />;
  }
}
