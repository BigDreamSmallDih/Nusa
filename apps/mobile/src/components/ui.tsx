import { Ionicons } from '@expo/vector-icons';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font, radius, spacing, useTheme } from '../theme';
import { tap } from '../utils/haptics';

type TextVariant = keyof typeof font;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function AppText({
  variant = 'body',
  muted,
  style,
  ...props
}: ComponentProps<typeof Text> & { variant?: TextVariant; muted?: boolean }) {
  const { colors } = useTheme();
  return <Text {...props} style={[font[variant], { color: muted ? colors.textMuted : colors.text }, style]} />;
}

export function Screen({
  children,
  edges = ['bottom'],
  style,
}: {
  children: ReactNode;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  style?: StyleProp<ViewStyle>;
}) {
  // Transparent on purpose: the app-wide glass backdrop is drawn once in the root layout.
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1 }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.rim },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    danger: { bg: colors.surface, fg: colors.danger, border: colors.danger },
  }[variant];
  const inactive = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (to: number) => Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive }}
      onPress={() => {
        tap();
        onPress();
      }}
      onPressIn={() => spring(0.96)}
      onPressOut={() => spring(1)}
      disabled={inactive}
      style={[styles.button, { backgroundColor: palette.bg, borderColor: palette.border, opacity: inactive ? 0.5 : 1, transform: [{ scale }] }, style]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={palette.fg} style={{ marginRight: spacing.sm }} /> : null}
          <Text style={[font.label, { color: palette.fg, fontSize: 16 }]}>{title}</Text>
        </>
      )}
    </AnimatedPressable>
  );
}

export function TextField({
  label,
  error,
  hint,
  style,
  ...props
}: TextInputProps & { label?: string; error?: string | null; hint?: string; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? (
        <AppText variant="label" muted style={{ marginBottom: spacing.xs }}>
          {label}
        </AppText>
      ) : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          styles.input,
          { color: colors.text, backgroundColor: colors.surface, borderColor: error ? colors.danger : focused ? colors.accent : colors.border },
          style,
        ]}
      />
      {error ? (
        <AppText variant="caption" style={{ color: colors.danger, marginTop: spacing.xs }}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function EmptyState({ icon, title, message }: { icon: ComponentProps<typeof Ionicons>['name']; title: string; message?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name={icon} size={34} color={colors.accent} />
      </View>
      <AppText variant="heading" style={{ marginTop: spacing.md, textAlign: 'center' }}>
        {title}
      </AppText>
      {message ? (
        <AppText muted style={{ marginTop: spacing.xs, textAlign: 'center' }}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />;
}

export function SectionHeader({ title }: { title: string }) {
  return (
    <AppText variant="caption" muted style={{ textTransform: 'uppercase', letterSpacing: 0.8, marginTop: spacing.xl, marginBottom: spacing.sm, marginHorizontal: spacing.lg }}>
      {title}
    </AppText>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
