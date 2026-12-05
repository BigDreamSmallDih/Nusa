import { StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';
import type { UserDTO } from '@nusa/shared';
import { radius, spacing, useTheme } from '../theme';
import { Avatar } from './Avatar';
import { PressableScale } from './motion';
import { AppText } from './ui';
import { VerifiedName } from './VerifiedBadge';

export function UserRow({ user, onPress, right, subtitle }: { user: UserDTO; onPress?: () => void; right?: ReactNode; subtitle?: string }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      scaleTo={0.985}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceStrong : colors.surface, borderColor: colors.border }]}
    >
      <Avatar name={user.displayName} url={user.avatarUrl} size={46} />
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <VerifiedName name={user.displayName} verified={user.verified} style={{ fontSize: 16, fontWeight: '600' }} />
        <AppText variant="caption" muted>
          {subtitle ?? (user.username ? `@${user.username}` : '')}
        </AppText>
      </View>
      {right}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginVertical: 3,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 3,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
