/**
 * One AbortSignal for "the app is in the foreground". Going to the background
 * aborts it, so every relay and account call in flight stops at once; coming
 * back starts a fresh one. lib/lifecycle.ts wires it to the platform.
 */
let controller = new AbortController()
const listeners = new Set<(active: boolean) => void>()
let active = true

export const appSignal = (): AbortSignal => controller.signal
export const isAppActive = () => active

export function setAppActive(next: boolean): void {
  if (next === active) return
  active = next
  if (!next) controller.abort()
  else controller = new AbortController()
  for (const l of [...listeners]) l(next)
}

export function onAppActiveChange(l: (active: boolean) => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** A signal that aborts when any of these does. */
export function anySignal(signals: readonly (AbortSignal | undefined)[]): AbortSignal {
  const ctl = new AbortController()
  for (const s of signals) {
    if (s === undefined) continue
    if (s.aborted) {
      ctl.abort()
      break
    }
    s.addEventListener('abort', () => ctl.abort(), { once: true })
  }
  return ctl.signal
}

/** Sleep that an abort cuts short (it then rejects). */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(new Error('aborted'))
      return
    }
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new Error('aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Exponential backoff with full jitter: anywhere from 0 to base * 2^attempt, capped. */
export const backoff = (attempt: number, baseMs: number, capMs: number, random = Math.random) => Math.floor(random() * Math.min(capMs, baseMs * 2 ** attempt))
