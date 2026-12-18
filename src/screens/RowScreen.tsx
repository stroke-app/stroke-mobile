import { Fragment } from 'react'
import { ScrollView, ScrollViewContent, Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'

import { cellFull, cellKind } from '../lib/format'
import type { ScreenProps } from '../navigation'
import { getOpenRow } from '../state/browse'
import { Notice } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/** Every column of one row, values in full (the computer cuts text past 4,000 characters). */
export function RowScreen({ route }: ScreenProps<'Row'>) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const row = getOpenRow(route.params.rowKey)
  if (row === null) return <Notice icon="circle-alert" title="This row is no longer loaded" message="Go back and open it again." />
  const pk = new Set(row.primaryKey)
  const previews = new Set(row.previewColumns)
  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <ScrollViewContent layout={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 32 }}>
        <View layout={{ overflow: 'hidden' }} style={{ background: theme.groupedCard, cornerRadius: 24 }}>
          {row.columns.map((col, i) => {
            const v = row.values[i] ?? null
            const kind = cellKind(v)
            const color = kind === 'null' ? theme.null : kind === 'number' ? theme.number : kind === 'boolean' ? theme.boolean : theme.foreground
            return (
              <Fragment key={col.name}>
                {i === 0 ? null : <View layout={{ height: 1, marginLeft: rem(1) }} style={{ background: theme.separator }} />}
                <View layout={{ paddingHorizontal: rem(1), paddingVertical: rem(0.75), gap: 5 }}>
                  <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {pk.has(col.name) ? <Icon name="key-round" size={13} color={theme.warningForeground} /> : null}
                    <Text fontSize={TEXT.label} fontWeight="medium" color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ flexShrink: 1 }}>
                      {col.name}
                    </Text>
                    <Text fontSize={TEXT.caption} color={theme.tertiary} numberOfLines={1} iosRenderer="core-text" layout={{ marginLeft: 'auto' }}>
                      {col.dataType}
                    </Text>
                  </View>
                  <Text fontSize={TEXT.body} color={color}>
                    {cellFull(v)}
                  </Text>
                  {previews.has(col.name) ? (
                    <Text fontSize={TEXT.caption} color={theme.muted}>
                      A very wide value: Stroke sends its size instead. Open it on your computer to see it whole.
                    </Text>
                  ) : null}
                </View>
              </Fragment>
            )
          })}
        </View>
      </ScrollViewContent>
    </ScrollView>
  )
}
