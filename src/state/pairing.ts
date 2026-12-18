import { useSyncExternalStore } from 'react'
import { MMKV } from 'nitro-mmkv'

/** The computer this phone is paired with. The token is the device's own, revocable on the computer. */
export interface Pairing {
  readonly baseUrl: string
  readonly token: string
  readonly hostName: string
  readonly deviceId: string
}

const KEY = 'pairing.v1'
let storage: MMKV | null = null
function store(): MMKV {
  storage ??= new MMKV({ id: 'stroke' })
  return storage
}

function read(): Pairing | null {
  try {
    const raw = store().getString(KEY)
    if (raw === undefined) return null
    const p = JSON.parse(raw) as Partial<Pairing>
    if (typeof p.baseUrl !== 'string' || typeof p.token !== 'string') return null
    return { baseUrl: p.baseUrl, token: p.token, hostName: p.hostName ?? 'Computer', deviceId: p.deviceId ?? '' }
  } catch {
    return null
  }
}

let current: Pairing | null | undefined
const listeners = new Set<() => void>()

export function getPairing(): Pairing | null {
  if (current === undefined) current = read()
  return current
}

export function setPairing(p: Pairing | null): void {
  current = p
  try {
    if (p === null) store().remove(KEY)
    else store().set(KEY, JSON.stringify(p))
  } catch {
    // Storage failing only costs pairing again next launch.
  }
  for (const l of listeners) l()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePairing(): Pairing | null {
  return useSyncExternalStore(subscribe, getPairing)
}
