import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme';

const IOS_EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Fade and rise on mount, on the native thread. `delay` lets lists stagger their first rows.
 * Turned off together with the "Glass effects" setting so slower phones stay snappy.
 */
export function FadeIn({
  children,
  delay = 0,
  distance = 10,
  duration = 280,
  animate = true,
  style,
}: {
  children: ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  /** False renders the content as-is. Lists pass it for rows past the first screen, which would otherwise replay the entrance every time they scroll back into view. */
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { effects } = useTheme();
  const active = effects && animate;
  const progress = useRef(new Animated.Value(active ? 0 : 1)).current;
  useEffect(() => {
    if (!active) return;
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: IOS_EASE_OUT,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, delay, duration, active]);
  return (
    <Animated.View
      style={[
        style,
        { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Springy press feedback: the content shrinks subtly under the finger and bounces back like iOS. */
export function PressableScale({
  children,
  style,
  scaleTo = 0.98,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  /** A plain style, or a function of `{ pressed }` like Pressable's own style prop. */
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  scaleTo?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number) => Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 50, bounciness: 4 }).start();
  return (
    <Pressable
      {...props}
      onPressIn={(e) => {
        to(scaleTo);
        props.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        props.onPressOut?.(e);
      }}
    >
      {({ pressed }) => (
        <Animated.View style={[typeof style === 'function' ? style({ pressed }) : style, { transform: [{ scale }] }]}>{children}</Animated.View>
      )}
    </Pressable>
  );
}

/** Stagger helper: the first rows of a list cascade in smoothly, later ones appear instantly. */
export const staggerDelay = (index: number) => (index < 6 ? index * 30 : 0);
/** Only the first screenful of a list animates in. */
export const staggers = (index: number) => index < 8;
