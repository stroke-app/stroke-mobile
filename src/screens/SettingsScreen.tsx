import { useEffect, useState } from 'react'
import { ScrollView, ScrollViewContent, View, useSafeAreaInsets } from 'nitro-ui-renderer'

import { api, ApiError } from '../api/client'
import type { Session } from '../api/types'
import { setPairing, usePairing } from '../state/pairing'
import { Button } from '../ui/Controls'
import { GroupedRow, GroupedSection } from '../ui/Grouped'
import { useTheme } from '../ui/theme'
import { rem } from '../ui/typography'

export function SettingsScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const pairing = usePairing()
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState('Checking…')

  useEffect(() => {
    const ctl = new AbortController()
    api.session(ctl.signal).then(
      (s) => {
        setSession(s)
        setStatus('Connected')
      },
      (e) => {
        if (!ctl.signal.aborted) setStatus(e instanceof ApiError && e.status === 0 ? 'Not reachable' : e instanceof ApiError && e.unpaired ? 'Not paired' : 'Error')
      },
    )
    return () => ctl.abort()
  }, [])

  const address = pairing?.baseUrl.replace(/^https?:\/\//, '') ?? ''
  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <ScrollViewContent layout={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 32, gap: rem(1.5) }}>
        <GroupedSection title="Computer">
          <GroupedRow icon="laptop" title={session?.hostName ?? pairing?.hostName ?? 'Computer'} detail={status} />
          <GroupedRow icon="server" title="Address" detail={address} />
          {session === null ? null : <GroupedRow icon="hash" title="Stroke version" detail={session.version} />}
        </GroupedSection>
        <GroupedSection title="This phone" footer="Remove this phone in Stroke on your computer (Settings → Mobile app) to cut it off from there too.">
          <GroupedRow icon="smartphone" title={session?.deviceName ?? 'This phone'} detail="Read-only" />
        </GroupedSection>
        <View>
          <Button title="Unpair" variant="danger" icon="log-out" onPress={() => setPairing(null)} />
        </View>
      </ScrollViewContent>
    </ScrollView>
  )
}
