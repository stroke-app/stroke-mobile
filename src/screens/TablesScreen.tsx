import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { hostApi } from '../api/client'
import { ApiError, asApiError } from '../api/errors'
import type { TableInfo } from '../api/types'
import { formatCount } from '../lib/format'
import { useNav, type ScreenProps } from '../navigation'
import { browseKey, getSchemaChoice, setSchemaChoice, useSchemaChoice } from '../state/browse'
import { ago, arrayOf, readCache, writeCache } from '../state/cache'
import { getHost } from '../state/hosts'
import { isObject } from '../state/storage'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Banner, Chip, Notice, SearchField, SkeletonRows } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

const SEARCH_DEBOUNCE_MS = 150

type TableRow = { readonly name: string; readonly rowCount: number | null; readonly view: boolean; readonly pos: CardPos }
type Rows = {
  banner: { readonly text: string; readonly retry: boolean; readonly tone: 'warning' | 'danger' }
  title: string
  table: TableRow
  skeleton: number
  empty: { readonly text: string }
}

const actions = { openTable: (_name: string) => {}, pickSchema: () => {}, search: (_q: string) => {}, banner: () => {}, sql: () => {} }

/** Pinned above the list, so the field keeps its text however far the list scrolls. */
function Controls(props: { readonly schema: string; readonly pickable: boolean; readonly top: number }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 16, paddingTop: props.top + 8, paddingBottom: 2, gap: 4 }} style={{ background: theme.screen }}>
      <SearchField placeholder="Search tables" debounceMs={SEARCH_DEBOUNCE_MS} onChange={(q) => actions.search(q)} />
      <View layout={{ flexDirection: 'row', gap: 8 }}>
        {props.pickable ? <Chip icon="layers" title={props.schema} trailing="chevron-down" onPress={() => actions.pickSchema()} /> : null}
        <Chip icon="square-terminal" title="SQL" onPress={() => actions.sql()} />
      </View>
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
          pressKey={props.name}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: rem(0.75), minHeight: rem(3.25), paddingHorizontal: rem(1), paddingVertical: rem(0.6) }}
        >
          <Icon name={props.view ? 'eye' : 'table-2'} size={18} color={theme.iconMuted} />
          <Text fontSize={TEXT.body} color={theme.foreground} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
            {props.name}
          </Text>
          {props.rowCount === null ? null : (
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
      <Banner tone={item.data.tone} text={item.data.text} actionTitle={item.data.retry ? 'Retry' : undefined} onPress={item.data.retry ? () => actions.banner() : undefined} />
    </View>
  ),
  title: ({ item }) => <SectionTitle title={item.data} />,
  table: ({ item }) => <TableCell {...item.data} />,
  skeleton: ({ item }) => <SkeletonRows count={item.data} />,
  empty: ({ item }) => <Notice icon="table-2" title={item.data.text} />,
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      banner: (a, b) => a.data.text === b.data.text && a.data.retry === b.data.retry && a.data.tone === b.data.tone,
      title: (a, b) => a.data === b.data,
      table: (a, b) => a.data.name === b.data.name && a.data.rowCount === b.data.rowCount && a.data.view === b.data.view && a.data.pos === b.data.pos,
      skeleton: (a, b) => a.data === b.data,
      empty: (a, b) => a.data.text === b.data.text,
    },
  })
}

const isView = (t: TableInfo) => t.kind === 'view'
const isTable = (v: unknown): v is TableInfo =>
  isObject(v) && typeof v.schema === 'string' && typeof v.name === 'string' && typeof v.kind === 'string' && (v.rows === null || typeof v.rows === 'number')
const cacheKey = (key: string) => `${key}\u0000tables`

function chooseSchema(key: string, list: readonly TableInfo[]) {
  const schemas = [...new Set(list.map((t) => t.schema))]
  const prev = getSchemaChoice(key)?.selected
  // The usual default schema first, else the first one with tables.
  const preferred = ['public', 'main', 'dbo'].find((s) => schemas.includes(s)) ?? schemas[0] ?? ''
  setSchemaChoice(key, { schemas, selected: prev !== undefined && schemas.includes(prev) ? prev : preferred })
}

/**
 * One call lists every schema's tables; the schema chip filters them here.
 * Last time's list shows at once and refreshes behind.
 */
export function TablesScreen({ route }: ScreenProps<'Tables'>) {
  const { hostId, connectionId, name, engine } = route.params
  const key = browseKey(hostId, connectionId)
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const [source] = useState(createSource)
  const choice = useSchemaChoice(key)
  const [cached] = useState(() => {
    const c = readCache(cacheKey(key), arrayOf(isTable))
    if (c !== null) chooseSchema(key, c.data)
    return c
  })
  const [all, setAll] = useState<readonly TableInfo[] | null>(cached?.data ?? null)
  const [cachedAt, setCachedAt] = useState<number | null>(cached?.at ?? null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const inflight = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    inflight.current?.abort()
    const ctl = new AbortController()
    inflight.current = ctl
    const host = getHost(hostId)
    if (host === null) {
      setError(new ApiError('This host was forgotten on this phone.', 404))
      return
    }
    try {
      const list = await hostApi(host).tables(connectionId, ctl.signal)
      if (ctl.signal.aborted) return
      chooseSchema(key, list)
      setAll(list)
      setCachedAt(null)
      setError(null)
      writeCache(cacheKey(key), list)
    } catch (e) {
      if (ctl.signal.aborted) return
      setError(asApiError(e))
    }
  }, [hostId, connectionId, key])

  useEffect(() => {
    void load()
    return () => inflight.current?.abort()
  }, [load])

  const selected = choice?.selected
  const tables = useMemo(() => (all === null ? null : all.filter((t) => t.schema === selected)), [all, selected])

  useEffect(() => {
    actions.search = (q) => setQuery(q.trim().toLowerCase())
    actions.openTable = (table) => {
      const schema = getSchemaChoice(key)?.selected
      if (schema !== undefined) nav.push('Rows', { hostId, connectionId, schema, table, engine })
    }
    actions.pickSchema = () => nav.push('Schemas', { browseKey: key })
    actions.sql = () => nav.push('Query', { hostId, connectionId, name })
    actions.banner = () => void load()
  }, [hostId, connectionId, name, engine, key, nav, load])

  // Filtering is one pass over the names, only when the list or query changes.
  const visible = useMemo(() => {
    if (tables === null) return null
    return query === '' ? tables : tables.filter((t) => t.name.toLowerCase().includes(query))
  }, [tables, query])

  useEffect(() => {
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (error !== null) {
      const stale = all !== null && cachedAt !== null
      const text = stale ? `${error.message} Showing the list from ${ago(cachedAt)}.` : error.message
      items.push({ type: 'banner', key: 'error', data: { text, retry: error.retryable, tone: stale ? 'warning' : 'danger' } })
    }
    if (visible === null) {
      if (error === null) items.push({ type: 'skeleton', key: 'skeleton', data: 8 })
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
            data: { name: t.name, rowCount: t.rows, view: isView(t), pos: cardPos(i, list.length) },
          }),
        )
      }
      push('Tables', base)
      push('Views', views)
      if (base.length === 0 && views.length === 0) {
        items.push({ type: 'empty', key: 'none', data: { text: query === '' ? 'No tables in this schema' : `No tables match “${query}”` } })
      }
    }
    source.replaceData(items)
  }, [source, visible, error, query, all, cachedAt])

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
            void load().finally(() => setRefreshing(false))
          },
        }}
      />
    </View>
  )
}
