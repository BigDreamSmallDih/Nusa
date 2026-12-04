import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import { AppText } from './ui';

/** Blue check used on official accounts. */
export const VERIFIED_BLUE = '#1D9BF0';

export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <Ionicons
      name="checkmark-circle"
      size={size}
      color={VERIFIED_BLUE}
      accessibilityLabel="Verified official account"
      style={{ marginLeft: 4 }}
    />
  );
}

/** A name with the blue check after it when the account is verified. The name truncates, the check never does. */
export function VerifiedName({
  name,
  verified,
  size = 16,
  style,
  variant = 'label',
}: {
  name: string;
  verified?: boolean;
  size?: number;
  style?: StyleProp<TextStyle>;
  variant?: 'label' | 'heading' | 'caption' | 'body';
}) {
  return (
    <View style={styles.row}>
      <AppText variant={variant} numberOfLines={1} style={[{ flexShrink: 1 }, style]}>
        {name}
      </AppText>
      {verified ? <VerifiedBadge size={size} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
});
