import { Platform } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'

import type { Theme } from './theme'
import { useTheme } from './theme'
import { rem, TEXT } from './typography'

/**
 * Grouped cards inside a recycled `List`: each row is its own cell, so the
 * card is drawn per row: rounded on top for the first, at the bottom for the
 * last, a hairline above every row but the first.
 */
export type CardPos = 'only' | 'first' | 'middle' | 'last'

export function cardPos(index: number, count: number): CardPos {
  if (count === 1) return 'only'
  if (index === 0) return 'first'
  return index === count - 1 ? 'last' : 'middle'
}

const RADIUS = Platform.OS === 'android' ? 28 : 24
const SIDE = 16

type CardStyle = { background: string; cornerRadius: number; maskedCorners?: ('topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight')[] }
const styleCache = new WeakMap<Theme, Map<CardPos, CardStyle>>()

export function cardStyle(theme: Theme, pos: CardPos): CardStyle {
  let byPos = styleCache.get(theme)
  if (byPos === undefined) styleCache.set(theme, (byPos = new Map()))
  let s = byPos.get(pos)
  if (s === undefined) {
    s =
      pos === 'only'
        ? { background: theme.groupedCard, cornerRadius: RADIUS }
        : pos === 'first'
          ? { background: theme.groupedCard, cornerRadius: RADIUS, maskedCorners: ['topLeft', 'topRight'] }
          : pos === 'last'
            ? { background: theme.groupedCard, cornerRadius: RADIUS, maskedCorners: ['bottomLeft', 'bottomRight'] }
            : { background: theme.groupedCard, cornerRadius: 0 }
    byPos.set(pos, s)
  }
  return s
}

/** The outer cell: the card's side inset. */
export const CELL_LAYOUT = { paddingLeft: SIDE, paddingRight: SIDE } as const

/** The hairline between rows of one card. */
export function CardSeparator(props: { readonly pos: CardPos }) {
  const theme = useTheme()
  if (props.pos === 'first' || props.pos === 'only') return null
  return <View layout={{ height: 1, marginLeft: rem(1) }} style={{ background: theme.separator }} />
}

/** A section title above a card. */
export function SectionTitle(props: { readonly title: string }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingLeft: SIDE + (Platform.OS === 'android' ? 16 : rem(0.5)), paddingRight: SIDE, paddingTop: 20, paddingBottom: 8 }}>
      <Text fontSize={TEXT.footnote} fontWeight="medium" color={theme.muted} numberOfLines={1} iosRenderer="core-text">
        {props.title}
      </Text>
    </View>
  )
}
