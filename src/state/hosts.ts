import { account } from '../api/account'
import type { RelayTarget } from '../api/relay'
import { fromB64u } from '../crypto/bytes'
import { openRecord, sealRecord } from '../crypto/seal'
import type { PairLink } from '../lib/links'
import { getAccount } from './account'
import { dropCache } from './cache'
import { isObject, persisted, str } from './storage'

/**
 * The hosts this phone can open: scanned here, or saved on the account by a
 * desktop or another phone. One entry per host id; the newest pairing wins,
 * so a host that reset its pairing works again after one scan.
 */
export interface Host extends RelayTarget {
  readonly id: string
  readonly kind: 'server' | 'desktop'
  /** Also on the account (sealed with the sync key). */
  readonly onAccount: boolean
  /** When this pairing was made or last saved (ms). The newer copy wins a merge. */
  readonly updatedAt: number
}

interface HostRecord {
  readonly v: number
  readonly kind: 'server' | 'desktop'
  readonly name: string
  readonly room: string
  readonly key: string
  readonly origin?: string
}

const ORIGIN = 'https://stroke.click'

function validHost(v: unknown): Host | null {
  if (!isObject(v)) return null
  const id = str(v.id)
  const room = str(v.room)
  const key = str(v.key)
  const origin = str(v.origin) ?? ORIGIN
  if (id === null || room === null || key === null) return null
  return { id, room, key, origin, name: str(v.name) ?? 'Stroke host', kind: v.kind === 'desktop' ? 'desktop' : 'server', onAccount: v.onAccount === true, updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : 0 }
}

const store = persisted<readonly Host[]>('hosts.v1', [], (raw) => (Array.isArray(raw) ? raw.map(validHost).filter((h): h is Host => h !== null) : null))

export const getHosts = store.get
export const useHosts = store.use
export const getHost = (id: string) => store.get().find((h) => h.id === id) ?? null

function upsert(host: Host) {
  const rest = store.get().filter((h) => h.id !== host.id)
  store.set([...rest, host].sort((a, b) => a.name.localeCompare(b.name)))
}

/** Seal and save a host on the account, when signed in with the sync key. True when saved. */
async function saveOnAccount(host: Host): Promise<boolean> {
  const a = getAccount()
  if (a === null || a.syncKey === null) return false
  const rec: HostRecord = { v: 1, kind: host.kind, name: host.name, room: host.room, key: host.key, ...(host.origin === ORIGIN ? {} : { origin: host.origin }) }
  const r = await account.putHost(a.token, host.id, host.kind, sealRecord(fromB64u(a.syncKey), 'host', host.id, rec))
  // The account's time, so the next merge compares like with like.
  const saved = getHost(host.id)
  if (saved !== null && saved.room === host.room) upsert({ ...saved, onAccount: true, updatedAt: r.updated_at ?? saved.updatedAt })
  return true
}

/**
 * Keep a scanned pair link. The host is listed at once; `learnKind` (asking
 * the host whether it is a server or a computer) and the copy on the account
 * finish behind it.
 */
export function addPairedHost(link: PairLink, learnKind: () => Promise<'server' | 'desktop' | null>): Host {
  const prev = getHost(link.hostId)
  const host: Host = {
    id: link.hostId,
    name: link.name,
    room: link.room,
    key: link.key,
    origin: link.origin,
    kind: prev?.kind ?? 'server',
    onAccount: false,
    updatedAt: Date.now(),
  }
  upsert(host)
  void (async () => {
    const kind = await learnKind().catch(() => null)
    let h = getHost(host.id)
    if (h === null || h.room !== host.room) return
    if (kind !== null && kind !== h.kind) upsert((h = { ...h, kind }))
    try {
      await saveOnAccount(h)
    } catch {
      // Still paired on this phone; the next sync tries again.
    }
  })()
  return host
}

/**
 * The account's hosts, opened with the sync key and merged with the ones on
 * this phone by host id. When both have a host, the newer pairing wins (last
 * write wins on updatedAt); a newer one from here goes back up. Hosts this key
 * can't open are left out and counted. Hosts scanned while signed out go up now.
 */
export async function syncAccountHosts(signal?: AbortSignal): Promise<{ unreadable: number }> {
  const a = getAccount()
  if (a === null || a.syncKey === null) return { unreadable: 0 }
  const key = fromB64u(a.syncKey)
  const remote = await account.hosts(a.token, signal)
  let unreadable = 0
  const merged = new Map<string, Host>()
  for (const r of remote) {
    try {
      const rec = openRecord<HostRecord>(key, 'host', r.id, r.sealed)
      const h = validHost({ ...rec, id: r.id, kind: r.kind, onAccount: true, updatedAt: r.updated_at })
      if (h !== null) merged.set(h.id, h)
    } catch {
      unreadable++
    }
  }
  const upload: Host[] = []
  for (const h of store.get()) {
    const there = merged.get(h.id)
    if (there === undefined) {
      // Only here: scanned on this phone (goes up), or removed from the account elsewhere (goes).
      if (!h.onAccount) {
        merged.set(h.id, h)
        upload.push(h)
      }
    } else if (h.updatedAt > there.updatedAt && h.room !== there.room) {
      merged.set(h.id, h)
      upload.push(h)
    }
  }
  store.set([...merged.values()].sort((x, y) => x.name.localeCompare(y.name)))
  for (const h of upload) {
    try {
      await saveOnAccount(h)
    } catch {
      break
    }
  }
  return { unreadable }
}

/**
 * Forget a host: gone from the list at once. If the account refuses, it comes
 * back and the error is thrown for the screen to show.
 */
export async function forgetHost(id: string): Promise<void> {
  const host = getHost(id)
  if (host === null) return
  store.set(store.get().filter((h) => h.id !== id))
  dropCache(`${id}\u0000`)
  const a = getAccount()
  if (!host.onAccount || a === null) return
  try {
    await account.deleteHost(a.token, id)
  } catch (e) {
    if (getHost(id) === null) upsert(host)
    throw e
  }
}

/** Signing out keeps hosts scanned here, drops the ones that came from the account. */
export function dropAccountHosts(): void {
  store.set(store.get().filter((h) => !h.onAccount))
}
