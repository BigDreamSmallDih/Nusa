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
  /** Bright 1px edge that gives glass its "lit rim". */
  rim: string;
  text: string;
  textMuted: string;
  /** Fill for primary buttons and the send button. */
  primary: string;
  onPrimary: string;
  /** Readable accent for text and icons on the background. */
  accent: string;
  navy: string;
  bubbleMine: string;
  bubbleMineText: string;
  bubbleTheirs: string;
  bubbleTheirsText: string;
  danger: string;
  success: string;
  tick: string;
  /** Three stops of the background gradient, top to bottom. */
  gradient: readonly [string, string, string];
  glow: string;
}

/** NUSA brand navy. */
export const NAVY = '#00047D';

// Liquid glass on NUSA navy. Dark is the signature look and the default.
const dark: Colors = {
  background: NAVY,
  surface: 'rgba(255,255,255,0.09)',
  surfaceStrong: 'rgba(8,14,120,0.72)',
  border: 'rgba(255,255,255,0.14)',
  rim: 'rgba(255,255,255,0.30)',
  text: '#F5F7FF',
  textMuted: 'rgba(214,222,255,0.70)',
  primary: '#3A55F5',
  onPrimary: '#FFFFFF',
  accent: '#9DB1FF',
  navy: NAVY,
  bubbleMine: '#2E48F0',
  bubbleMineText: '#FFFFFF',
  bubbleTheirs: 'rgba(255,255,255,0.13)',
  bubbleTheirsText: '#F5F7FF',
  danger: '#FF7A8E',
  success: '#4FD6A0',
  tick: '#A9BDFF',
  gradient: ['#00047D', '#02045E', '#000232'],
  glow: '#4B63FF',
};

const light: Colors = {
  background: '#EEF1FF',
  surface: 'rgba(255,255,255,0.66)',
  surfaceStrong: 'rgba(255,255,255,0.82)',
  border: 'rgba(0,4,125,0.12)',
  rim: 'rgba(255,255,255,0.95)',
  text: '#0A0E5A',
  textMuted: '#4A5088',
  primary: NAVY,
  onPrimary: '#FFFFFF',
  accent: '#1F30D8',
  navy: NAVY,
  bubbleMine: NAVY,
  bubbleMineText: '#FFFFFF',
  bubbleTheirs: 'rgba(255,255,255,0.88)',
  bubbleTheirsText: '#0A0E5A',
  danger: '#D6334A',
  success: '#12805A',
  tick: '#1F30D8',
  gradient: ['#F4F6FF', '#E3E8FF', '#D2DAFF'],
  glow: '#8FA2FF',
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
