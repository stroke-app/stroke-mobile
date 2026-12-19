import { fromB64u } from '../crypto/bytes'
import { relayOpen, relaySeal, type Sealed } from '../crypto/seal'
import { ApiError } from './errors'
import { httpError, requestJson } from './http'
import { anySignal, appSignal, backoff, sleep } from './lifecycle'

/** A host as the phone knows it: where its relay room is and the room's key. */
export interface RelayTarget {
  readonly origin: string
  readonly room: string
  readonly key: string
  readonly name: string
  readonly kind?: 'server' | 'desktop'
}

/**
 * The relay waits up to 60 s for the host; opening a database on the desktop
 * can take ~30 s when the server is unreachable. A bit more than both.
 */
const CALL_TIMEOUT_MS = 70_000
/** Calls in flight per host; more wait their turn. */
export const MAX_IN_FLIGHT = 4
/** Straight failures that mark a host asleep and stop calls to it. */
export const BREAKER_THRESHOLD = 3
const PROBE_BASE_MS = 2_000
const PROBE_CAP_MS = 60_000
const RETRIES = 2
const RETRY_BASE_MS = 400
const RETRY_CAP_MS = 4_000
/** Reads that give the same answer when repeated: safe to retry. /query isn't retried. */
const IDEMPOTENT = new Set(['/info', '/connections', '/tables', '/columns', '/structure', '/rows'])

const keys = new Map<string, Uint8Array>()

function keyOf(t: RelayTarget): Uint8Array {
  let k = keys.get(t.key)
  if (k === undefined) {
    k = fromB64u(t.key)
    if (k.length !== 32) throw new ApiError('This pairing has a broken key. Scan the code again.', 400)
    keys.set(t.key, k)
  }
  return k
}

const asleepMessage = (t: RelayTarget) =>
  t.kind === 'desktop' ? `${t.name} is asleep. Open Stroke on ${t.name}.` : t.kind === 'server' ? `${t.name} is asleep. Start strokedb pair on it.` : `${t.name} is asleep. Open Stroke on that computer, or start strokedb pair on that server.`

// ── Per-host state: a gate for backpressure, a breaker for dead hosts ────────

interface HostState {
  inFlight: number
  readonly waiting: (() => void)[]
  failures: number
  /** Set while the breaker is open: when to check /status next, and how many checks failed. */
  open: { nextProbeAt: number; probes: number } | null
}

const states = new Map<string, HostState>()
const stateOf = (room: string): HostState => {
  let s = states.get(room)
  if (s === undefined) states.set(room, (s = { inFlight: 0, waiting: [], failures: 0, open: null }))
  return s
}

