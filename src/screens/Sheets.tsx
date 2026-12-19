import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'
import { useEffect, useState } from 'react'

import { useNav, type ScreenProps } from '../navigation'
import type { Column } from '../api/types'
import { getSchemaChoice, getShown, getSort, setSchemaChoice, setShown, setSort, useSchemaChoice, useShown, useSort, useTableColumns } from '../state/browse'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Icon, type IconName } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/**
 * The schema and sort pickers, presented as sheets. Both can list hundreds of
 * entries (a wide table, a warehouse's schemas), so they are recycled lists.
 */

type Choice = {
  readonly id: string
  readonly label: string
  readonly trailing: IconName | null
  readonly pos: CardPos
  /** Quiet text before the trailing mark: a column's type. */
  readonly detail?: string
  /** The primary key gets a key. */
  readonly primaryKey?: boolean
}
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
          {props.primaryKey === true ? <Icon name="key-round" size={14} color={theme.warningForeground} /> : null}
          <Text fontSize={TEXT.body} color={theme.foreground} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
            {props.label}
          </Text>
          {props.detail === undefined || props.detail === '' ? null : (
            <Text fontSize={TEXT.footnote} color={theme.tertiary} numberOfLines={1} iosRenderer="core-text" layout={{ maxWidth: '40%' }}>
              {props.detail}
            </Text>
          )}
          <View layout={{ width: 17, alignItems: 'center' }}>
            {props.trailing === null ? null : <Icon name={props.trailing} size={17} color={theme.primaryText} />}
          </View>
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
      choice: (a, b) =>
        a.data.label === b.data.label && a.data.trailing === b.data.trailing && a.data.pos === b.data.pos && a.data.detail === b.data.detail && a.data.primaryKey === b.data.primaryKey,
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
const ASC = '\u0000asc'
const DESC = '\u0000desc'
const RESET = '\u0000reset'

/** Name → column, for types and keys; empty until the rows screen has loaded them. */
function byName(columns: readonly Column[] | undefined): ReadonlyMap<string, Column> {
  return new Map((columns ?? []).map((c) => [c.name, c]))
}

/** Lower-case, short type: "varchar(255)" stays, "INTEGER" reads "integer". */
const typeLabel = (c: Column | undefined) => (c === undefined ? '' : c.type.toLowerCase())

export function SortSheet({ route }: ScreenProps<'Sort'>) {
  const { tableKey } = route.params
  const nav = useNav()
  const sort = useSort(tableKey)
  const meta = useTableColumns(tableKey)
  const [source] = useState(createSource)
  useEffect(() => {
    picked.current = (id) => {
      const s = getSort(tableKey)
      if (s === undefined) return
      if (id === ASC || id === DESC) {
        // Direction stays on screen: it's a toggle, not a destination.
        setSort(tableKey, { ...s, direction: id === ASC ? 'asc' : 'desc' })
      } else if (id === DEFAULT_ORDER) {
        setSort(tableKey, { ...s, column: null, direction: 'asc' })
        nav.goBack()
      } else if (s.column === id) {
        // The current column again flips the direction; the sheet stays to show it.
        setSort(tableKey, { ...s, direction: s.direction === 'asc' ? 'desc' : 'asc' })
      } else {
        // A new column keeps the direction already chosen.
        setSort(tableKey, { ...s, column: id })
        nav.goBack()
      }
    }
  }, [tableKey, nav])
  useEffect(() => {
    const columns = sort?.columns ?? []
    const types = byName(meta)
    const arrow = sort?.direction === 'desc' ? ('arrow-down' as const) : ('arrow-up' as const)
    const items: Parameters<typeof source.replaceData>[0][number][] = [
      { type: 'title', key: 'order', data: 'Order' },
      { type: 'choice', key: DEFAULT_ORDER, data: { id: DEFAULT_ORDER, label: 'Default order', trailing: sort?.column == null ? 'check' : null, pos: 'only' } },
    ]
    if (sort?.column != null) {
      items.push(
        { type: 'title', key: 'direction', data: `Direction · ${sort.column}` },
        { type: 'choice', key: ASC, data: { id: ASC, label: 'Ascending', detail: 'A to Z, 0 to 9', trailing: sort.direction === 'asc' ? 'check' : null, pos: 'first' } },
        { type: 'choice', key: DESC, data: { id: DESC, label: 'Descending', detail: 'Z to A, 9 to 0', trailing: sort.direction === 'desc' ? 'check' : null, pos: 'last' } },
      )
    }
    items.push({ type: 'title', key: 'by', data: 'Sort by column' })
    columns.forEach((c, i) => {
      const col = types.get(c)
      items.push({
        type: 'choice',
        key: c,
        data: { id: c, label: c, detail: typeLabel(col), primaryKey: col?.primaryKey === true, trailing: sort?.column === c ? arrow : null, pos: cardPos(i, columns.length) },
      })
    })
    source.replaceData(items)
  }, [source, sort, meta])
  return <SheetList source={source} />
}

/**
 * Which columns the row cards show under their title. Multi-select: the sheet
 * stays open while columns are ticked, and the rows behind it update at once.
 */
export function ColumnsSheet({ route }: ScreenProps<'Columns'>) {
  const { tableKey } = route.params
  const meta = useTableColumns(tableKey)
  const sort = useSort(tableKey)
  const shown = useShown(tableKey)
  const [source] = useState(createSource)

  // Names in table order: from the column list, or the loaded page's header.
  const names = meta !== undefined ? meta.map((c) => c.name) : (sort?.columns ?? [])
  const keys = (meta ?? []).filter((c) => c.primaryKey)
  // Same rule as the cards: a single-column key is the title, else the first column.
  const title = keys.length === 1 ? keys[0].name : (names[0] ?? null)
  const others = names.filter((n) => n !== title)
  // With nothing chosen the cards show the first four after the title.
  const effective = shown ?? others.slice(0, 4)

  useEffect(() => {
    picked.current = (id) => {
      if (id === RESET) {
        setShown(tableKey, null)
        return
      }
      if (id === title) return
      const current = new Set(getShown(tableKey) ?? effective)
      if (current.has(id)) current.delete(id)
      else current.add(id)
      setShown(tableKey, others.filter((n) => current.has(n)))
    }
  })
  useEffect(() => {
    const types = byName(meta)
    const on = new Set(effective)
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (title !== null) {
      const col = types.get(title)
      items.push(
        { type: 'title', key: 'title', data: 'Card title' },
        { type: 'choice', key: `t:${title}`, data: { id: title, label: title, detail: typeLabel(col), primaryKey: col?.primaryKey === true, trailing: null, pos: 'only' } },
      )
    }
    items.push({ type: 'title', key: 'shown', data: `Shown under it · ${on.size} of ${others.length}` })
    others.forEach((n, i) => {
      const col = types.get(n)
      items.push({
        type: 'choice',
        key: n,
        data: { id: n, label: n, detail: typeLabel(col), primaryKey: col?.primaryKey === true, trailing: on.has(n) ? 'check' : null, pos: cardPos(i, others.length) },
      })
    })
    if (shown !== null) {
      items.push(
        { type: 'title', key: 'reset-title', data: ' ' },
        { type: 'choice', key: RESET, data: { id: RESET, label: 'Back to the first four', trailing: 'refresh-cw', pos: 'only' } },
      )
    }
    source.replaceData(items)
  }, [source, meta, sort, shown])
  return <SheetList source={source} />
}
