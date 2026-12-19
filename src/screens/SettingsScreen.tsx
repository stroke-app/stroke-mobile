import { useState } from 'react'
import { ScrollView, ScrollViewContent, View, useSafeAreaInsets } from 'nitro-ui-renderer'

import { APP_VERSION } from '../api/account'
import { signOut } from '../lib/flows'
import { useScan } from '../lib/useScan'
import { useNav } from '../navigation'
import { useAccount } from '../state/account'
import { forgetLastRoutes } from '../state/last'
import { forgetHost, useHosts, type Host } from '../state/hosts'
import { Banner, Button } from '../ui/Controls'
import { GroupedRow, GroupedSection } from '../ui/Grouped'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { ScanFlash } from '../ui/ScanFlash'
import { useTheme } from '../ui/theme'
import { rem } from '../ui/typography'

/** A trash button at the end of a host row: 44 pt, red only on the icon. */
function ForgetButton(props: { readonly onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable onPress={props.onPress} feedback="spring" layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}>
      <Icon name="trash-2" size={18} color={theme.dangerForeground} />
    </Pressable>
  )
}

/** The account, the hosts on this phone (forget one with the trash button), and the app version. */
export function SettingsScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const acct = useAccount()
  const hosts = useHosts()
  const [error, setError] = useState<string | null>(null)
  const { scan, busy, flash, error: scanError } = useScan((o) => {
    if (o.type === 'host') nav.push('Connections', { hostId: o.host.id, name: o.host.name })
    else if (o.needsPassphrase) nav.push('Unlock')
  })

  // Gone from the list at once; back with the error if the account says no.
  const forget = (h: Host) => {
    setError(null)
    forgetHost(h.id).catch((e: unknown) => setError(`Couldn't forget ${h.name}: ${e instanceof Error ? e.message : String(e)}`))
  }

  return (
    <View layout={{ flex: 1 }}>
      <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }}>
        <ScrollViewContent layout={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 32, gap: rem(1.5) }}>
          {error === null ? null : <Banner tone="danger" text={error} onPress={() => setError(null)} actionTitle="OK" />}
          {scanError === null ? null : <Banner tone="danger" text={scanError} />}

          {acct === null ? (
            <GroupedSection title="Account" footer="Signed in, the computers and servers on your Stroke account show up here without scanning.">
              <GroupedRow icon="log-in" title="Sign in with Stroke" chevron onPress={() => nav.push('SignIn')} />
            </GroupedSection>
          ) : (
            <GroupedSection
              title="Account"
              footer={acct.syncKey === null ? 'Unlock with your sync passphrase to see the hosts saved on your account.' : 'Hosts scanned here are saved to your account, encrypted with your sync key.'}
            >
              <GroupedRow icon="user-round" title={acct.user.name ?? acct.user.email} subtitle={acct.user.name === null ? undefined : acct.user.email} />
              {acct.syncKey === null ? (
                <GroupedRow icon="lock-keyhole" title="Unlock account hosts" chevron onPress={() => nav.push('Unlock')} />
              ) : (
                <GroupedRow icon="lock-keyhole" title="Sync" detail="Unlocked" />
              )}
            </GroupedSection>
          )}

          <GroupedSection title={`Hosts on this phone · ${hosts.length}`}>
            {hosts.map((h) => (
              <GroupedRow
                key={h.id}
                icon={h.kind === 'desktop' ? 'laptop' : 'server'}
                title={h.name}
                subtitle={h.onAccount ? 'On your account' : 'This phone only'}
                accessory={<ForgetButton onPress={() => forget(h)} />}
              />
            ))}
            <GroupedRow icon="scan-line" title={busy ? 'Connecting' : 'Scan a code'} chevron onPress={() => void scan()} disabled={busy} />
          </GroupedSection>

          <GroupedSection title="About" footer="Read-only: the host refuses anything that writes. Every request is end-to-end encrypted; the relay at stroke.click sees only sealed bytes.">
            <GroupedRow icon="smartphone" title="Stroke for phones" detail={APP_VERSION} />
          </GroupedSection>

          {acct === null ? null : (
            <Button
              title="Sign out"
              variant="danger"
              icon="log-out"
              onPress={() => {
                forgetLastRoutes()
                signOut()
              }}
            />
          )}
        </ScrollViewContent>
      </ScrollView>
      <ScanFlash visible={flash} />
    </View>
  )
}
