import { useCallback, useEffect, useRef, useState } from 'react'
import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { ApiError, api } from '../api/client'
import type { Connection, Session } from '../api/types'
import { connectionWhere, engineLabel } from '../lib/format'
import { useNav } from '../navigation'
import { setPairing, usePairing } from '../state/pairing'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Banner, Notice } from '../ui/Controls'
import { IconButton, LargeTitle } from '../ui/Grouped'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'
import { useFocus } from '../lib/useFocus'

type ConnRow = { readonly conn: Connection; readonly active: boolean; readonly busy: boolean; readonly pos: CardPos }
type Rows = {
  top: { readonly host: string; readonly online: boolean | null }
  banner: { readonly text: string; readonly action: 'retry' | 'pair' | null }
  title: string
  conn: ConnRow
  empty: { readonly loading: boolean }
}

// Callbacks rows call; set by the mounted screen. One shared object rather
// than a closure per row, so recycled cells bind without new functions.
const actions = { open: (_c: Connection) => {}, settings: () => {}, retry: () => {}, repair: () => {} }

function TopRow(props: Rows['top']) {
  const insets = useSafeAreaInsets()
  const status = props.online === null ? 'Checking…' : props.online ? `Connected to ${props.host}` : `Can't reach ${props.host}`
  return (
    <LargeTitle
      title="Databases"
      subtitle={status}
      topInset={insets.top}
      trailing={<IconButton icon="settings" label="Settings" onPress={() => actions.settings()} />}
    />
  )
}

function ConnectionRow(props: ConnRow) {
  const theme = useTheme()
  const { conn } = props
  const where = connectionWhere(conn)
  const subtitle = where === '' ? engineLabel(conn.type) : `${engineLabel(conn.type)} · ${where}`
  return (
    <View layout={CELL_LAYOUT}>
      <View style={cardStyle(theme, props.pos)}>
        <CardSeparator pos={props.pos} />
        <Pressable
          onPress={() => actions.open(conn)}
          disabled={props.busy}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: rem(0.75), minHeight: rem(3.75), paddingHorizontal: rem(1), paddingVertical: rem(0.7) }}
        >
          <Icon name="database" size={20} color={props.active ? theme.primaryText : theme.icon} />
          <View layout={{ flex: 1, gap: 3 }}>
            <Text fontSize={TEXT.body} fontWeight={props.active ? 'semibold' : 'regular'} color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
              {conn.name || where || engineLabel(conn.type)}
            </Text>
            <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
              {subtitle}
            </Text>
          </View>
          {props.busy ? (
            <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
              Opening…
            </Text>
          ) : props.active ? (
            <View layout={{ paddingHorizontal: 8, paddingVertical: 3 }} style={{ background: theme.card, cornerRadius: 9 }}>
              <Text fontSize={TEXT.caption} fontWeight="medium" color={theme.online} numberOfLines={1} iosRenderer="core-text">
                Open
              </Text>
            </View>
          ) : null}
          <Icon name="chevron-right" size={16} color={theme.chevron} />
        </Pressable>
      </View>
    </View>
  )
}

const renderers: ListRenderers<Rows> = {
  top: ({ item }) => <TopRow {...item.data} />,
  banner: ({ item }) => (
    <View layout={{ paddingHorizontal: 16, paddingTop: 8 }}>
      <Banner
        tone="danger"
        text={item.data.text}
        actionTitle={item.data.action === 'retry' ? 'Retry' : item.data.action === 'pair' ? 'Pair again' : undefined}
        onPress={item.data.action === 'retry' ? () => actions.retry() : item.data.action === 'pair' ? () => actions.repair() : undefined}
      />
    </View>
  ),
  title: ({ item }) => <SectionTitle title={item.data} />,
  conn: ({ item }) => <ConnectionRow {...item.data} />,
  empty: ({ item }) =>
    item.data.loading ? (
      <Notice title="Loading connections" />
    ) : (
      <Notice icon="database" title="No saved connections" message="Add a connection in Stroke on your computer and it shows up here." />
    ),
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      top: (a, b) => a.data.host === b.data.host && a.data.online === b.data.online,
      banner: (a, b) => a.data.text === b.data.text && a.data.action === b.data.action,
      title: (a, b) => a.data === b.data,
      conn: (a, b) =>
        a.data.conn === b.data.conn && a.data.active === b.data.active && a.data.busy === b.data.busy && a.data.pos === b.data.pos,
      empty: (a, b) => a.data.loading === b.data.loading,
    },
  })
}

export function DatabasesScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const pairing = usePairing()
  const [source] = useState(createSource)
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const loadSeq = useRef(0)

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    try {
      const s = await api.session()
      if (seq !== loadSeq.current) return
      setSession(s)
      setError(null)
    } catch (e) {
      if (seq !== loadSeq.current) return
      setError(e instanceof ApiError ? e : new ApiError(String(e), 0))
    }
  }, [])

  // Reload whenever the screen comes back into view: the computer may have
  // switched databases or saved a new one meanwhile. Nothing polls.
  useFocus(load)

  const open = useCallback(
    async (conn: Connection) => {
      if (busyId !== null) return
      if (session?.activeId === conn.id) {
        nav.push('Tables', { connectionId: conn.id, name: conn.name })
        return
      }
      setBusyId(conn.id)
      setError(null)
      try {
        await api.connect(conn.id)
        setSession((s) => (s === null ? s : { ...s, activeId: conn.id, connected: true }))
        nav.push('Tables', { connectionId: conn.id, name: conn.name })
      } catch (e) {
        setError(e instanceof ApiError ? e : new ApiError(String(e), 0))
      } finally {
        setBusyId(null)
      }
    },
    [busyId, session?.activeId, nav],
  )

  useEffect(() => {
    actions.open = (c) => void open(c)
    actions.settings = () => nav.push('Settings')
    actions.retry = () => void load()
    actions.repair = () => setPairing(null)
  }, [open, nav, load])

  // One snapshot per state change; the list diffs it by key.
  useEffect(() => {
    const host = session?.hostName ?? pairing?.hostName ?? 'your computer'
    const items: Parameters<typeof source.replaceData>[0][number][] = [
      // Unknown until the first answer; offline only when the computer can't be reached.
      { type: 'top', key: 'top', data: { host, online: session === null && error === null ? null : !(error !== null && error.status === 0) } },
    ]
    if (error !== null) {
      items.push({
        type: 'banner',
        key: 'error',
        data: { text: error.message, action: error.unpaired ? 'pair' : error.status === 0 || error.status >= 500 ? 'retry' : null },
      })
    }
    const conns = session?.connections ?? []
    if (conns.length === 0) {
      if (error === null || session === null) items.push({ type: 'empty', key: 'empty', data: { loading: session === null && error === null } })
    } else {
      items.push({ type: 'title', key: 'title', data: `On ${host}` })
      conns.forEach((conn, i) =>
        items.push({
          type: 'conn',
          key: conn.id,
          data: { conn, active: session?.activeId === conn.id, busy: busyId === conn.id, pos: cardPos(i, conns.length) },
        }),
      )
    }
    source.replaceData(items)
  }, [source, session, error, busyId, pairing?.hostName])

  return (
    <List
      dataSource={source}
      renderers={renderers}
      layout={{ flex: 1 }}
      style={{ background: theme.screen }}
      estimatedItemSize={60}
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
  )
}
