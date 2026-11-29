import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export interface Colors {
  background: string;
  surface: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  navy: string;
  bubbleMine: string;
  bubbleMineText: string;
  bubbleTheirs: string;
  bubbleTheirsText: string;
  danger: string;
  success: string;
  tick: string;
}

// NUSA identity: navy, white, silver, one blue accent.
const light: Colors = {
  background: '#FFFFFF',
  surface: '#F4F6FA',
  border: '#DDE3EC',
  text: '#0B1F3A',
  textMuted: '#667791',
  primary: '#2F6BFF',
  onPrimary: '#FFFFFF',
  navy: '#0B1F3A',
  bubbleMine: '#0B1F3A',
  bubbleMineText: '#FFFFFF',
  bubbleTheirs: '#EDF0F5',
  bubbleTheirsText: '#0B1F3A',
  danger: '#D6334A',
  success: '#1E9E6A',
  tick: '#2F6BFF',
};

const dark: Colors = {
  background: '#08111F',
  surface: '#0F1C30',
  border: '#1C2D48',
  text: '#E8EEF8',
  textMuted: '#8497B3',
  primary: '#4C84FF',
  onPrimary: '#FFFFFF',
  navy: '#0B1F3A',
  bubbleMine: '#2F6BFF',
  bubbleMineText: '#FFFFFF',
  bubbleTheirs: '#15253F',
  bubbleTheirsText: '#E8EEF8',
  danger: '#FF6B7F',
  success: '#3CC48C',
  tick: '#7FA8FF',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;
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
}

const ThemeContext = createContext<ThemeValue | null>(null);
const MODE_KEY = 'nusa.themeMode';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    SecureStore.getItemAsync(MODE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') setModeState(saved);
      })
      .catch(() => undefined);
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    SecureStore.setItemAsync(MODE_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
    return { colors: isDark ? dark : light, isDark, mode, setMode };
  }, [mode, system, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
