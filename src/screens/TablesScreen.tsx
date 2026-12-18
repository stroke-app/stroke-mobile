import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { ApiError, api } from '../api/client'
import type { TableInfo } from '../api/types'
import { formatCount } from '../lib/format'
import { useNav, type ScreenProps } from '../navigation'
import { getSchemaChoice, setSchemaChoice, useSchemaChoice } from '../state/browse'
import { setPairing } from '../state/pairing'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Banner, Notice, SearchField } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/** Tables per background row-count request (the server's cap). */
const COUNT_BATCH = 100
const SEARCH_DEBOUNCE_MS = 150

type TableRow = { readonly name: string; readonly rowCount: number; readonly view: boolean; readonly pos: CardPos }
type Rows = {
  banner: { readonly text: string; readonly action: 'retry' | 'reopen' | 'pair' | null }
  title: string
  table: TableRow
  empty: { readonly text: string; readonly loading: boolean }
}

const actions = { openTable: (_name: string) => {}, pickSchema: () => {}, search: (_q: string) => {}, banner: () => {} }

/** Pinned above the list, so the field keeps its text however far the list scrolls. */
function Controls(props: { readonly schema: string; readonly pickable: boolean; readonly top: number }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 16, paddingTop: props.top + 8, paddingBottom: 4, gap: 10 }} style={{ background: theme.screen }}>
      <SearchField placeholder="Search tables" onChange={(q) => actions.search(q)} />
      {props.pickable ? (
        <Pressable
          onPress={() => actions.pickSchema()}
          layout={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, height: 32, paddingLeft: 12, paddingRight: 10 }}
          style={{ background: theme.groupedCard, cornerRadius: 16 }}
        >
          <Icon name="layers" size={15} color={theme.iconMuted} />
          <Text fontSize={TEXT.label} color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
            {props.schema}
          </Text>
          <Icon name="chevron-down" size={14} color={theme.iconMuted} />
        </Pressable>
      ) : null}
    </View>
  )
}

function TableCell(props: TableRow) {
  const theme = useTheme()
  return (
    <View layout={CELL_LAYOUT}>
      <View style={cardStyle(theme, props.pos)}>
        <CardSeparator pos={props.pos} />
        <Pressable
          onPress={() => actions.openTable(props.name)}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: rem(0.75), minHeight: rem(3.25), paddingHorizontal: rem(1), paddingVertical: rem(0.6) }}
        >
          <Icon name={props.view ? 'eye' : 'table-2'} size={18} color={theme.iconMuted} />
          <Text fontSize={TEXT.body} color={theme.foreground} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
            {props.name}
          </Text>
          {props.view && props.rowCount < 0 ? null : (
            <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
              {formatCount(props.rowCount)}
            </Text>
          )}
          <Icon name="chevron-right" size={16} color={theme.chevron} />
        </Pressable>
      </View>
    </View>
  )
}

const renderers: ListRenderers<Rows> = {
  banner: ({ item }) => (
    <View layout={{ paddingHorizontal: 16, paddingTop: 12 }}>
      <Banner
        tone="danger"
        text={item.data.text}
        actionTitle={item.data.action === 'retry' ? 'Retry' : item.data.action === 'reopen' ? 'Reopen' : item.data.action === 'pair' ? 'Pair again' : undefined}
        onPress={item.data.action === null ? undefined : () => actions.banner()}
      />
    </View>
  ),
  title: ({ item }) => <SectionTitle title={item.data} />,
  table: ({ item }) => <TableCell {...item.data} />,
  empty: ({ item }) => <Notice icon={item.data.loading ? undefined : 'table-2'} title={item.data.text} />,
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      banner: (a, b) => a.data.text === b.data.text && a.data.action === b.data.action,
      title: (a, b) => a.data === b.data,
      table: (a, b) => a.data.name === b.data.name && a.data.rowCount === b.data.rowCount && a.data.view === b.data.view && a.data.pos === b.data.pos,
      empty: (a, b) => a.data.text === b.data.text && a.data.loading === b.data.loading,
    },
  })
}

const isView = (t: TableInfo) => t.kind !== 'table' && t.kind !== 'BASE TABLE' && t.kind !== ''

