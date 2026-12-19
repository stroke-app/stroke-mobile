import { useCallback, useEffect, useRef, useState } from 'react'
import { List, ListDataSource, Text, TextInput, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { hostApi } from '../api/client'
import { ApiError, asApiError } from '../api/errors'
import type { Cell, Column } from '../api/types'
import { previewIndexes, toCard, type Line, type RowCard } from '../lib/cards'
import { rowsLabel, thousands } from '../lib/format'
import { searchWhere } from '../lib/search'
import { useNav, type ScreenProps } from '../navigation'
import { getFilter, getShown, getSort, setFilter, setOpenRow, setSort, setTableColumns, tableKey, useShown, useSort, type FilterMode } from '../state/browse'
import { getHost } from '../state/hosts'
import { Banner, Button, Chip, Notice, SkeletonRows, useFieldTraits } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme, type Theme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

const PAGE = 50
/** A table with this many loaded rows stops loading more, to keep memory flat. */
const MAX_LOADED = 5000

type Rows = {
  summary: { readonly text: string }
  banner: { readonly text: string; readonly retry: boolean }
  row: RowCard
  more: { readonly offset: number; readonly state: 'idle' | 'loading' | 'error' }
  skeleton: number
  empty: { readonly text: string; readonly filtered: boolean }
}

const actions = { openRow: (_index: number) => {}, loadMore: (_offset: number) => {}, retry: () => {}, retryMore: () => {}, clearFilter: () => {} }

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
        pressKey={props.index}
        feedback="spring"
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
        Loading more rows
      </Text>
    </View>
  )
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

const renderers: ListRenderers<Rows> = {
  summary: ({ item }) => <Summary text={item.data.text} />,
  banner: ({ item }) => (
    <View layout={{ paddingHorizontal: 16, paddingTop: 10 }}>
      <Banner tone="danger" text={item.data.text} actionTitle={item.data.retry ? 'Retry' : undefined} onPress={item.data.retry ? () => actions.retry() : undefined} />
    </View>
  ),
  row: ({ item }) => <RowCardView {...item.data} />,
  more: ({ item }) => <MoreRow {...item.data} />,
  skeleton: ({ item }) => <SkeletonRows count={item.data} lines={3} card />,
  empty: ({ item }) => (
    <Notice
      icon="search"
      title={item.data.text}
      action={item.data.filtered ? { title: 'Clear filter', onPress: () => actions.clearFilter() } : undefined}
    />
  ),
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      summary: (a, b) => a.data.text === b.data.text,
      banner: (a, b) => a.data.text === b.data.text && a.data.retry === b.data.retry,
      // A loaded row never changes; a new filter or sort gives rows new keys.
      row: (a, b) => a.data === b.data,
      more: (a, b) => a.data.offset === b.data.offset && a.data.state === b.data.state,
      skeleton: (a, b) => a.data === b.data,
      empty: (a, b) => a.data.text === b.data.text && a.data.filtered === b.data.filtered,
    },
  })
}

interface Loaded {
  readonly generation: number
  readonly columns: readonly string[]
  readonly values: (readonly Cell[])[]
  readonly cards: RowCard[]
  readonly titleIndex: number
  readonly total: number
  readonly estimated: boolean
  readonly ms: number
  readonly done: boolean
}

/**
 * The row filter. Search (the default) finds text anywhere in the text columns;
 * tapping its label switches to a raw WHERE clause, monospace with no
 * autocorrect. Applied on return; each table keeps its text and mode.
 */
function FilterField(props: {
  readonly initial: string
  readonly mode: FilterMode
  readonly onApply: (where: string, mode: FilterMode) => void
  readonly clearRef: { current: () => void }
}) {
  const theme = useTheme()
  const text = useRef(props.initial)
  const [hasText, setHasText] = useState(props.initial !== '')
  const mode = props.mode
  const apply = () => props.onApply(text.current.trim(), mode)
  const { setRef, apply: applyTraits, ref } = useFieldTraits(mode === 'sql' ? SQL_TRAITS : SEARCH_TRAITS, apply)
  props.clearRef.current = () => {
    ref.current?.setText('')
    text.current = ''
    setHasText(false)
    props.onApply('', mode)
  }
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 }} style={{ background: theme.groupedCard, cornerRadius: 22 }}>
      <Pressable
        onPress={() => props.onApply(text.current.trim(), mode === 'sql' ? 'search' : 'sql')}
        layout={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 14, paddingRight: 4 }}
      >
        {mode === 'search' ? (
          <Icon name="search" size={16} color={theme.iconMuted} />
        ) : (
          <Text fontSize={TEXT.label} fontWeight="semibold" color={theme.iconMuted} numberOfLines={1} iosRenderer="core-text">
            WHERE
          </Text>
        )}
        <Icon name="chevron-down" size={12} color={theme.iconMuted} />
      </Pressable>
      <TextInput
        ref={setRef}
        placeholder={mode === 'sql' ? "status = 'paid'" : 'Search text columns'}
        defaultValue={props.initial}
        onSelectionChanged={applyTraits}
        onTextChanged={(c) => {
          text.current = c.text
          setHasText(c.text !== '')
        }}
        layout={{ flex: 1, height: 44 }}
      />
      {hasText ? (
        <Pressable onPress={() => props.clearRef.current()} layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <View layout={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }} style={{ background: theme.tertiary, cornerRadius: 10 }}>
            <Icon name="x" size={13} color={theme.groupedCard} />
          </View>
        </Pressable>
      ) : (
        <View layout={{ width: 8 }} />
      )}
    </View>
  )
}
const SQL_TRAITS = { secure: false, autocorrect: false, monospace: true } as const
const SEARCH_TRAITS = { secure: false, autocorrect: false, monospace: false } as const

