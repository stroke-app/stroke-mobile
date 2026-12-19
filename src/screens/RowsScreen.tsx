import { useCallback, useEffect, useRef, useState } from 'react'
import { List, ListDataSource, Text, TextInput, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { hostApi } from '../api/client'
import { ApiError, asApiError } from '../api/errors'
import type { Cell, Column } from '../api/types'
import { toCard, type Line, type RowCard } from '../lib/cards'
import { rowsLabel, thousands } from '../lib/format'
import { useNav, type ScreenProps } from '../navigation'
import { getFilter, getSort, setFilter, setOpenRow, setSort, tableKey, useSort } from '../state/browse'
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
  readonly total: number
  readonly estimated: boolean
  readonly ms: number
  readonly done: boolean
}

/** The WHERE filter: monospace, no autocorrect, applied on return. */
function FilterField(props: { readonly initial: string; readonly onApply: (where: string) => void; readonly clearRef: { current: () => void } }) {
  const theme = useTheme()
  const text = useRef(props.initial)
  const [hasText, setHasText] = useState(props.initial !== '')
  const apply = () => props.onApply(text.current.trim())
  const { setRef, apply: applyTraits, ref } = useFieldTraits(FILTER_TRAITS, apply)
  props.clearRef.current = () => {
    ref.current?.setText('')
    text.current = ''
    setHasText(false)
    props.onApply('')
  }
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 12 }} style={{ background: theme.groupedCard, cornerRadius: 22 }}>
      <Text fontSize={TEXT.label} fontWeight="semibold" color={theme.iconMuted} numberOfLines={1} iosRenderer="core-text">
        WHERE
      </Text>
      <TextInput
        ref={setRef}
        placeholder="status = 'paid'"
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
const FILTER_TRAITS = { secure: false, autocorrect: false, monospace: true } as const

export function RowsScreen({ route }: ScreenProps<'Rows'>) {
  const { hostId, connectionId, schema, table } = route.params
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const key = tableKey(hostId, connectionId, schema, table)
  const sort = useSort(key)
  const [source] = useState(createSource)
  const [where, setWhere] = useState(() => getFilter(key))
  const [columns, setColumns] = useState<readonly Column[] | null>(null)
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
      (c) => !ctl.signal.aborted && setColumns(c),
      () => {},
    )
    return () => ctl.abort()
  }, [hostId, connectionId, schema, table])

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
          { connection: connectionId, schema, table, offset, limit: PAGE, where: where === '' ? undefined : where, sort: s?.column == null ? undefined : { column: s.column, dir: s.direction } },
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
        for (let i = cards.length; i < values.length; i++) cards.push(toCard(i, values[i], cols, titleIndex))
        const total = page.total >= 0 ? page.total : (prev?.total ?? -1)
        const done = page.rows.length < PAGE || (total >= 0 && values.length >= total) || values.length >= MAX_LOADED
        if (offset === 0 && (s === undefined || s.columns.length === 0)) {
          setSort(key, { columns: page.columns, column: s?.column ?? null, direction: s?.direction ?? 'asc' })
        }
        setLoaded({ generation: gen, columns: cols, values, cards, total, estimated: page.estimated === true, ms, done })
        setError(null)
        setMoreState('idle')
      } catch (e) {
        if (gen !== generation.current || ctl.signal.aborted) return
        if (offset > 0) setMoreState('error')
        else setError(asApiError(e))
      }
    },
    [hostId, connectionId, schema, table, key, where],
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
    void reload()
  }, [reload, sortColumn, sortDirection])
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

  const applyWhere = useCallback(
    (w: string) => {
      setFilter(key, w)
      setWhere(w)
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
      items.push({ type: 'empty', key: 'none', data: { text: where === '' ? 'This table is empty' : 'No rows match this filter', filtered: where !== '' } })
    } else {
      for (const card of loaded.cards) items.push({ type: 'row', key: `${loaded.generation}:${card.index}`, data: card })
      if (!loaded.done) items.push({ type: 'more', key: `more:${loaded.values.length}`, data: { offset: loaded.values.length, state: moreState } })
    }
    source.replaceData(items)
  }, [source, loaded, error, moreState, where])

  const sortLabel = sort?.column == null ? 'Default order' : `${sort.column} ${sort.direction === 'asc' ? '↑' : '↓'}`

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <View layout={{ paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 2, gap: 4 }}>
        <FilterField initial={where} onApply={applyWhere} clearRef={clearFilter} />
        <View layout={{ flexDirection: 'row', gap: 8 }}>
          <Chip icon="arrow-up-down" title={sortLabel} disabled={sort === undefined || sort.columns.length === 0} onPress={() => nav.push('Sort', { tableKey: key })} />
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