async function acquire(s: HostState, signal: AbortSignal): Promise<void> {
  if (s.inFlight < MAX_IN_FLIGHT) {
    s.inFlight++
    return
  }
  await new Promise<void>((resolve, reject) => {
    const go = () => {
      signal.removeEventListener('abort', onAbort)
      s.inFlight++
      resolve()
    }
    const onAbort = () => {
      const i = s.waiting.indexOf(go)
      if (i >= 0) s.waiting.splice(i, 1)
      reject(new ApiError('Cancelled.', -1))
    }
    s.waiting.push(go)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function release(s: HostState): void {
  s.inFlight--
  s.waiting.shift()?.()
}

/** The host's health as the phone sees it: 'asleep' while the breaker is open. */
export function hostHealth(room: string): 'ok' | 'asleep' {
  return states.get(room)?.open == null ? 'ok' : 'asleep'
}

/** Failures that say the host or the way to it is down, not that the request was bad. */
const countsAsDown = (e: ApiError) => e.asleep || e.unreachable || e.code === 'timeout' || (e.status >= 500 && e.code !== 'host')

function noteResult(s: HostState, e: ApiError | null): void {
  if (e === null) {
    s.failures = 0
    s.open = null
    return
  }
  if (!countsAsDown(e)) return
  s.failures++
  if (s.failures >= BREAKER_THRESHOLD && s.open === null) s.open = { nextProbeAt: Date.now() + backoff(0, PROBE_BASE_MS, PROBE_CAP_MS) + PROBE_BASE_MS / 2, probes: 0 }
}

/**
 * With the breaker open, calls fail at once instead of hammering a host
 * that's off. When the next probe is due, one /status check decides: online
 * closes the breaker, offline pushes the next check out (backoff with jitter,
 * so many phones don't all retry together).
 */
async function throughBreaker(t: RelayTarget, s: HostState, signal: AbortSignal): Promise<void> {
  const open = s.open
  if (open === null) return
  if (Date.now() < open.nextProbeAt) throw new ApiError(asleepMessage(t), 503, 'asleep')
  open.nextProbeAt = Number.POSITIVE_INFINITY // one probe at a time
  let up = false
  try {
    up = await relayOnline(t, signal)
  } catch {
    up = false
  }
  if (up) {
    s.failures = 0
    s.open = null
    return
  }
  open.probes++
  open.nextProbeAt = Date.now() + PROBE_BASE_MS + backoff(open.probes, PROBE_BASE_MS, PROBE_CAP_MS)
  throw new ApiError(asleepMessage(t), 503, 'asleep')
}

async function callOnce<T>(t: RelayTarget, key: Uint8Array, path: string, body: unknown, signal: AbortSignal, timeoutMs: number): Promise<T> {
  const { status, payload } = await requestJson<Sealed & { offline?: boolean }>(`${t.origin}/api/relay/${t.room}/call`, {
    method: 'POST',
    body: relaySeal(key, { path, body }),
    timeoutMs,
    signal,
  })
  if (status === 503 && payload?.offline === true) throw new ApiError(asleepMessage(t), 503, 'asleep')
  if (status !== 200) {
    if (status === 504) throw new ApiError(`${t.name} didn't answer in time. Try again.`, 504, 'timeout')
    throw httpError(status, payload)
  }
  let reply: { status: number; data?: T; error?: string }
  try {
    reply = relayOpen(key, payload)
  } catch {
    throw new ApiError(`The answer from ${t.name} didn't decrypt. Its pairing was reset: scan its new code.`, 400, 'bad_key')
  }
  if (reply.status !== 200) throw new ApiError(reply.error ?? `${t.name} answered ${reply.status}.`, reply.status, 'host')
  return reply.data as T
}

/**
 * One call to the host, end-to-end encrypted: stroke.click passes the sealed
 * request to whoever holds the room and the sealed answer back, and can read
 * neither. At most MAX_IN_FLIGHT per host; reads retry twice on a network
 * blip; a host that keeps failing is marked asleep. Going to the background
 * aborts it.
 */
export async function relayCall<T>(t: RelayTarget, path: string, body: unknown = {}, opts: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const key = keyOf(t)
  const signal = anySignal([opts.signal, appSignal()])
  const s = stateOf(t.room)
  await throughBreaker(t, s, signal)
  await acquire(s, signal)
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await callOnce<T>(t, key, path, body, signal, opts.timeoutMs ?? CALL_TIMEOUT_MS)
        noteResult(s, null)
        return data
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError(String(e), 0)
        if (err.status === -1 || signal.aborted) throw new ApiError('Cancelled.', -1)
        const retry = IDEMPOTENT.has(path) && attempt < RETRIES && !err.asleep && (err.unreachable || err.code === 'timeout' || (err.status >= 500 && err.code !== 'host'))
        if (!retry) {
          noteResult(s, err)
          throw err
        }
        try {
          await sleep(backoff(attempt + 1, RETRY_BASE_MS, RETRY_CAP_MS), signal)
        } catch {
          throw new ApiError('Cancelled.', -1)
        }
      }
    }
  } finally {
    release(s)
  }
}

/** Whether a host holds its room right now. Cheap: no call reaches the host. Online closes its breaker. */
export async function relayOnline(t: Pick<RelayTarget, 'origin' | 'room'>, signal?: AbortSignal): Promise<boolean> {
  const { status, payload } = await requestJson<{ online?: boolean }>(`${t.origin}/api/relay/${t.room}/status`, {
    timeoutMs: 10_000,
    signal: anySignal([signal, appSignal()]),
  })
  const up = status === 200 && payload?.online === true
  if (up) {
    const s = states.get(t.room)
    if (s !== undefined) {
      s.failures = 0
      s.open = null
    }
  }
  return up
}

/** For tests: forget every host's gate and breaker. */
export function resetRelayState(): void {
  states.clear()
}
