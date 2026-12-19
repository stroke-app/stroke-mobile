import { useCallback, useRef, useState } from 'react'
import { Clipboard, Haptics, QrScanner } from 'app-strokekit'

import { handleScanned, type ScanOutcome } from './flows'
import { parseLink } from './links'

/** The beat between a good scan and moving on: a check mark and a buzz, so the hit lands. */
export const HITSTOP_MS = 240

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Open the scanner and act on the code. A Stroke code freezes on a check mark
 * for a beat (with a success buzz) while the work starts, then `onDone` gets
 * what it did. Closing the scanner does nothing; a second call while one runs
 * is ignored. `paste` does the same with a copied link.
 */
export function useScan(onDone?: (outcome: ScanOutcome) => void) {
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)
  const latest = useRef(onDone)
  latest.current = onDone
  // One path for a scanned and a pasted code: same hitstop, same outcome.
  const run = useCallback(async (read: () => Promise<string> | string) => {
    if (running.current) return
    running.current = true
    setError(null)
    try {
      const text = (await read()).trim()
      if (text === '') return
      setBusy(true)
      const work = handleScanned(text)
      if (parseLink(text) !== null) {
        Haptics.success()
        setFlash(true)
        await pause(HITSTOP_MS)
        setFlash(false)
      }
      latest.current?.(await work)
    } catch (e) {
      setFlash(false)
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      running.current = false
    }
  }, [])
  const scan = useCallback(() => run(() => QrScanner.scan()), [run])
  // For a phone with no camera (or a simulator): the link from strokedb pair or
  // Phone access, copied and pasted. Nothing copied is an error, not a silent no-op.
  const paste = useCallback(
    () =>
      run(async () => {
        const text = await Clipboard.getString()
        if (text.trim() === '') throw new Error('Nothing is copied. Copy the link from strokedb pair or Phone access, then paste it here.')
        return text
      }),
    [run],
  )
  return { scan, paste, busy, flash, error, clearError: useCallback(() => setError(null), []) }
}
