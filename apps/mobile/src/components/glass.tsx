import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, useTheme } from '../theme';
import { impact } from '../utils/haptics';
import { AppText } from './ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Soft radial glow built from stacked translucent circles (no SVG, no blur pass, drawn once). */
function Glow({ color, size, strength, style }: { color: string; size: number; strength: number; style: ViewStyle }) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      {Array.from({ length: 8 }, (_, i) => {
        const s = size * (1 - i * 0.11);
        return <View key={i} style={{ position: 'absolute', width: s, height: s, borderRadius: s / 2, backgroundColor: color, opacity: strength }} />;
      })}
    </View>
  );
}

/**
 * The single full-screen backdrop for the whole app: navy gradient plus two glows.
 * It is mounted once in the root layout, so screens stay transparent and cheap to render.
 */
export const GlassBackground = memo(function GlassBackground() {
  const { colors, isDark, effects } = useTheme();
  const { width } = useWindowDimensions();
  const strength = isDark ? 0.05 : 0.07;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <LinearGradient colors={colors.gradient} style={StyleSheet.absoluteFill} />
      {effects ? (
        <>
          <Glow color={colors.glow} size={width * 1.2} strength={strength} style={{ top: -width * 0.45, right: -width * 0.45 }} />
          <Glow color={colors.glow} size={width} strength={strength * 0.8} style={{ bottom: -width * 0.3, left: -width * 0.5 }} />
        </>
      ) : null}
    </View>
  );
});

interface GlassProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Real backdrop blur. Use sparingly (bars, sheets); list rows use plain translucency. */
  blur?: boolean;
  strong?: boolean;
  intensity?: number;
  rounded?: number;
}

/** A frosted panel: translucent fill, lit rim, optional backdrop blur (iOS). */
export function Glass({ children, style, blur = false, strong = false, intensity = 45, rounded = radius.lg }: GlassProps) {
  const { colors, isDark, effects } = useTheme();
  return (
    <View
      style={[
        { borderRadius: rounded, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: strong ? colors.surfaceStrong : colors.surface },
        style,
      ]}
    >
      {/*
        Real backdrop blur is iOS only. Android's experimental blur has crashed release builds, so
        Android gets the translucent fill plus lit rim instead, which looks close and costs nothing.
      */}
      {effects && blur && Platform.OS === 'ios' ? (
        <BlurView pointerEvents="none" tint={isDark ? 'dark' : 'light'} intensity={intensity} style={StyleSheet.absoluteFill} />
      ) : null}
      {effects ? (
        <LinearGradient
          pointerEvents="none"
          colors={[colors.rim, 'transparent']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { opacity: isDark ? 0.16 : 0.5, height: '55%' }]}
        />
      ) : null}
      {children}
    </View>
  );
}

const TAB_BAR_HEIGHT = 62;

/** Space a screen under the floating tab bar must leave at the bottom. */
export function useTabInset(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 16;
}

/** Style for the floating glass tab bar. */
export function useTabBarStyle(): ViewStyle {
  const insets = useSafeAreaInsets();
  return {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: Math.max(insets.bottom, 10),
    height: TAB_BAR_HEIGHT,
    borderRadius: radius.xl,
    borderTopWidth: 0,
    backgroundColor: 'transparent',
    elevation: 0,
    paddingBottom: 0,
    paddingTop: 0,
  };
}

/** Background layer for the tab bar. */
export function TabBarBackground() {
  return <Glass blur strong rounded={radius.xl} style={StyleSheet.absoluteFill} />;
}

const PULSE = Easing.inOut(Easing.quad);

/** Placeholder block that pulses on the native thread while content loads. */
export function Skeleton({ width, height, rounded = radius.sm, style }: { width: ViewStyle['width']; height: number; rounded?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 800, easing: PULSE, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 800, easing: PULSE, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ width, height, borderRadius: rounded, backgroundColor: colors.surface, opacity }, style]} />;
}

export function ChatListSkeleton({ rows = 7 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading chats" style={{ paddingTop: spacing.sm }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
          <Skeleton width={52} height={52} rounded={26} />
          <View style={{ flex: 1, marginLeft: spacing.md, gap: 8 }}>
            <Skeleton width={`${45 + ((i * 13) % 30)}%`} height={14} />
            <Skeleton width={`${60 + ((i * 7) % 30)}%`} height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function MessageListSkeleton() {
  const widths = [150, 210, 120, 190, 160];
  return (
    <View accessibilityLabel="Loading messages" style={{ flex: 1, justifyContent: 'flex-end', padding: spacing.md, gap: spacing.sm }}>
      {widths.map((w, i) => (
        <Skeleton key={i} width={w} height={40} rounded={radius.lg} style={{ alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />
      ))}
    </View>
  );
}

export interface SheetAction {
  label: string;
  icon: IconName;
  onPress: () => void;
  destructive?: boolean;
}

/** Bottom sheet of actions on a frosted panel (long-press menus). */
export function GlassSheet({ visible, title, actions, onClose }: { visible: boolean; title?: string; actions: SheetAction[]; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
      <View pointerEvents="box-none" style={[styles.sheetWrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <Glass blur strong rounded={radius.xl} style={{ paddingVertical: spacing.sm }}>
          {title ? (
            <AppText variant="caption" muted numberOfLines={1} style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
              {title}
            </AppText>
          ) : null}
          {actions.map((a) => (
            <Pressable
              key={a.label}
              accessibilityRole="button"
              onPress={() => {
                impact();
                onClose();
                a.onPress();
              }}
              style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: colors.surface }]}
            >
              <Ionicons name={a.icon} size={22} color={a.destructive ? colors.danger : colors.text} />
              <AppText style={{ marginLeft: spacing.md, color: a.destructive ? colors.danger : colors.text }}>{a.label}</AppText>
            </Pressable>
          ))}
        </Glass>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,1,30,0.55)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.md },
  sheetRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2 },
});