export function TablesScreen({ route }: ScreenProps<'Tables'>) {
  const { connectionId } = route.params
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const [source] = useState(createSource)
  const choice = useSchemaChoice(connectionId)
  const [tables, setTables] = useState<readonly TableInfo[] | null>(null)
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(new Map())
  const [query, setQuery] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const inflight = useRef<AbortController | null>(null)

  const load = useCallback(
    async (reloadSchemas: boolean) => {
      inflight.current?.abort()
      const ctl = new AbortController()
      inflight.current = ctl
      setError(null)
      try {
        let schema = getSchemaChoice(connectionId)?.selected
        if (schema === undefined || reloadSchemas) {
          const schemas = await api.schemas(connectionId, ctl.signal)
          const keep = schema !== undefined && schemas.includes(schema) ? schema : schemas[0]
          if (keep === undefined) throw new ApiError('This database has no schemas Stroke can list.', 422)
          schema = keep
          setSchemaChoice(connectionId, { schemas, selected: keep })
        }
        const list = await api.tables(connectionId, schema, ctl.signal)
        if (ctl.signal.aborted) return
        setTables(list.filter((t) => t.system !== true))
        setCounts(new Map())
        // Exact counts for the tables the catalog only estimates, in the
        // background, a batch at a time, newest load only.
        const unknown = list.filter((t) => t.rowCount < 0 && !isView(t)).map((t) => t.name)
        for (let i = 0; i < unknown.length && !ctl.signal.aborted; i += COUNT_BATCH) {
          const batch = await api.rowCounts(connectionId, schema, unknown.slice(i, i + COUNT_BATCH), ctl.signal).catch(() => [])
          if (ctl.signal.aborted || batch.length === 0) continue
          setCounts((prev) => {
            const next = new Map(prev)
            for (const c of batch) next.set(c.name, c.rowCount)
            return next
          })
        }
      } catch (e) {
        if (ctl.signal.aborted) return
        setError(e instanceof ApiError ? e : new ApiError(String(e), 0))
      }
    },
    [connectionId],
  )

  // First load, and again when the schema sheet picks another schema.
  const selected = choice?.selected
  const firstLoad = useRef(true)
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false
      void load(true)
    } else {
      setTables(null)
      void load(false)
    }
  }, [load, selected])
  useEffect(() => () => inflight.current?.abort(), [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    actions.search = (q) => {
      clearTimeout(timer)
      timer = setTimeout(() => setQuery(q.trim().toLowerCase()), SEARCH_DEBOUNCE_MS)
    }
    actions.openTable = (name) => {
      const schema = getSchemaChoice(connectionId)?.selected
      if (schema !== undefined) nav.push('Rows', { connectionId, schema, table: name })
    }
    actions.pickSchema = () => nav.push('Schemas', { connectionId })
    actions.banner = () => {
      if (error?.unpaired === true) setPairing(null)
      else if (error?.switched === true) void api.connect(connectionId).then(() => load(true), (e) => setError(e instanceof ApiError ? e : new ApiError(String(e), 0)))
      else void load(true)
    }
    return () => clearTimeout(timer)
  }, [connectionId, nav, load, error])

  // Filtering is one pass over the names, only when the list or query changes.
  const visible = useMemo(() => {
    if (tables === null) return null
    return query === '' ? tables : tables.filter((t) => t.name.toLowerCase().includes(query))
  }, [tables, query])

  useEffect(() => {
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (error !== null) {
      items.push({
        type: 'banner',
        key: 'error',
        data: { text: error.message, action: error.unpaired ? 'pair' : error.switched ? 'reopen' : error.status === 0 || error.status >= 500 ? 'retry' : null },
      })
    }
    if (visible === null) {
      if (error === null) items.push({ type: 'empty', key: 'loading', data: { text: 'Loading tables', loading: true } })
    } else {
      const base = visible.filter((t) => !isView(t))
      const views = visible.filter(isView)
      const push = (title: string, list: readonly TableInfo[]) => {
        if (list.length === 0) return
        items.push({ type: 'title', key: `title-${title}`, data: `${title} · ${list.length}` })
        list.forEach((t, i) =>
          items.push({
            type: 'table',
            key: `${title}:${t.name}`,
            data: { name: t.name, rowCount: counts.get(t.name) ?? t.rowCount, view: isView(t), pos: cardPos(i, list.length) },
          }),
        )
      }
      push('Tables', base)
      push('Views', views)
      if (base.length === 0 && views.length === 0) {
        items.push({ type: 'empty', key: 'none', data: { text: query === '' ? 'No tables in this schema' : `No tables match “${query}”`, loading: false } })
      }
    }
    source.replaceData(items)
  }, [source, visible, counts, error, query])

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <Controls schema={choice?.selected ?? ''} pickable={(choice?.schemas.length ?? 0) > 1} top={insets.top} />
      <List
        dataSource={source}
        renderers={renderers}
        layout={{ flex: 1 }}
        estimatedItemSize={50}
        contentPadding={{ bottom: insets.bottom + 24 }}
        refreshControl={{
          refreshing,
          tintColor: theme.muted,
          onRefresh: () => {
            setRefreshing(true)
            void load(true).finally(() => setRefreshing(false))
          },
        }}
      />
    </View>
  )
}
