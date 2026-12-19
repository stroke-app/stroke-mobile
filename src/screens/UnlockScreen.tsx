import { useRef, useState } from 'react'
import { Keyboard, ScrollView, ScrollViewContent, Text, useKeyboardInset, useSafeAreaInsets } from 'nitro-ui-renderer'

import { unlockWithPassphrase } from '../lib/flows'
import { useNav } from '../navigation'
import { useAccount } from '../state/account'
import { Banner, Button, Field } from '../ui/Controls'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'

/**
 * The account's hosts are sealed with the sync key, which only my passphrase
 * opens. Signing in with a desktop's QR skips this: the key comes with it.
 */
export function UnlockScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const nav = useNav()
  const acct = useAccount()
  const passphrase = useRef('')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notSetUp, setNotSetUp] = useState(false)

  const unlock = async () => {
    if (progress !== null) return
    if (passphrase.current.length === 0) {
      setError('Type the passphrase first.')
      return
    }
    void Keyboard.dismiss()
    setError(null)
    setProgress(0)
    try {
      const ok = await unlockWithPassphrase(passphrase.current, (p) => setProgress(p))
      if (!ok) setNotSetUp(true)
      else if (nav.canGoBack()) nav.goBack()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProgress(null)
    }
  }

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <ScrollViewContent layout={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + keyboard + 32, paddingHorizontal: 20, gap: rem(1.5) }}>
        <Text fontSize={TEXT.body} color={theme.muted}>
          {`The computers and servers on ${acct?.user.email ?? 'your account'} are encrypted with your sync passphrase. It stays on this phone.`}
        </Text>
        <Field
          label="Sync passphrase"
          placeholder="The passphrase you set in Stroke"
          secure
          onChange={(t) => {
            passphrase.current = t
            if (error !== null) setError(null)
          }}
          onSubmit={() => void unlock()}
          error={error}
        />
        {notSetUp ? (
          <Banner tone="warning" text="Sync isn't set up on this account yet. Turn it on in Stroke on your computer, or scan a computer's or server's code instead." />
        ) : null}
        <Button
          title={progress === null ? 'Unlock' : `Unlocking ${Math.round(progress * 100)}%`}
          busy={progress !== null}
          icon="lock-keyhole"
          onPress={() => void unlock()}
        />
        <Text fontSize={TEXT.caption} color={theme.muted} textAlign="center">
          Unlocking takes a few seconds: the key is derived slowly on purpose.
        </Text>
      </ScrollViewContent>
    </ScrollView>
  )
}
