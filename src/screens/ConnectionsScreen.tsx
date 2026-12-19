import { useCallback, useEffect, useState } from 'react'
import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { hostApi } from '../api/client'
import { ApiError, asApiError } from '../api/errors'
import type { Connection, HostInfo } from '../api/types'
import { connectionWhere, engineLabel } from '../lib/format'
import { useFocus } from '../lib/useFocus'
import { useNav, type ScreenProps } from '../navigation'
import { arrayOf, ago, readCache, writeCache } from '../state/cache'
import { getHost } from '../state/hosts'
import { isObject } from '../state/storage'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Banner, Notice, SkeletonRows } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

type ConnRow = { readonly conn: Connection; readonly pos: CardPos }
type Rows = {
  banner: { readonly text: string; readonly retry: boolean; readonly tone: 'warning' | 'danger' }
  title: string
  conn: ConnRow
  empty: { readonly loading: boolean; readonly kind: 'server' | 'desktop' }
}

const actions = { open: (_c: Connection) => {}, retry: () => {} }

function ConnectionCell(props: ConnRow) {
  const theme = useTheme()
  const { conn } = props
  const where = connectionWhere(conn)
  return (
    <View layout={CELL_LAYOUT}>
      <View style={cardStyle(theme, props.pos)}>
        <CardSeparator pos={props.pos} />
        <Pressable
          onPress={() => actions.open(conn)}
          pressKey={conn.id}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: rem(0.75), minHeight: rem(3.75), paddingHorizontal: rem(1), paddingVertical: rem(0.7) }}
        >
          <Icon name="database" size={20} color={theme.icon} />
          <View layout={{ flex: 1, gap: 3 }}>
            <Text fontSize={TEXT.body} color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
              {conn.name || where || engineLabel(conn.engine)}
            </Text>
            <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
              {where === '' ? engineLabel(conn.engine) : `${engineLabel(conn.engine)} · ${where}`}
            </Text>
          </View>
          <Icon name="chevron-right" size={16} color={theme.chevron} />
        </Pressable>
      </View>
    </View>
  )
}

const renderers: ListRenderers<Rows> = {
  banner: ({ item }) => (
    <View layout={{ paddingHorizontal: 16, paddingTop: 12 }}>
      <Banner tone={item.data.tone} text={item.data.text} actionTitle={item.data.retry ? 'Retry' : undefined} onPress={item.data.retry ? () => actions.retry() : undefined} />
    </View>
  ),
  title: ({ item }) => <SectionTitle title={item.data} />,
  conn: ({ item }) => <ConnectionCell {...item.data} />,
  empty: ({ item }) =>
    item.data.loading ? (
      <SkeletonRows count={3} lines={2} />
    ) : (
      <Notice
        icon="database"
        title="No databases here"
        message={item.data.kind === 'desktop' ? 'Save a SQL connection in Stroke on this computer and it shows up here.' : 'Start strokedb pair with a connection string or a database file.'}
      />
    ),
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      banner: (a, b) => a.data.text === b.data.text && a.data.retry === b.data.retry && a.data.tone === b.data.tone,
      title: (a, b) => a.data === b.data,
      conn: (a, b) => a.data.conn === b.data.conn && a.data.pos === b.data.pos,
      empty: (a, b) => a.data.loading === b.data.loading && a.data.kind === b.data.kind,
    },
  })
}

const isConnection = (v: unknown): v is Connection =>
  isObject(v) && typeof v.id === 'string' && typeof v.name === 'string' && typeof v.engine === 'string' && typeof v.database === 'string' && typeof v.host === 'string'
const cacheKey = (hostId: string) => `${hostId}\u0000connections`

/**
 * The databases a host offers. The list from last time shows at once and
 * refreshes behind; when the host can't be reached, it stays with a note.
 */
export function ConnectionsScreen({ route }: ScreenProps<'Connections'>) {
  const { hostId } = route.params
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const [source] = useState(createSource)
  const [info, setInfo] = useState<HostInfo | null>(null)
  const [cached] = useState(() => readCache(cacheKey(hostId), arrayOf(isConnection)))
  const [conns, setConns] = useState<readonly Connection[] | null>(cached?.data ?? null)
  const [cachedAt, setCachedAt] = useState<number | null>(cached?.at ?? null)
  const [error, setError] = useState<ApiError | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const host = getHost(hostId)

  const load = useCallback(async () => {
    const h = getHost(hostId)
    if (h === null) {
      setError(new ApiError('This host was forgotten on this phone.', 404))
      return
    }
    const api = hostApi(h)
    try {
      const [i, c] = await Promise.all([api.info(), api.connections()])
      setInfo(i)
      setConns(c)
      setCachedAt(null)
      setError(null)
      writeCache(cacheKey(hostId), c)
    } catch (e) {
      setError(asApiError(e))
    }
  }, [hostId])

  useFocus(load)

  useEffect(() => {
    actions.open = (c) => nav.push('Tables', { hostId, connectionId: c.id, name: c.name || engineLabel(c.engine), engine: c.engine })
    actions.retry = () => void load()
  }, [nav, hostId, load])

  useEffect(() => {
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (error !== null) {
      // Cached databases still open from here; say how old they are.
      const stale = conns !== null && cachedAt !== null
      const text = stale ? `${error.message} Showing the list from ${ago(cachedAt)}.` : error.message
      items.push({ type: 'banner', key: 'error', data: { text, retry: error.retryable, tone: stale ? 'warning' : 'danger' } })
    }
    const kind = info?.kind ?? host?.kind ?? 'server'
    if (conns === null || conns.length === 0) {
      if (error === null || conns !== null) items.push({ type: 'empty', key: 'empty', data: { loading: conns === null, kind } })
    } else {
      items.push({ type: 'title', key: 'title', data: `${conns.length} ${conns.length === 1 ? 'database' : 'databases'} · read-only` })
      conns.forEach((conn, i) => items.push({ type: 'conn', key: conn.id, data: { conn, pos: cardPos(i, conns.length) } }))
    }
    source.replaceData(items)
  }, [source, conns, info, error, host?.kind, cachedAt])

  return (
    <List
      dataSource={source}
      renderers={renderers}
      layout={{ flex: 1 }}
      style={{ background: theme.screen }}
      estimatedItemSize={60}
      contentPadding={{ top: insets.top, bottom: insets.bottom + 24 }}
      refreshControl={{
        refreshing,
        tintColor: theme.muted,
        onRefresh: () => {
          setRefreshing(true)
          void load().finally(() => setRefreshing(false))
        },
      }}
    />
  )
}
