/**
 * Savor design tokens.
 *
 * Direction: editorial food-magazine warmth — paper-toned surfaces, espresso
 * ink, a paprika accent. Deliberately NOT the default template blue; the app's
 * premium, appetizing feel starts here and every screen reads from these.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#241B15', // espresso ink
    textSecondary: '#7A6E63', // warm gray
    background: '#FBF7F1', // warm paper
    backgroundElement: '#FFFFFF', // cards / surfaces
    backgroundSelected: '#F1E8DD',
    border: '#EBE1D5',
    accent: '#DB5C34', // paprika
    accentText: '#FFFFFF',
    success: '#4F8A5B',
  },
  dark: {
    text: '#F5EEE6',
    textSecondary: '#A99D90',
    background: '#151210', // warm near-black
    backgroundElement: '#201B18',
    backgroundSelected: '#2B2521',
    border: '#31291F',
    accent: '#EE7A4F', // warmer paprika for dark
    accentText: '#1A120D',
    success: '#7FB98A',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 8,
  md: 14,
  lg: 22,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
