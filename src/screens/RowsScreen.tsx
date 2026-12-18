import { useCallback, useEffect, useRef, useState } from 'react'
import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { ApiError, api } from '../api/client'
import type { Cell, Column } from '../api/types'
import { cellKind, cellPreview, rowsLabel } from '../lib/format'
import { useNav, type ScreenProps } from '../navigation'
import { getSort, setOpenRow, setSort, tableKey, useSort } from '../state/browse'
import { setPairing } from '../state/pairing'
import { Banner, Button, Notice, SearchField } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme, type Theme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

const PAGE = 50
/** Columns shown on a row card; the row screen has them all. */
const PREVIEW_COLUMNS = 4
/** A table with this many loaded rows stops loading more, to keep memory flat. */
const MAX_LOADED = 5000
const SEARCH_DEBOUNCE_MS = 300

type Line = { readonly name: string; readonly value: string; readonly kind: ReturnType<typeof cellKind> }
type RowCard = { readonly index: number; readonly title: string; readonly titleKind: Line['kind']; readonly lines: readonly Line[] }
type Rows = {
  summary: { readonly text: string }
  banner: { readonly text: string; readonly action: 'retry' | 'reopen' | 'pair' | null }
  row: RowCard
  more: { readonly offset: number; readonly state: 'idle' | 'loading' | 'error' }
  empty: { readonly text: string; readonly loading: boolean }
}

const actions = { openRow: (_index: number) => {}, loadMore: (_offset: number) => {}, banner: () => {}, retryMore: () => {} }

function valueColor(theme: Theme, kind: Line['kind']): string {
  return kind === 'null' ? theme.null : kind === 'number' ? theme.number : kind === 'boolean' ? theme.boolean : theme.foreground
}

/** A row as a card: its key (or first column) as the title, the next few columns under it. */
function RowCardView(props: RowCard) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 16, paddingTop: 10 }}>
      <Pressable
        onPress={() => actions.openRow(props.index)}
        layout={{ paddingHorizontal: rem(1), paddingVertical: rem(0.8), gap: 6 }}
        style={{ background: theme.groupedCard, cornerRadius: 20 }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text fontSize={TEXT.body} fontWeight="semibold" color={valueColor(theme, props.titleKind)} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
            {props.title}
          </Text>
          <Icon name="chevron-right" size={15} color={theme.chevron} />
        </View>
        {props.lines.map((line) => (
          <View key={line.name} layout={{ flexDirection: 'row', gap: 10 }}>
            <Text fontSize={TEXT.label} color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ width: '34%' }}>
              {line.name}
            </Text>
            <Text fontSize={TEXT.label} color={valueColor(theme, line.kind)} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
              {line.value}
            </Text>
          </View>
        ))}
      </Pressable>
    </View>
  )
}

/** Loads the next page when the list binds it, i.e. when it scrolls into view. */
function MoreRow(props: Rows['more']) {
  const theme = useTheme()
  useEffect(() => {
    if (props.state === 'idle') actions.loadMore(props.offset)
  }, [props.offset, props.state])
  if (props.state === 'error') {
    return (
      <View layout={{ padding: 16 }}>
        <Button title="Load more" variant="plain" icon="refresh-cw" onPress={() => actions.retryMore()} />
      </View>
    )
  }
  return (
    <View layout={{ padding: 20, alignItems: 'center' }}>
      <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
        Loading more rows…
      </Text>
    </View>
  )
}

const renderers: ListRenderers<Rows> = {
  summary: ({ item }) => {
    return <Summary text={item.data.text} />
  },
  banner: ({ item }) => (
    <View layout={{ paddingHorizontal: 16, paddingTop: 10 }}>
      <Banner
        tone="danger"
        text={item.data.text}
        actionTitle={item.data.action === 'retry' ? 'Retry' : item.data.action === 'reopen' ? 'Reopen' : item.data.action === 'pair' ? 'Pair again' : undefined}
        onPress={item.data.action === null ? undefined : () => actions.banner()}
      />
    </View>
  ),
  row: ({ item }) => <RowCardView {...item.data} />,
  more: ({ item }) => <MoreRow {...item.data} />,
  empty: ({ item }) => <Notice icon={item.data.loading ? undefined : 'search'} title={item.data.text} />,
}

