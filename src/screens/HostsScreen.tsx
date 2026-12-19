import { useCallback, useEffect, useRef, useState } from 'react'
import { List, ListDataSource, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { asApiError } from '../api/errors'
import { relayOnline } from '../api/relay'
import type { ScanOutcome } from '../lib/flows'
import { useFocus } from '../lib/useFocus'
import { useScan } from '../lib/useScan'
import { useNav } from '../navigation'
import { useAccount } from '../state/account'
import { syncAccountHosts, useHosts, type Host } from '../state/hosts'
import { CardSeparator, CELL_LAYOUT, cardPos, cardStyle, SectionTitle, type CardPos } from '../ui/cardRows'
import { Banner, Notice, SkeletonRows } from '../ui/Controls'
import { IconButton, LargeTitle } from '../ui/Grouped'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { ScanFlash } from '../ui/ScanFlash'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

type Online = boolean | null
type HostRow = { readonly host: Host; readonly online: Online; readonly pos: CardPos }
type Rows = {
  top: { readonly subtitle: string }
  banner: { readonly text: string; readonly tone: 'warning' | 'danger'; readonly action: 'unlock' | 'dismiss' | 'paste' | null }
  title: string
  host: HostRow
  empty: { readonly busy: boolean }
}

const actions = { open: (_h: Host) => {}, scan: () => {}, settings: () => {}, banner: (_a: 'unlock' | 'dismiss' | 'paste') => {} }

function TopRow(props: Rows['top']) {
  const insets = useSafeAreaInsets()
  return (
    <LargeTitle
      title="Stroke"
      subtitle={props.subtitle}
      topInset={insets.top}
      trailing={
        <View layout={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon="scan-line" label="Scan a code" onPress={() => actions.scan()} />
          <IconButton icon="settings" label="Settings" onPress={() => actions.settings()} />
        </View>
      }
    />
  )
}

function HostCell(props: HostRow) {
  const theme = useTheme()
  const { host, online } = props
  const state = online === null ? 'Checking' : online ? 'Online' : host.kind === 'desktop' ? 'Asleep: open Stroke on it' : 'Asleep: start strokedb pair'
  return (
    <View layout={CELL_LAYOUT}>
      <View style={cardStyle(theme, props.pos)}>
        <CardSeparator pos={props.pos} />
        <Pressable
          onPress={() => actions.open(host)}
          pressKey={host.id}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: rem(0.75), minHeight: rem(3.75), paddingHorizontal: rem(1), paddingVertical: rem(0.7) }}
        >
          <Icon name={host.kind === 'desktop' ? 'laptop' : 'server'} size={20} color={theme.icon} />
          <View layout={{ flex: 1, gap: 3 }}>
            <Text fontSize={TEXT.body} color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
              {host.name}
            </Text>
            <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View layout={{ width: 7, height: 7 }} style={{ background: online === true ? theme.online : theme.tertiary, cornerRadius: 3.5 }} />
              <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
                {state}
              </Text>
            </View>
          </View>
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
        tone={item.data.tone}
        text={item.data.text}
        actionTitle={item.data.action === 'unlock' ? 'Unlock' : item.data.action === 'paste' ? 'Paste a link' : item.data.action === 'dismiss' ? 'OK' : undefined}
        onPress={item.data.action === null ? undefined : () => actions.banner(item.data.action as 'unlock' | 'dismiss' | 'paste')}
      />
    </View>
  ),
  title: ({ item }) => <SectionTitle title={item.data} />,
  host: ({ item }) => <HostCell {...item.data} />,
  empty: ({ item }) =>
    item.data.busy ? (
      <SkeletonRows count={3} lines={2} />
    ) : (
      <Notice
        icon="server"
        title="No computers or servers yet"
        message="Scan the code from npx strokedb pair on a server, or from Stroke, Settings, Phone access on your computer."
        action={{ title: 'Scan a code', onPress: () => actions.scan() }}
      />
    ),
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      top: (a, b) => a.data.subtitle === b.data.subtitle,
      banner: (a, b) => a.data.text === b.data.text && a.data.action === b.data.action && a.data.tone === b.data.tone,
      title: (a, b) => a.data === b.data,
      host: (a, b) => a.data.host === b.data.host && a.data.online === b.data.online && a.data.pos === b.data.pos,
      empty: (a, b) => a.data.busy === b.data.busy,
    },
  })
}

