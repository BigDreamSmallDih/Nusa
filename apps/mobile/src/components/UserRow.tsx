import { Pressable, StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';
import type { UserDTO } from '@nusa/shared';
import { radius, spacing, useTheme } from '../theme';
import { Avatar } from './Avatar';
import { AppText } from './ui';

export function UserRow({ user, onPress, right, subtitle }: { user: UserDTO; onPress?: () => void; right?: ReactNode; subtitle?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceStrong : colors.surface, borderColor: colors.border }]}
    >
      <Avatar name={user.displayName} url={user.avatarUrl} size={44} />
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <AppText variant="label" style={{ fontSize: 16 }}>
          {user.displayName}
        </AppText>
        <AppText variant="caption" muted>
          {subtitle ?? (user.username ? `@${user.username}` : '')}
        </AppText>
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginVertical: 3,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
