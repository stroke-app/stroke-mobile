import { Platform } from 'nitro-ui-core'

/** T3 Code mobile's text roles (points at the default size). */
export const TEXT = {
  micro: 11,
  caption: 12,
  label: 13,
  footnote: 14,
  body: 16,
  headline: 18,
  title: 21,
  largeTitle: 30,
} as const

/**
 * Spacing on T3 Code mobile's scale: its rem is 14 pt on iOS and 16 pt on
 * Android, so `rem(1)` is the row padding on each.
 */
export function rem(units: number): number {
  return Platform.OS === 'ios' ? units * 14 : units * 16
}
