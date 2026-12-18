import { useRef, useState } from 'react'
import { Platform } from 'nitro-ui-core'
import { Keyboard, ScrollView, ScrollViewContent, Text, View, useKeyboardInset, useSafeAreaInsets } from 'nitro-ui-renderer'

import { ApiError, api, normalizeAddress } from '../api/client'
import { setPairing } from '../state/pairing'
import { Banner, Button, Field } from '../ui/Controls'
import { GroupedRow, GroupedSection } from '../ui/Grouped'
import { Icon } from '../ui/Icon'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

const CODE_CHARS = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g

/** "abcd efgh" or "ABCD-EFGH" as typed, shown as ABCD-EFGH. */
function formatCode(raw: string): string {
  const chars = raw.toUpperCase().replace(CODE_CHARS, '').slice(0, 8)
  return chars.length > 4 ? `${chars.slice(0, 4)}-${chars.slice(4)}` : chars
}

const DEFAULT_NAME = Platform.OS === 'ios' ? 'iPhone' : 'Android phone'

export function PairScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const form = useRef({ address: '', code: '', name: DEFAULT_NAME })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const update = (patch: Partial<typeof form.current>) => {
    form.current = { ...form.current, ...patch }
    const ok = normalizeAddress(form.current.address) !== null && form.current.code.replace(/-/g, '').length === 8
    if (ok !== ready) setReady(ok)
  }

  const pair = async () => {
    const baseUrl = normalizeAddress(form.current.address)
    if (baseUrl === null) {
      setError('Enter the address Stroke shows on your computer, like 192.168.1.20:39850.')
      return
    }
    setBusy(true)
    setError(null)
    void Keyboard.dismiss()
    try {
      const reply = await api.pair(baseUrl, form.current.code, form.current.name.trim() || DEFAULT_NAME)
      setPairing({ baseUrl, token: reply.token, hostName: reply.hostName, deviceId: reply.deviceId })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Pairing failed. Try again.')
      setBusy(false)
    }
  }

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }} contentInsetAdjustmentBehavior="never">
      <ScrollViewContent
        layout={{
          paddingTop: insets.top + 32,
          paddingBottom: insets.bottom + keyboard + 32,
          paddingLeft: insets.left + 20,
          paddingRight: insets.right + 20,
          gap: rem(1.75),
        }}
      >
        <View layout={{ gap: 10 }}>
          <View layout={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <View layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} style={{ background: theme.prominent, cornerRadius: 12, cornerCurve: 'continuous' }}>
              <Icon name="database" size={24} color={theme.prominentForeground} />
            </View>
          </View>
          <Text fontSize={TEXT.largeTitle} fontWeight="bold" color={theme.foreground}>
            Stroke on your phone
          </Text>
          <Text fontSize={TEXT.body} color={theme.muted}>
            Browse the databases on your computer: open a connection, look through its tables, read rows.
          </Text>
        </View>

        <GroupedSection title="On your computer">
          <GroupedRow icon="laptop" title="Open Stroke" subtitle="Settings → Mobile app" />
          <GroupedRow icon="server" title="Start the mobile server" subtitle="Your phone must be on the same network" />
          <GroupedRow icon="key-round" title="Press Show code" subtitle="A one-time code, valid for 10 minutes" />
        </GroupedSection>

        <View layout={{ gap: rem(1) }}>
          <Field label="Computer address" placeholder="192.168.1.20:39850" onChange={(address) => update({ address })} />
          <Field
            label="Pairing code"
            placeholder="ABCD-EFGH"
            onChange={(code) => update({ code })}
            transform={(edit) => formatCode(edit.proposedText)}
          />
          <Field label="Name this phone" defaultValue={DEFAULT_NAME} onChange={(name) => update({ name })} />
        </View>

        {error === null ? null : <Banner tone="danger" text={error} />}

        <Button title={busy ? 'Pairing' : 'Pair'} busy={busy} disabled={!ready} icon="smartphone" onPress={() => void pair()} />

        <Text fontSize={TEXT.caption} color={theme.muted} textAlign="center">
          Read-only. Passwords never leave your computer, and you can remove this phone there at any time.
        </Text>
      </ScrollViewContent>
    </ScrollView>
  )
}