export function RowsScreen({ route }: ScreenProps<'Rows'>) {
  const { hostId, connectionId, schema, table, engine } = route.params
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const key = tableKey(hostId, connectionId, schema, table)
  const sort = useSort(key)
  const [source] = useState(createSource)
  const [filter, setFilterState] = useState(() => getFilter(key))
  const where = filter.where
  const shown = useShown(key)
  const [columns, setColumns] = useState<readonly Column[] | null>(null)
  const [columnsFailed, setColumnsFailed] = useState(false)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [refreshing, setRefreshing] = useState(false)
  const generation = useRef(0)
  const inflight = useRef<AbortController | null>(null)
  const loadedRef = useRef<Loaded | null>(null)
  loadedRef.current = loaded
  const columnsRef = useRef(columns)
  columnsRef.current = columns
  const clearFilter = useRef(() => {})

  // Types and the primary key, once per visit; rows read without them if this fails.
  useEffect(() => {
    const host = getHost(hostId)
    if (host === null) return
    const ctl = new AbortController()
    hostApi(host).columns(connectionId, schema, table, ctl.signal).then(
      (c) => {
        if (ctl.signal.aborted) return
        setColumns(c)
        setTableColumns(tableKey(hostId, connectionId, schema, table), c)
      },
      () => !ctl.signal.aborted && setColumnsFailed(true),
    )
    return () => ctl.abort()
  }, [hostId, connectionId, schema, table])

  const waitingForColumns = filter.mode === 'search' && where !== '' && columns === null && !columnsFailed
  const effectiveWhere = filter.mode === 'sql' ? where : searchWhere(engine, where, columns ?? [])

  const fetchPage = useCallback(
    async (offset: number) => {
      const gen = generation.current
      // A newer request supersedes the one in flight.
      inflight.current?.abort()
      const ctl = new AbortController()
      inflight.current = ctl
      if (offset > 0) setMoreState('loading')
      const host = getHost(hostId)
      if (host === null) {
        setError(new ApiError('This host was forgotten on this phone.', 404))
        return
      }
      const started = performance.now()
      try {
        const s = getSort(key)
        const page = await hostApi(host).rows(
          { connection: connectionId, schema, table, offset, limit: PAGE, where: effectiveWhere === '' ? undefined : effectiveWhere, sort: s?.column == null ? undefined : { column: s.column, dir: s.direction } },
          ctl.signal,
        )
        if (gen !== generation.current || ctl.signal.aborted) return
        const ms = Math.round(performance.now() - started)
        const prev = offset === 0 ? null : loadedRef.current
        const cols = prev?.columns ?? page.columns
        // The title is the single-column key when there is one, else the first column.
        const pk = (columnsRef.current ?? []).filter((c) => c.primaryKey)
        const pkIndex = pk.length === 1 ? cols.indexOf(pk[0].name) : -1
        const titleIndex = pkIndex >= 0 ? pkIndex : 0
        const values = prev === null ? [...page.rows] : [...prev.values, ...page.rows]
        const cards = prev === null ? [] : [...prev.cards]
        const preview = previewIndexes(cols, titleIndex, getShown(key))
        for (let i = cards.length; i < values.length; i++) cards.push(toCard(i, values[i], cols, titleIndex, preview))
        const total = page.total >= 0 ? page.total : (prev?.total ?? -1)
        const done = page.rows.length < PAGE || (total >= 0 && values.length >= total) || values.length >= MAX_LOADED
        if (offset === 0 && (s === undefined || s.columns.length === 0)) {
          setSort(key, { columns: page.columns, column: s?.column ?? null, direction: s?.direction ?? 'asc' })
        }
        setLoaded({ generation: gen, columns: cols, values, cards, titleIndex, total, estimated: page.estimated === true, ms, done })
        setError(null)
        setMoreState('idle')
      } catch (e) {
        if (gen !== generation.current || ctl.signal.aborted) return
        if (offset > 0) setMoreState('error')
        else setError(asApiError(e))
      }
    },
    [hostId, connectionId, schema, table, key, effectiveWhere],
  )

  const reload = useCallback(() => {
    generation.current++
    setLoaded(null)
    setMoreState('idle')
    return fetchPage(0)
  }, [fetchPage])

  // A new filter or sort starts over from the first page.
  const sortColumn = sort?.column
  const sortDirection = sort?.direction
  useEffect(() => {
    if (waitingForColumns) return
    void reload()
  }, [reload, sortColumn, sortDirection, waitingForColumns])

  // Other card columns: rebuild the loaded cards in one pass, no refetch.
  const firstShown = useRef(true)
  useEffect(() => {
    if (firstShown.current) {
      firstShown.current = false
      return
    }
    setLoaded((l) => {
      if (l === null) return l
      const preview = previewIndexes(l.columns, l.titleIndex, shown)
      return { ...l, cards: l.values.map((row, i) => toCard(i, row, l.columns, l.titleIndex, preview)) }
    })
  }, [shown])
  useEffect(() => () => inflight.current?.abort(), [])

  useEffect(() => {
    actions.openRow = (index) => {
      const l = loadedRef.current
      if (l === null || index >= l.values.length) return
      const rowKey = `${key}#${l.generation}#${index}`
      const types = new Map((columnsRef.current ?? []).map((c) => [c.name, c]))
      setOpenRow(rowKey, {
        columns: l.columns.map((name) => ({ name, type: types.get(name)?.type ?? '' })),
        values: l.values[index],
        primaryKey: (columnsRef.current ?? []).filter((c) => c.primaryKey).map((c) => c.name),
      })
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
    actions.retry = () => void reload()
    actions.clearFilter = () => clearFilter.current()
  }, [key, nav, fetchPage, reload])

  const applyFilter = useCallback(
    (w: string, mode: FilterMode) => {
      setFilter(key, w, mode)
      setFilterState({ where: w, mode })
    },
    [key],
  )

  // Appending a page adds only that page's items; earlier rows keep their
  // objects, so the comparator skips them and their cells stay bound.
  useEffect(() => {
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (loaded !== null) {
      const shown = loaded.values.length
      const parts = [loaded.estimated ? `about ${rowsLabel(loaded.total)}` : rowsLabel(loaded.total)]
      if (loaded.total >= 0 && shown < loaded.total) parts.push(`${thousands(shown)} loaded`)
      parts.push(`${loaded.ms} ms`)
      items.push({ type: 'summary', key: 'summary', data: { text: parts.join(' · ') } })
    }
    if (error !== null) items.push({ type: 'banner', key: 'error', data: { text: error.message, retry: error.retryable || error.status === 400 } })
    if (loaded === null) {
      if (error === null) items.push({ type: 'skeleton', key: 'skeleton', data: 5 })
    } else if (loaded.cards.length === 0) {
      const text = where === '' ? 'This table is empty' : filter.mode === 'search' ? `No rows contain “${where}”` : 'No rows match this filter'
      items.push({ type: 'empty', key: 'none', data: { text, filtered: where !== '' } })
    } else {
      for (const card of loaded.cards) items.push({ type: 'row', key: `${loaded.generation}:${card.index}`, data: card })
      if (!loaded.done) items.push({ type: 'more', key: `more:${loaded.values.length}`, data: { offset: loaded.values.length, state: moreState } })
    }
    source.replaceData(items)
  }, [source, loaded, error, moreState, where, filter.mode])

  const sortLabel = sort?.column == null ? 'Default order' : `${sort.column} ${sort.direction === 'asc' ? '↑' : '↓'}`

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <View layout={{ paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 2, gap: 4 }}>
        <FilterField initial={where} mode={filter.mode} onApply={applyFilter} clearRef={clearFilter} />
        <View layout={{ flexDirection: 'row', gap: 8 }}>
          <Chip icon="arrow-up-down" title={sortLabel} disabled={sort === undefined || sort.columns.length === 0} onPress={() => nav.push('Sort', { tableKey: key })} />
          <Chip
            icon="eye"
            title={shown === null ? 'Columns' : `${shown.length} column${shown.length === 1 ? '' : 's'}`}
            disabled={loaded === null}
            onPress={() => nav.push('Columns', { tableKey: key })}
          />
        </View>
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