function Summary(props: { readonly text: string }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 20, paddingTop: 6 }}>
      <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
        {props.text}
      </Text>
    </View>
  )
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      summary: (a, b) => a.data.text === b.data.text,
      banner: (a, b) => a.data.text === b.data.text && a.data.action === b.data.action,
      // A loaded row never changes; a new search or sort gives rows new keys.
      row: (a, b) => a.data === b.data,
      more: (a, b) => a.data.offset === b.data.offset && a.data.state === b.data.state,
      empty: (a, b) => a.data.text === b.data.text && a.data.loading === b.data.loading,
    },
  })
}

interface Loaded {
  readonly generation: number
  readonly columns: readonly Column[]
  readonly primaryKey: readonly string[]
  readonly previewColumns: readonly string[]
  readonly values: (readonly Cell[])[]
  readonly cards: RowCard[]
  readonly total: number
  readonly ms: number
  readonly done: boolean
}

function toCard(index: number, row: readonly Cell[], columns: readonly Column[], titleIndex: number): RowCard {
  const title = row[titleIndex] ?? null
  const lines: Line[] = []
  for (let c = 0; c < columns.length && lines.length < PREVIEW_COLUMNS; c++) {
    if (c === titleIndex) continue
    const v = row[c] ?? null
    lines.push({ name: columns[c].name, value: cellPreview(v, 80), kind: cellKind(v) })
  }
  return { index, title: cellPreview(title, 80), titleKind: cellKind(title), lines }
}

