import { useCallback, useRef, useState } from 'react'
import { Haptics, QrScanner } from 'app-strokekit'

import { handleScanned, type ScanOutcome } from './flows'
import { parseLink } from './links'

/** The beat between a good scan and moving on: a check mark and a buzz, so the hit lands. */
export const HITSTOP_MS = 240

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Open the scanner and act on the code. A Stroke code freezes on a check mark
 * for a beat (with a success buzz) while the work starts, then `onDone` gets
 * what it did. Closing the scanner does nothing; a second call while one runs
 * is ignored.
 */
export function useScan(onDone?: (outcome: ScanOutcome) => void) {
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)
  const latest = useRef(onDone)
  latest.current = onDone
  const scan = useCallback(async () => {
    if (running.current) return
    running.current = true
    setError(null)
    try {
      const text = await QrScanner.scan()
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
  return { scan, busy, flash, error, clearError: useCallback(() => setError(null), []) }
}
