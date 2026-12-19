import { useCallback, useEffect, useRef, useState } from 'react'
import { Keyboard, List, ListDataSource, Text, TextInput, View, useKeyboardInset, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'

import { hostApi, QUERY_ROW_CAP } from '../api/client'
import { asApiError } from '../api/errors'
import type { Cell } from '../api/types'
import { toCard, type RowCard, previewIndexes } from '../lib/cards'
import { thousands } from '../lib/format'
import { useNav, type ScreenProps } from '../navigation'
import { browseKey, setOpenRow } from '../state/browse'
import { ago } from '../state/cache'
import { getHost } from '../state/hosts'
import { addHistory, getDraft, setDraft, useHistory, type HistoryEntry } from '../state/sql'
import { Banner, Button, useFieldTraits } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

const DRAFT_SAVE_MS = 400
const SQL_TRAITS = { secure: false, autocorrect: false, monospace: true } as const

type Result = { readonly columns: readonly string[]; readonly rows: readonly (readonly Cell[])[]; readonly ms: number; readonly capped: boolean; readonly rowCount: number }
type Rows = {
  summary: string
  banner: string
  row: RowCard
  title: string
  past: { readonly entry: HistoryEntry; readonly when: string }
  hint: string
}

const actions = { openRow: (_i: number) => {}, load: (_sql: string) => {} }

function ResultRow(props: RowCard) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 16, paddingTop: 8 }}>
      <Pressable
        onPress={() => actions.openRow(props.index)}
        pressKey={props.index}
        feedback="spring"
        layout={{ paddingHorizontal: rem(1), paddingVertical: rem(0.7), gap: 4 }}
        style={{ background: theme.groupedCard, cornerRadius: 18 }}
      >
        <Text fontSize={TEXT.body} fontWeight="semibold" color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
          {props.title}
        </Text>
        {props.lines.map((l) => (
          <View key={l.name} layout={{ flexDirection: 'row', gap: 10 }}>
            <Text fontSize={TEXT.label} color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ width: '34%' }}>
              {l.name}
            </Text>
            <Text fontSize={TEXT.label} color={l.kind === 'null' ? theme.null : theme.foreground} numberOfLines={1} iosRenderer="core-text" layout={{ flex: 1 }}>
              {l.value}
            </Text>
          </View>
        ))}
      </Pressable>
    </View>
  )
}

function PastQuery(props: Rows['past']) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 16, paddingTop: 8 }}>
      <Pressable
        onPress={() => actions.load(props.entry.sql)}
        pressKey={props.entry.at}
        layout={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: rem(1), paddingVertical: rem(0.6) }}
        style={{ background: theme.groupedCard, cornerRadius: 16 }}
      >
        <Icon name="history" size={16} color={theme.iconMuted} />
        <Text fontSize={TEXT.label} color={theme.foreground} numberOfLines={2} layout={{ flex: 1 }}>
          {props.entry.sql}
        </Text>
        <Text fontSize={TEXT.caption} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
          {props.when}
        </Text>
      </Pressable>
    </View>
  )
}

const renderers: ListRenderers<Rows> = {
  summary: ({ item }) => <Caption text={item.data} />,
  banner: ({ item }) => (
    <View layout={{ paddingHorizontal: 16, paddingTop: 10 }}>
      <Banner tone="danger" text={item.data} />
    </View>
  ),
  row: ({ item }) => <ResultRow {...item.data} />,
  title: ({ item }) => <Caption text={item.data} strong />,
  past: ({ item }) => <PastQuery {...item.data} />,
  hint: ({ item }) => <Caption text={item.data} />,
}

function Caption(props: { readonly text: string; readonly strong?: boolean }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 20, paddingTop: props.strong === true ? 18 : 10 }}>
      <Text fontSize={TEXT.footnote} fontWeight={props.strong === true ? 'medium' : 'regular'} color={theme.muted}>
        {props.text}
      </Text>
    </View>
  )
}

function createSource() {
  return new ListDataSource<Rows>({
    isContentEqualByType: {
      summary: (a, b) => a.data === b.data,
      banner: (a, b) => a.data === b.data,
      row: (a, b) => a.data === b.data,
      title: (a, b) => a.data === b.data,
      past: (a, b) => a.data.entry === b.data.entry && a.data.when === b.data.when,
      hint: (a, b) => a.data === b.data,
    },
  })
}

/**
 * Read-only SQL against one database. The editor keeps its draft per database
 * across launches; return types a newline, and Run sits above the keyboard.
 * The host refuses anything that writes and says why; past 500 rows the rest
 * stay on the host.
 */