export function RowsScreen({ route }: ScreenProps<'Rows'>) {
  const { connectionId, schema, table } = route.params
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const key = tableKey(connectionId, schema, table)
  const sort = useSort(key)
  const [source] = useState(createSource)
  const [search, setSearch] = useState('')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [refreshing, setRefreshing] = useState(false)
  const generation = useRef(0)
  const inflight = useRef<AbortController | null>(null)
  const loadedRef = useRef<Loaded | null>(null)
  loadedRef.current = loaded

  const fetchPage = useCallback(
    async (offset: number) => {
      const gen = generation.current
      inflight.current?.abort()
      const ctl = new AbortController()
      inflight.current = ctl
      if (offset > 0) setMoreState('loading')
      try {
        const s = getSort(key)
        const page = await api.rows(
          {
            connectionId,
            schema,
            table,
            offset,
            limit: PAGE,
            search: search === '' ? undefined : search,
            sortColumn: s?.column ?? undefined,
            sortDirection: s?.column == null ? undefined : s.direction,
          },
          ctl.signal,
        )
        if (gen !== generation.current || ctl.signal.aborted) return
        const prev = offset === 0 ? null : loadedRef.current
        const columns = prev?.columns ?? page.columns
        // The title is the single-column key when there is one, else the first column.
        const pkIndex = page.primaryKey.length === 1 ? columns.findIndex((c) => c.name === page.primaryKey[0]) : -1
        const titleIndex = pkIndex >= 0 ? pkIndex : 0
        const values = prev === null ? [...page.rows] : [...prev.values, ...page.rows]
        const cards = prev === null ? [] : [...prev.cards]
        for (let i = cards.length; i < values.length; i++) cards.push(toCard(i, values[i], columns, titleIndex))
        const total = page.total >= 0 ? page.total : (prev?.total ?? -1)
        const done = page.rows.length < PAGE || (total >= 0 && values.length >= total) || values.length >= MAX_LOADED
        if (offset === 0 && prev === null && s === undefined) {
          setSort(key, { columns: page.columns.map((c) => c.name), column: null, direction: 'asc' })
        }
        setLoaded({ generation: gen, columns, primaryKey: page.primaryKey, previewColumns: page.previewColumns, values, cards, total, ms: page.queryMs, done })
        setError(null)
        setMoreState('idle')
      } catch (e) {
        if (gen !== generation.current || ctl.signal.aborted) return
        if (offset > 0) setMoreState('error')
        else setError(e instanceof ApiError ? e : new ApiError(String(e), 0))
      }
    },
    [connectionId, schema, table, key, search],
  )

  const reload = useCallback(() => {
    generation.current++
    setLoaded(null)
    setMoreState('idle')
    return fetchPage(0)
  }, [fetchPage])

  // A new search or sort starts over from the first page.
  const sortColumn = sort?.column
  const sortDirection = sort?.direction
  useEffect(() => {
    void reload()
  }, [reload, sortColumn, sortDirection])
  useEffect(() => () => inflight.current?.abort(), [])

  useEffect(() => {
    actions.openRow = (index) => {
      const l = loadedRef.current
      if (l === null || index >= l.values.length) return
      const rowKey = `${key}#${l.generation}#${index}`
      setOpenRow(rowKey, { columns: l.columns, values: l.values[index], primaryKey: l.primaryKey, previewColumns: l.previewColumns })
      nav.push('Row', { rowKey, title: l.cards[index]?.title ?? `Row ${index + 1}` })
    }
    actions.loadMore = (offset) => {
      const l = loadedRef.current
      if (l !== null && !l.done && offset === l.values.length) void fetchPage(offset)
    }
    actions.retryMore = () => {
      const l = loadedRef.current
      if (l !== null) void fetchPage(l.values.length)
    }
    actions.banner = () => {
      if (error?.unpaired === true) setPairing(null)
      else if (error?.switched === true) void api.connect(connectionId).then(() => reload(), (e) => setError(e instanceof ApiError ? e : new ApiError(String(e), 0)))
      else void reload()
    }
  }, [key, nav, fetchPage, reload, error, connectionId])

  const onSearch = useRef<(q: string) => void>(() => {})
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    onSearch.current = (q) => {
      clearTimeout(timer)
      timer = setTimeout(() => setSearch(q.trim()), SEARCH_DEBOUNCE_MS)
    }
    return () => clearTimeout(timer)
  }, [])

  // Appending a page adds only that page's items; earlier rows keep their
  // objects, so the comparator skips them and their cells stay bound.
  useEffect(() => {
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (loaded !== null) {
      const shown = loaded.values.length
      const parts = [rowsLabel(loaded.total)]
      if (loaded.total >= 0 && shown < loaded.total) parts.push(`${shown} loaded`)
      parts.push(`${loaded.ms} ms`)
      items.push({ type: 'summary', key: 'summary', data: { text: parts.join(' · ') } })
    }
    if (error !== null) {
      items.push({
        type: 'banner',
        key: 'error',
        data: { text: error.message, action: error.unpaired ? 'pair' : error.switched ? 'reopen' : error.status === 0 || error.status >= 500 ? 'retry' : null },
      })
    }
    if (loaded === null) {
      if (error === null) items.push({ type: 'empty', key: 'loading', data: { text: 'Loading rows', loading: true } })
    } else if (loaded.cards.length === 0) {
      items.push({ type: 'empty', key: 'none', data: { text: search === '' ? 'This table is empty' : `No rows match “${search}”`, loading: false } })
    } else {
      for (const card of loaded.cards) items.push({ type: 'row', key: `${loaded.generation}:${card.index}`, data: card })
      if (!loaded.done) items.push({ type: 'more', key: `more:${loaded.values.length}`, data: { offset: loaded.values.length, state: moreState } })
    }
    source.replaceData(items)
  }, [source, loaded, error, moreState, search])

  const sortLabel = sort?.column == null ? 'Default order' : `${sort.column} ${sort.direction === 'asc' ? '↑' : '↓'}`

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <View layout={{ paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 4, gap: 10 }}>
        <SearchField placeholder={`Search ${table}`} onChange={(q) => onSearch.current(q)} />
        <Pressable
          onPress={() => nav.push('Sort', { tableKey: key })}
          disabled={sort === undefined}
          layout={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, height: 32, paddingLeft: 12, paddingRight: 12 }}
          style={{ background: theme.groupedCard, cornerRadius: 16 }}
        >
          <Icon name="arrow-up-down" size={15} color={theme.iconMuted} />
          <Text fontSize={TEXT.label} color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
            {sortLabel}
          </Text>
        </Pressable>
      </View>
      <List
        dataSource={source}
        renderers={renderers}
        layout={{ flex: 1 }}
        estimatedItemSize={130}
        contentPadding={{ bottom: insets.bottom + 24 }}
        refreshControl={{
          refreshing,
          tintColor: theme.muted,
          onRefresh: () => {
            setRefreshing(true)
            void reload().finally(() => setRefreshing(false))
          },
        }}
      />
    </View>
  )
}
