import { useEffect, useState } from 'react'
import { Clipboard, Haptics } from 'app-strokekit'
import { Linking } from 'nitro-links'
import { ScrollView, ScrollViewContent, Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'

import { account, type DeviceFlow } from '../api/account'
import { ApiError, asApiError } from '../api/errors'
import { anySignal, appSignal, isAppActive, onAppActiveChange, sleep } from '../api/lifecycle'
import { signedIn } from '../lib/flows'
import { useNav } from '../navigation'
import { phoneDevice } from '../state/account'
import { Banner, Button, Notice } from '../ui/Controls'
import { Icon } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { useTheme } from '../ui/theme'
import { rem, TEXT } from '../ui/typography'
import monoBold from '../assets/fonts/DejaVuSansMono-Bold.ttf'

/** Waits until the app is in the foreground again, or `signal` aborts. */
function foreground(signal: AbortSignal): Promise<void> {
  if (isAppActive()) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const off = onAppActiveChange((active) => {
      if (!active) return
      off()
      resolve()
    })
    signal.addEventListener('abort', () => (off(), reject(new Error('aborted'))), { once: true })
  })
}

/**
 * Polls until the code is approved, turned down or expired. Waits the
 * server's `interval` between polls and 5 s more each time it says slow_down;
 * a dropped network waits with backoff instead of giving up. Pauses while the
 * app is in the background.
 */
async function waitForApproval(f: DeviceFlow, signal: AbortSignal) {
  const until = Date.now() + f.expires_in * 1000
  let interval = Math.max(f.interval, 2) * 1000
  let misses = 0
  for (;;) {
    await sleep(interval + Math.min(misses, 4) * 2000, signal)
    await foreground(signal)
    if (Date.now() > until) throw new ApiError('This code expired. Get a new one.', 400, 'expired_code')
    try {
      const session = await account.pollSignIn(f.device_code, anySignal([signal, appSignal()]))
      misses = 0
      if (session !== null) return session
    } catch (e) {
      const err = asApiError(e)
      if (signal.aborted) throw err
      if (err.code === 'slow_down') interval += 5000
      else if (err.unreachable || err.status === -1) misses++
      else throw err
    }
  }
}

/**
 * Sign in without typing a password on the phone: it shows a code, I approve
 * it at stroke.click/link (here or on any signed-in browser), and the phone,
 * polling every few seconds, gets its own token.
 */
export function SignInScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const [flow, setFlow] = useState<DeviceFlow | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [copied, setCopied] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const ctl = new AbortController()
    void (async () => {
      try {
        const f = await account.startSignIn(phoneDevice())
        if (ctl.signal.aborted) return
        setFlow(f)
        const session = await waitForApproval(f, ctl.signal)
        if (ctl.signal.aborted) return
        Haptics.success()
        signedIn(session)
        if (nav.canGoBack()) nav.goBack()
      } catch (e) {
        if (!ctl.signal.aborted) setError(asApiError(e))
      }
    })()
    return () => ctl.abort()
  }, [attempt, nav])

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  const restart = () => {
    setFlow(null)
    setError(null)
    setAttempt((n) => n + 1)
  }
  const ended = error !== null && error.code !== null && ['expired_code', 'access_denied', 'invalid_code'].includes(error.code)
  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <ScrollViewContent layout={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32, paddingHorizontal: 20, gap: rem(1.5) }}>
        <Text fontSize={TEXT.body} color={theme.muted}>
          Open stroke.click/link, sign in, and check that it shows this code. Any browser works, on this phone or your computer.
        </Text>
        {flow === null ? (
          error === null ? <Notice title="Getting a code" /> : null
        ) : (
          <Pressable
            onPress={() => {
              Clipboard.setString(flow.user_code)
              Haptics.impact()
              setCopied(true)
            }}
            disabled={ended}
            feedback="spring"
            layout={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}
            style={{ background: theme.groupedCard, cornerRadius: 24 }}
          >
            <Text font={monoBold} fontSize={36} color={ended ? theme.tertiary : theme.foreground} numberOfLines={1} iosRenderer="core-text">
              {flow.user_code}
            </Text>
            <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {ended ? null : <Icon name={copied ? 'check' : 'copy'} size={14} color={theme.muted} />}
              <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
                {ended ? 'No longer valid' : copied ? 'Copied' : 'Waiting for approval · tap to copy'}
              </Text>
            </View>
          </Pressable>
        )}
        {error === null ? null : <Banner tone="danger" text={error.message} />}
        {flow !== null && !ended ? (
          <Button title="Open stroke.click" icon="log-in" onPress={() => void Linking.openURL(flow.verify_url).catch(() => {})} />
        ) : null}
        {error !== null ? <Button title="Get a new code" variant={flow === null ? 'prominent' : 'plain'} icon="refresh-cw" onPress={restart} /> : null}
      </ScrollViewContent>
    </ScrollView>
  )
}
