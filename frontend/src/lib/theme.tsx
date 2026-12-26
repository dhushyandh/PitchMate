import React, {createContext, useContext, useMemo, type ReactNode} from 'react';
import {useColorScheme} from 'react-native';
import {NavigationBar} from 'expo-navigation-bar';
import {StatusBar} from 'expo-status-bar';
import {useData} from './data';
import type {ThemeMode} from './preferences';

export interface Palette {
  bg: string;
  gradient: readonly [string, string, string, string];
  ink: string;
  sub: string;
  accent: string;
  accentSoft: string;
  line: string;
  divider: string;
  card: string;
  cardBorder: string;
  cardGradient: readonly [string, string, string];
  fieldBg: string;
  fieldBorder: string;
  placeholder: string;
  chipBg: string;
  chipBorder: string;
  circleBg: string;
  secondaryBg: string;
  secondaryBorder: string;
  actionGradient: readonly [string, string, string];
  green: string;
  pink: string;
  navBg: string;
  navBorder: string;
  navActiveBg: string;
  navActive: string;
  navInactive: string;
  toastBg: string;
  toastBorder: string;
  toastTitle: string;
  toastDetail: string;
  toastIcon: string;
  toastDismiss: string;
  badgeBg: string;
}

export const lightPalette: Palette = {
  bg: '#F2E7FC',
  gradient: ['#FCF6FA', '#E8DAFE', '#F6DCEF', '#F2E9FB'],
  ink: '#241C32',
  sub: '#74667F',
  accent: '#7642B9',
  accentSoft: '#EBDEF8',
  line: '#FFFFFF',
  divider: '#E0D2E9',
  card: 'rgba(255,255,255,0.66)',
  cardBorder: '#FFFFFF',
  cardGradient: ['#FFFFFF60', '#F6E7FF38', '#FFFFFF88'],
  fieldBg: 'rgba(255,255,255,0.72)',
  fieldBorder: '#FFFFFF',
  placeholder: '#75667E',
  chipBg: 'rgba(255,255,255,0.73)',
  chipBorder: 'transparent',
  circleBg: '#FFFFFF',
  secondaryBg: 'rgba(255,255,255,0.7)',
  secondaryBorder: '#FFFFFF',
  actionGradient: ['#734AC6', '#A965DB', '#BF78D0'],
  green: '#16834A',
  pink: '#C84267',
  navBg: '#17111F',
  navBorder: '#403047',
  navActiveBg: '#392847',
  navActive: '#D9B8FF',
  navInactive: '#DFD5E6',
  toastBg: '#FFFFFF',
  toastBorder: '#E3D8F0',
  toastTitle: '#111111',
  toastDetail: '#6E627A',
  toastIcon: '#5B19C4',
  toastDismiss: '#8A7D96',
  badgeBg: '#FFFFFFAA'
};

export const darkPalette: Palette = {
  bg: '#130D1C',
  gradient: ['#181024', '#221436', '#261230', '#120C1A'],
  ink: '#F4EEFC',
  sub: '#B8A6CC',
  accent: '#A470EE',
  accentSoft: '#302047',
  line: '#3B2852',
  divider: '#37254D',
  card: '#211630',
  cardBorder: '#3C2A54',
  cardGradient: ['#281B3B', '#231635', '#1C122B'],
  fieldBg: '#2A1C3D',
  fieldBorder: '#432F5C',
  placeholder: '#9987B0',
  chipBg: '#2A1C3D',
  chipBorder: '#432F5C',
  circleBg: '#2D1E42',
  secondaryBg: '#2A1C3D',
  secondaryBorder: '#432F5C',
  actionGradient: ['#7B49CE', '#9B5DE5', '#B96ED4'],
  green: '#38C67D',
  pink: '#F06A8E',
  navBg: '#FFFFFF',
  navBorder: 'rgba(217,184,255,0.45)',
  navActiveBg: '#EFE3FC',
  navActive: '#5B19C4',
  navInactive: '#5B4E6B',
  toastBg: '#211630',
  toastBorder: '#45305E',
  toastTitle: '#F4EEFC',
  toastDetail: '#B9A7CC',
  toastIcon: '#C49AFF',
  toastDismiss: '#9B8AB0',
  badgeBg: '#322248'
};

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  palette: Palette;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  isDark: false,
  palette: lightPalette
});

export function ThemeProvider({children}: {children: ReactNode}) {
  const {data} = useData();
  const systemScheme = useColorScheme();
  const mode: ThemeMode = data.preferences.theme ?? 'system';
  const isDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const value = useMemo<ThemeContextValue>(
    () => ({mode, isDark, palette: isDark ? darkPalette : lightPalette}),
    [mode, isDark]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NavigationBar style={isDark ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
