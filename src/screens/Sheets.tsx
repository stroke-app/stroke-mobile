import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'
import { useEffect, useState } from 'react'

import { useNav, type ScreenProps } from '../navigation'
import { getSchemaChoice, getSort, setSchemaChoice, setSort, useSchemaChoice, useSort } from '../state/browse'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Icon, type IconName } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/**
 * The schema and sort pickers, presented as sheets. Both can list hundreds of
 * entries (a wide table, a warehouse's schemas), so they are recycled lists.
 */

type Choice = { readonly id: string; readonly label: string; readonly trailing: IconName | null; readonly pos: CardPos }
type Rows = { title: string; choice: Choice }

const picked = { current: (_id: string) => {} }

function ChoiceRow(props: Choice) {
  const theme = useTheme()
  return (
    <View layout={CELL_LAYOUT}>
      <View style={cardStyle(theme, props.pos)}>
        <CardSeparator pos={props.pos} />
        <Pressable
          onPress={() => picked.current(props.id)}
          pressKey={props.id}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: rem(0.75), minHeight: rem(3.25), paddingHorizontal: rem(1) }}
        >
          <Text fontSize={TEXT.body} color={theme.foreground} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
            {props.label}
          </Text>
          {props.trailing === null ? null : <Icon name={props.trailing} size={17} color={theme.primaryText} />}
        </Pressable>
      </View>
    </View>
  )
}

const renderers: ListRenderers<Rows> = {
  title: ({ item }) => <SectionTitle title={item.data} />,
  choice: ({ item }) => <ChoiceRow {...item.data} />,
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      title: (a, b) => a.data === b.data,
      choice: (a, b) => a.data.label === b.data.label && a.data.trailing === b.data.trailing && a.data.pos === b.data.pos,
    },
  })
}

function SheetList(props: { readonly source: ListDataSource<Rows> }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <List
      dataSource={props.source}
      renderers={renderers}
      layout={{ flex: 1 }}
      style={{ background: theme.screen }}
      estimatedItemSize={48}
      contentPadding={{ top: 8, bottom: insets.bottom + 24 }}
    />
  )
}

export function SchemasSheet({ route }: ScreenProps<'Schemas'>) {
  const { browseKey } = route.params
  const nav = useNav()
  const choice = useSchemaChoice(browseKey)
  const [source] = useState(createSource)
  useEffect(() => {
    picked.current = (id) => {
      const c = getSchemaChoice(browseKey)
      if (c !== undefined && c.selected !== id) setSchemaChoice(browseKey, { ...c, selected: id })
      nav.goBack()
    }
  }, [browseKey, nav])
  useEffect(() => {
    const schemas = choice?.schemas ?? []
    source.replaceData([
      { type: 'title', key: 'title', data: `${schemas.length} schemas` },
      ...schemas.map((s, i) => ({
        type: 'choice' as const,
        key: s,
        data: { id: s, label: s, trailing: s === choice?.selected ? ('check' as const) : null, pos: cardPos(i, schemas.length) },
      })),
    ])
  }, [source, choice])
  return <SheetList source={source} />
}

const DEFAULT_ORDER = '\u0000default'

export function SortSheet({ route }: ScreenProps<'Sort'>) {
  const { tableKey } = route.params
  const nav = useNav()
  const sort = useSort(tableKey)
  const [source] = useState(createSource)
  useEffect(() => {
    picked.current = (id) => {
      const s = getSort(tableKey)
      if (s === undefined) return
      if (id === DEFAULT_ORDER) {
        setSort(tableKey, { ...s, column: null, direction: 'asc' })
        nav.goBack()
      } else if (s.column === id) {
        // The current column again flips the direction; the sheet stays to show it.
        setSort(tableKey, { ...s, direction: s.direction === 'asc' ? 'desc' : 'asc' })
      } else {
        setSort(tableKey, { ...s, column: id, direction: 'asc' })
        nav.goBack()
      }
    }
  }, [tableKey, nav])
  useEffect(() => {
    const columns = sort?.columns ?? []
    const arrow = sort?.direction === 'desc' ? ('arrow-down' as const) : ('arrow-up' as const)
    source.replaceData([
      { type: 'title', key: 'order', data: 'Order' },
      { type: 'choice', key: DEFAULT_ORDER, data: { id: DEFAULT_ORDER, label: 'Default order', trailing: sort?.column == null ? 'check' : null, pos: 'only' } },
      { type: 'title', key: 'by', data: 'Sort by column · tap again to reverse' },
      ...columns.map((c, i) => ({
        type: 'choice' as const,
        key: c,
        data: { id: c, label: c, trailing: sort?.column === c ? arrow : null, pos: cardPos(i, columns.length) },
      })),
    ])
  }, [source, sort])
  return <SheetList source={source} />
}
