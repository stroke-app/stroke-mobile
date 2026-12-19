import { fromB64u } from '../crypto/bytes'
import { relayOpen, relaySeal, type Sealed } from '../crypto/seal'
import { ApiError } from './errors'
import { httpError, requestJson } from './http'

/** A host as the phone knows it: where its relay room is and the room's key. */
export interface RelayTarget {
  readonly origin: string
  readonly room: string
  readonly key: string
  readonly name: string
}

/**
 * The relay waits up to 60 s for the host; opening a database on the desktop
 * can take ~30 s when the server is unreachable. A bit more than both.
 */
const CALL_TIMEOUT_MS = 70_000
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

/**
 * One call to the host, end-to-end encrypted: stroke.click passes the sealed
 * request to whoever holds the room and the sealed answer back, and can read
 * neither.
 */
export async function relayCall<T>(t: RelayTarget, path: string, body: unknown = {}, opts: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const key = keyOf(t)
  const { status, payload } = await requestJson<Sealed & { offline?: boolean }>(`${t.origin}/api/relay/${t.room}/call`, {
    method: 'POST',
    body: relaySeal(key, { path, body }),
    timeoutMs: opts.timeoutMs ?? CALL_TIMEOUT_MS,
    signal: opts.signal,
  })
  if (status === 503 && payload?.offline === true) {
    throw new ApiError(`${t.name} is asleep. Open Stroke on that computer, or start strokedb pair on that server.`, 503, 'asleep')
  }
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

/** Whether a host holds its room right now. Cheap: no call reaches the host. */
export async function relayOnline(t: Pick<RelayTarget, 'origin' | 'room'>, signal?: AbortSignal): Promise<boolean> {
  const { status, payload } = await requestJson<{ online?: boolean }>(`${t.origin}/api/relay/${t.room}/status`, { timeoutMs: 10_000, signal })
  return status === 200 && payload?.online === true
}