/** Every host this phone knows, with whether it holds its relay room right now. */
export function HostsScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const hosts = useHosts()
  const acct = useAccount()
  const [source] = useState(createSource)
  const [online, setOnline] = useState<ReadonlyMap<string, boolean>>(new Map())
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const hostsRef = useRef(hosts)
  hostsRef.current = hosts

  const onScanned = useCallback(
    (o: ScanOutcome) => {
      if (o.type === 'host') nav.push('Connections', { hostId: o.host.id, name: o.host.name })
      else if (o.needsPassphrase) nav.push('Unlock')
    },
    [nav],
  )
  const { scan, paste, flash, error: scanError, clearError } = useScan(onScanned)

  const checkOnline = useCallback(async (list: readonly Host[]) => {
    // One cheap status call per host, all at once; a failed check reads as asleep.
    const results = await Promise.all(list.map((h) => relayOnline(h).then((up) => [h.id, up] as const, () => [h.id, false] as const)))
    setOnline(new Map(results))
  }, [])

  const load = useCallback(async () => {
    if (acct?.syncKey != null) {
      setSyncing(true)
      try {
        const { unreadable } = await syncAccountHosts()
        setNotice(unreadable > 0 ? `${unreadable} host${unreadable === 1 ? '' : 's'} on your account didn't open with this sync key. Sync was reset: unlock again.` : null)
      } catch (e) {
        const err = asApiError(e)
        if (err.status !== -1) setNotice(err.unreachable ? 'Offline: showing the hosts saved on this phone.' : err.message)
      } finally {
        setSyncing(false)
      }
    }
    await checkOnline(hostsRef.current)
  }, [acct?.syncKey, checkOnline])

  useFocus(load)
  // A host added or removed: check the new list.
  useEffect(() => {
    void checkOnline(hosts)
  }, [hosts, checkOnline])

  useEffect(() => {
    actions.open = (h) => nav.push('Connections', { hostId: h.id, name: h.name })
    actions.scan = () => void scan()
    actions.settings = () => nav.push('Settings')
    actions.banner = (a) => {
      if (a === 'unlock') nav.push('Unlock')
      else if (a === 'paste') void paste()
      else {
        setNotice(null)
        clearError()
      }
    }
  }, [nav, scan, paste, clearError])

  useEffect(() => {
    const subtitle = acct === null ? 'Not signed in' : acct.user.email
    const items: Parameters<typeof source.replaceData>[0][number][] = [{ type: 'top', key: 'top', data: { subtitle } }]
    if (scanError !== null) items.push({ type: 'banner', key: 'scan', data: { text: scanError, tone: 'danger', action: 'paste' } })
    if (notice !== null) items.push({ type: 'banner', key: 'notice', data: { text: notice, tone: 'danger', action: 'dismiss' } })
    if (acct !== null && acct.syncKey === null) {
      items.push({ type: 'banner', key: 'unlock', data: { text: "Unlock to see your account's computers and servers.", tone: 'warning', action: 'unlock' } })
    }
    if (hosts.length === 0) {
      items.push({ type: 'empty', key: 'empty', data: { busy: syncing } })
    } else {
      const groups: [string, readonly Host[]][] = [
        ['Servers', hosts.filter((h) => h.kind === 'server')],
        ['Computers', hosts.filter((h) => h.kind === 'desktop')],
      ]
      for (const [title, list] of groups) {
        if (list.length === 0) continue
        items.push({ type: 'title', key: `title-${title}`, data: title })
        list.forEach((host, i) =>
          items.push({ type: 'host', key: host.id, data: { host, online: online.has(host.id) ? (online.get(host.id) ?? false) : null, pos: cardPos(i, list.length) } }),
        )
      }
    }
    source.replaceData(items)
  }, [source, hosts, online, acct, syncing, notice, scanError])

  return (
    <View layout={{ flex: 1 }}>
      <List
        dataSource={source}
        renderers={renderers}
        layout={{ flex: 1 }}
        style={{ background: theme.screen }}
        estimatedItemSize={64}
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
      <ScanFlash visible={flash} />
    </View>
  )
}
