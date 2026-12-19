import { useColorScheme } from 'nitro-ui-renderer'

/**
 * Stroke's palette on the phone: the same calm zinc neutrals and blue accent as
 * the desktop app (whose design follows T3 Code), with T3 Code mobile's surface
 * roles: a near-white or near-black screen, grouped cards one step off it.
 */
const light = {
  appearance: 'light' as const,
  screen: '#fcfcfc',
  groupedCard: '#f4f4f5',
  card: '#ffffff',
  foreground: '#27272a',
  muted: '#6f6f79',
  tertiary: '#71717b',
  border: '#e4e4e7',
  separator: 'rgba(228, 228, 231, 0.9)',
  icon: '#27272a',
  iconMuted: '#71717b',
  chevron: 'rgba(113, 113, 123, 0.42)',
  primary: '#1b4ed8',
  primaryText: '#1b4ed8',
  primaryForeground: '#ffffff',
  prominent: '#27272a',
  prominentForeground: '#fcfcfc',
  input: '#ffffff',
  inputBorder: '#d4d4d8',
  placeholder: '#6f6f79',
  danger: '#fcebec',
  dangerForeground: '#c10007',
  warning: '#fcf4e8',
  warningForeground: '#bb4d00',
  online: '#009966',
  selected: '#ffffff',
  pressed: 'rgba(0, 0, 0, 0.05)',
  null: '#a1a1aa',
  number: '#0550ae',
  boolean: '#8250df',
  skeleton: '#e4e4e7',
}

export type Theme = { [K in keyof typeof light]: K extends 'appearance' ? 'light' | 'dark' : string }

const dark: Theme = {
  appearance: 'dark',
  screen: '#0a0a0a',
  groupedCard: '#1a1b1b',
  card: '#111111',
  foreground: '#f5f5f5',
  muted: '#838383',
  tertiary: '#818181',
  border: '#191919',
  separator: 'rgba(255, 255, 255, 0.07)',
  icon: '#f5f5f5',
  iconMuted: '#818181',
  chevron: 'rgba(129, 129, 129, 0.42)',
  primary: '#346bf1',
  primaryText: '#4b7cf3',
  primaryForeground: '#ffffff',
  prominent: '#f5f5f5',
  prominentForeground: '#0a0a0a',
  input: '#111111',
  inputBorder: '#262626',
  placeholder: '#838383',
  danger: '#301214',
  dangerForeground: '#ff6467',
  warning: '#312108',
  warningForeground: '#ffb900',
  online: '#00d492',
  selected: '#1a1b1b',
  pressed: 'rgba(255, 255, 255, 0.06)',
  null: '#5c5c63',
  number: '#79c0ff',
  boolean: '#d2a8ff',
  skeleton: '#262628',
}

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light
}
