import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { setHapticsEnabled } from '../utils/haptics';

export interface Colors {
  background: string;
  /** Translucent panel fill (cards, inputs, list rows when pressed). */
  surface: string;
  /** Stronger panel fill for sheets and the tab bar. */
  surfaceStrong: string;
  border: string;
  /** Bright 1px edge that gives panels their "lit rim". */
  rim: string;
  text: string;
  textMuted: string;
  /** Fill for primary buttons, badges and the send button. */
  primary: string;
  onPrimary: string;
  /** Readable accent for text and icons on the background. */
  accent: string;
  bubbleMine: string;
  bubbleMineText: string;
  /** Secondary text (time) and quoted-reply fill inside my own bubbles. */
  bubbleMineMuted: string;
  bubbleMineSubtle: string;
  bubbleMineTick: string;
  bubbleTheirs: string;
  bubbleTheirsText: string;
  danger: string;
  success: string;
  tick: string;
  /** Three stops of the background gradient, top to bottom. */
  gradient: readonly [string, string, string];
}

/** NUSA dark background. */
export const DARK_BG = '#18181B';
/** NUSA light background. */
export const LIGHT_BG = '#F0F8FF';

// Monochrome: soft black (#18181B) with white, or alice white (#F0F8FF) with soft black.
const dark: Colors = {
  background: DARK_BG,
  surface: 'rgba(255,255,255,0.06)',
  surfaceStrong: 'rgba(39,39,42,0.94)',
  border: 'rgba(255,255,255,0.10)',
  rim: 'rgba(255,255,255,0.18)',
  text: '#FAFAFA',
  textMuted: '#A1A1AA',
  primary: '#F4F4F5',
  onPrimary: DARK_BG,
  accent: '#E4E4E7',
  bubbleMine: '#F4F4F5',
  bubbleMineText: DARK_BG,
  bubbleMineMuted: 'rgba(24,24,27,0.55)',
  bubbleMineSubtle: 'rgba(24,24,27,0.08)',
  bubbleMineTick: '#0284C7',
  bubbleTheirs: '#27272A',
  bubbleTheirsText: '#FAFAFA',
  danger: '#FF6B7A',
  success: '#4ADE80',
  tick: '#38BDF8',
  gradient: ['#1E1E22', DARK_BG, DARK_BG],
};

const light: Colors = {
  background: LIGHT_BG,
  surface: 'rgba(24,24,27,0.05)',
  surfaceStrong: 'rgba(255,255,255,0.94)',
  border: 'rgba(24,24,27,0.10)',
  rim: 'rgba(255,255,255,0.9)',
  text: DARK_BG,
  textMuted: '#52525B',
  primary: DARK_BG,
  onPrimary: LIGHT_BG,
  accent: '#27272A',
  bubbleMine: DARK_BG,
  bubbleMineText: LIGHT_BG,
  bubbleMineMuted: 'rgba(240,248,255,0.65)',
  bubbleMineSubtle: 'rgba(240,248,255,0.14)',
  bubbleMineTick: '#7DD3FC',
  bubbleTheirs: '#FFFFFF',
  bubbleTheirsText: DARK_BG,
  danger: '#D6334A',
  success: '#15803D',
  tick: '#0284C7',
  gradient: [LIGHT_BG, LIGHT_BG, '#E6F1FB'],
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const font = {
  title: { fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.3 },
  heading: { fontSize: 20, fontWeight: '600' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  label: { fontSize: 14, fontWeight: '500' as const },
  caption: { fontSize: 12, fontWeight: '400' as const },
};

export type ThemeMode = 'system' | 'light' | 'dark';

interface ThemeValue {
  colors: Colors;
  isDark: boolean;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** Blur and glow layers. Turn off for older phones or to save battery. */
  effects: boolean;
  setEffects: (on: boolean) => void;
  haptics: boolean;
  setHaptics: (on: boolean) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);
const MODE_KEY = 'nusa.themeMode';
const EFFECTS_KEY = 'nusa.effects';
const HAPTICS_KEY = 'nusa.haptics';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [effects, setEffectsState] = useState(true);
  const [haptics, setHapticsState] = useState(true);

  useEffect(() => {
    // One pass over storage at startup; each value is optional and falls back to the default.
    Promise.all([
      SecureStore.getItemAsync(MODE_KEY),
      SecureStore.getItemAsync(EFFECTS_KEY),
      SecureStore.getItemAsync(HAPTICS_KEY),
    ])
      .then(([m, e, h]) => {
        if (m === 'light' || m === 'dark' || m === 'system') setModeState(m);
        if (e === '0' || e === '1') setEffectsState(e === '1');
        if (h === '0' || h === '1') setHapticsState(h === '1');
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => setHapticsEnabled(haptics), [haptics]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    SecureStore.setItemAsync(MODE_KEY, next).catch(() => undefined);
  }, []);
  const setEffects = useCallback((on: boolean) => {
    setEffectsState(on);
    SecureStore.setItemAsync(EFFECTS_KEY, on ? '1' : '0').catch(() => undefined);
  }, []);
  const setHaptics = useCallback((on: boolean) => {
    setHapticsState(on);
    SecureStore.setItemAsync(HAPTICS_KEY, on ? '1' : '0').catch(() => undefined);
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const isDark = mode === 'system' ? system !== 'light' : mode === 'dark';
    return { colors: isDark ? dark : light, isDark, mode, setMode, effects, setEffects, haptics, setHaptics };
  }, [mode, system, setMode, effects, setEffects, haptics, setHaptics]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
