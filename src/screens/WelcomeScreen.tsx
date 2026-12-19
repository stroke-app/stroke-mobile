import { ScrollView, ScrollViewContent, Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'

import { useScan } from '../lib/useScan'
import { useNav } from '../navigation'
import { Banner, Button } from '../ui/Controls'
import { GroupedRow, GroupedSection } from '../ui/Grouped'
import { Icon } from '../ui/Icon'
import { ScanFlash } from '../ui/ScanFlash'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/** First launch: sign in to the Stroke account, or scan a computer's or server's code. */
export function WelcomeScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  // A scanned code adds a host or signs in; either way the app moves on to the host list.
  const { scan, paste, busy, flash, error } = useScan()
  return (
    <View layout={{ flex: 1 }}>
      <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }} contentInsetAdjustmentBehavior="never">
        <ScrollViewContent
          layout={{ paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32, paddingLeft: insets.left + 20, paddingRight: insets.right + 20, gap: rem(1.75) }}
        >
          <View layout={{ gap: 10 }}>
            <View layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} style={{ background: theme.prominent, cornerRadius: 12, cornerCurve: 'continuous' }}>
              <Icon name="database" size={24} color={theme.prominentForeground} />
            </View>
            <Text fontSize={TEXT.largeTitle} fontWeight="bold" color={theme.foreground}>
              Stroke on your phone
            </Text>
            <Text fontSize={TEXT.body} color={theme.muted}>
              Browse your databases from anywhere: on a server, or on your computer while Stroke is open. Read-only, end-to-end encrypted.
            </Text>
          </View>

          <View layout={{ gap: 10 }}>
            <Button title="Sign in with Stroke" icon="log-in" onPress={() => nav.push('SignIn')} />
            <Button title={busy ? 'Connecting' : 'Scan a code'} busy={busy} variant="plain" icon="scan-line" onPress={() => void scan()} />
            <Button title="Paste a link" variant="plain" icon="clipboard-paste" disabled={busy} onPress={() => void paste()} />
          </View>

          {error === null ? null : <Banner tone="danger" text={error} />}

          <GroupedSection title="Where the codes are" footer="Signed in, every computer and server on your account shows up here without scanning.">
            <GroupedRow icon="server" title="On a server" subtitle="Run npx strokedb pair" />
            <GroupedRow icon="laptop" title="On your computer" subtitle="Stroke, Settings, Phone access" />
            <GroupedRow icon="smartphone" title="To sign this phone in" subtitle="Show code in Phone access, or stroke.click/app" />
          </GroupedSection>
        </ScrollViewContent>
      </ScrollView>
      <ScanFlash visible={flash} />
    </View>
  )
}