export function QueryScreen({ route }: ScreenProps<'Query'>) {
  const { hostId, connectionId } = route.params
  const key = browseKey(hostId, connectionId)
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const nav = useNav()
  const history = useHistory()
  const [source] = useState(createSource)
  const sql = useRef(getDraft(key))
  const [hasSql, setHasSql] = useState(sql.current.trim() !== '')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [cards, setCards] = useState<RowCard[]>([])
  const [error, setError] = useState<string | null>(null)
  const inflight = useRef<AbortController | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const { setRef, apply, ref } = useFieldTraits(SQL_TRAITS)

  useEffect(
    () => () => {
      inflight.current?.abort()
      clearTimeout(saveTimer.current)
      setDraft(key, sql.current)
    },
    [key],
  )

  const run = useCallback(async () => {
    const text = sql.current.trim()
    if (text === '' || running) return
    const host = getHost(hostId)
    if (host === null) return
    inflight.current?.abort()
    const ctl = new AbortController()
    inflight.current = ctl
    setRunning(true)
    setError(null)
    void Keyboard.dismiss()
    const started = performance.now()
    try {
      const r = await hostApi(host).query(connectionId, text, ctl.signal)
      if (ctl.signal.aborted) return
      addHistory(key, text)
      setResult({ columns: r.columns, rows: r.rows, ms: r.durationMs > 0 ? r.durationMs : Math.round(performance.now() - started), capped: r.capped, rowCount: r.rowCount })
      const preview = previewIndexes(r.columns, 0, null)
      setCards(r.rows.map((row, i) => toCard(i, row, r.columns, 0, preview)))
    } catch (e) {
      if (ctl.signal.aborted) return
      // The host's own words: "read-only", a syntax error, a missing table.
      setError(asApiError(e).message)
    } finally {
      if (!ctl.signal.aborted) setRunning(false)
    }
  }, [hostId, connectionId, key, running])

  useEffect(() => {
    actions.openRow = (i) => {
      if (result === null || i >= result.rows.length) return
      const rowKey = `${key}#query#${i}`
      setOpenRow(rowKey, { columns: result.columns.map((name) => ({ name, type: '' })), values: result.rows[i], primaryKey: [] })
      nav.push('Row', { rowKey, title: cards[i]?.title ?? `Row ${i + 1}` })
    }
    actions.load = (text) => {
      ref.current?.setText(text)
      sql.current = text
      setHasSql(text.trim() !== '')
      setDraft(key, text)
      ref.current?.focus()
    }
  }, [result, cards, key, nav, ref])

  useEffect(() => {
    const items: Parameters<typeof source.replaceData>[0][number][] = []
    if (error !== null) items.push({ type: 'banner', key: 'error', data: error })
    if (result !== null) {
      const parts = [result.rows.length === 0 ? 'No rows' : `${thousands(result.rowCount)} ${result.rowCount === 1 ? 'row' : 'rows'}`, `${result.ms} ms`]
      if (result.capped) parts.push(`first ${QUERY_ROW_CAP} shown`)
      items.push({ type: 'summary', key: 'summary', data: parts.join(' · ') })
      for (const c of cards) items.push({ type: 'row', key: `r${c.index}`, data: c })
    }
    if (result === null || result.rows.length === 0) {
      const mine = history.filter((h) => h.browseKey === key)
      if (mine.length > 0) {
        items.push({ type: 'title', key: 'recent', data: 'Recent' })
        const now = Date.now()
        for (const entry of mine) items.push({ type: 'past', key: `h${entry.at}`, data: { entry, when: ago(entry.at, now) } })
      } else if (result === null && error === null) {
        items.push({ type: 'hint', key: 'hint', data: 'SELECT, WITH, SHOW and EXPLAIN run here. Writes are refused by the host.' })
      }
    }
    source.replaceData(items)
  }, [source, result, cards, error, history, key])

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <View layout={{ paddingHorizontal: 16, paddingTop: insets.top + 8 }}>
        <View layout={{ borderWidth: 1 }} style={{ background: theme.input, borderColor: theme.inputBorder, cornerRadius: 16 }}>
          <TextInput
            ref={setRef}
            multiline
            placeholder="SELECT * FROM orders LIMIT 50"
            defaultValue={sql.current}
            onSelectionChanged={apply}
            onTextChanged={(c) => {
              sql.current = c.text
              setHasSql(c.text.trim() !== '')
              clearTimeout(saveTimer.current)
              saveTimer.current = setTimeout(() => setDraft(key, sql.current), DRAFT_SAVE_MS)
            }}
            layout={{ height: 150, paddingHorizontal: 12, paddingVertical: 10 }}
          />
        </View>
      </View>
      <List dataSource={source} renderers={renderers} layout={{ flex: 1 }} estimatedItemSize={90} contentPadding={{ bottom: 16 }} />
      <View
        layout={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + (keyboard > 0 ? keyboard + 8 : 12) }}
        style={{ background: theme.screen }}
      >
        <Button title={running ? 'Running' : 'Run'} icon="play" busy={running} disabled={!hasSql} onPress={() => void run()} />
      </View>
    </View>
  )
}
