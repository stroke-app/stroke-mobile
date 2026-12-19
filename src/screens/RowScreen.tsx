import { Fragment, useState } from 'react'
import { Clipboard, Haptics } from 'app-strokekit'
import { ScrollView, ScrollViewContent, Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'

import { cellFull, cellKind } from '../lib/format'
import type { ScreenProps } from '../navigation'
import { getOpenRow } from '../state/browse'
import { Notice } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/** Values longer than this start folded; a tap shows them whole. */
const FOLD_CHARS = 280
const FOLD_LINES = 6

/**
 * Every column of one row. Long values start folded to a few lines (tap to
 * open them in full); a tap on a short value copies it.
 */
export function RowScreen({ route }: ScreenProps<'Row'>) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set())
  const [copied, setCopied] = useState<number | null>(null)
  const row = getOpenRow(route.params.rowKey)
  if (row === null) return <Notice icon="circle-alert" title="This row is no longer loaded" message="Go back and open it again." />
  const pk = new Set(row.primaryKey)
  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <ScrollViewContent layout={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 32 }}>
        <View layout={{ overflow: 'hidden' }} style={{ background: theme.groupedCard, cornerRadius: 24 }}>
          {row.columns.map((col, i) => {
            const v = row.values[i] ?? null
            const kind = cellKind(v)
            const color = kind === 'null' ? theme.null : kind === 'number' ? theme.number : kind === 'boolean' ? theme.boolean : theme.foreground
            const full = cellFull(v)
            const long = full.length > FOLD_CHARS || full.split('\n').length > FOLD_LINES
            const expanded = open.has(i)
            const toggle = () => {
              const next = new Set(open)
              if (expanded) next.delete(i)
              else next.add(i)
              setOpen(next)
            }
            return (
              <Fragment key={col.name}>
                {i === 0 ? null : <View layout={{ height: 1, marginLeft: rem(1) }} style={{ background: theme.separator }} />}
                <Pressable
                  onPress={long ? toggle : () => {
                    Clipboard.setString(full)
                    Haptics.impact()
                    setCopied(i)
                  }}
                  layout={{ paddingHorizontal: rem(1), paddingVertical: rem(0.75), gap: 5, minHeight: 44 }}
                >
                  <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {pk.has(col.name) ? <Icon name="key-round" size={13} color={theme.warningForeground} /> : null}
                    <Text fontSize={TEXT.label} fontWeight="medium" color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ flexShrink: 1 }}>
                      {col.name}
                    </Text>
                    <Text fontSize={TEXT.caption} color={theme.tertiary} numberOfLines={1} iosRenderer="core-text" layout={{ marginLeft: 'auto' }}>
                      {copied === i ? 'Copied' : col.type}
                    </Text>
                  </View>
                  <Text fontSize={TEXT.body} color={color} numberOfLines={long && !expanded ? FOLD_LINES : undefined}>
                    {full}
                  </Text>
                  {long ? (
                    <Text fontSize={TEXT.footnote} fontWeight="medium" color={theme.primaryText}>
                      {expanded ? 'Show less' : `Show all ${full.length} characters`}
                    </Text>
                  ) : null}
                </Pressable>
              </Fragment>
            )
          })}
        </View>
        <Text fontSize={TEXT.caption} color={theme.muted} textAlign="center" layout={{ paddingTop: 12 }}>
          Tap a value to copy it.
        </Text>
      </ScrollViewContent>
    </ScrollView>
  )
}
