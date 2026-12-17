import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { colorScheme } from 'nativewind';
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = '@shambhala/theme-mode';

export const lightPalette = {
  background: '#F8F3EF',
  surface: '#FFFFFF',
  surfaceMuted: '#FAF5F1',
  chipBg: '#EFE8E2',
  text: '#493630',
  textMuted: 'rgba(73,54,48,0.62)',
  border: 'rgba(73,54,48,0.10)',
  primary: '#493630',
  secondary: '#E25827',
} as const;

export const darkPalette = {
  background: '#171210',
  surface: '#241C18',
  surfaceMuted: '#2E241F',
  chipBg: '#332823',
  text: '#F5EFEA',
  textMuted: 'rgba(245,239,234,0.65)',
  border: 'rgba(245,239,234,0.12)',
  primary: '#F5EFEA',
  secondary: '#E25827',
} as const;

export type ThemePalette = {
  background: string;
  surface: string;
  surfaceMuted: string;
  chipBg: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  secondary: string;
};

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleDark: () => void;
  palette: ThemePalette;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  isDark: false,
  setMode: () => {},
  toggleDark: () => {},
  palette: lightPalette,
});

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setModeState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const isDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const palette = isDark ? darkPalette : lightPalette;

  useEffect(() => {
    try {
      colorScheme.set(mode);
    } catch {
      // Ignore if nativewind colorScheme is unavailable.
    }
    if (Platform.OS === 'android') {
      void SystemUI.setBackgroundColorAsync(palette.background).catch(() => {});
    }
  }, [mode, palette.background]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  const toggleDark = () => {
    setMode(isDark ? 'light' : 'dark');
  };

  const value = useMemo(
    () => ({ mode, isDark, setMode, toggleDark, palette }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, isDark, palette],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
