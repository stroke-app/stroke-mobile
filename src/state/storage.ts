import { useSyncExternalStore } from 'react'
import { MMKV } from 'nitro-mmkv'

let storage: MMKV | null = null
function mmkv(): MMKV {
  storage ??= new MMKV({ id: 'stroke' })
  return storage
}

/**
 * One JSON value in MMKV with listeners, read once and cached. A broken or
 * missing value reads as the fallback; a failed write only costs it next launch.
 */
export function persisted<T>(key: string, fallback: T, validate: (raw: unknown) => T | null) {
  let current: T | undefined
  const listeners = new Set<() => void>()
  const get = (): T => {
    if (current === undefined) {
      try {
        const raw = mmkv().getString(key)
        current = raw === undefined ? fallback : (validate(JSON.parse(raw)) ?? fallback)
      } catch {
        current = fallback
      }
    }
    return current
  }
  const set = (value: T) => {
    current = value
    try {
      if (value === fallback) mmkv().remove(key)
      else mmkv().set(key, JSON.stringify(value))
    } catch {
      // Kept in memory for this run.
    }
    for (const l of listeners) l()
  }
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }
  return { get, set, use: () => useSyncExternalStore(subscribe, get) }
}

export const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
export const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

/** One JSON value read straight from MMKV; null when missing or unreadable. */
export function readJson(key: string): unknown {
  try {
    const raw = mmkv().getString(key)
    return raw === undefined ? null : (JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) mmkv().remove(key)
    else mmkv().set(key, JSON.stringify(value))
  } catch {
    // Kept in memory for this run, if the caller keeps it.
  }
}

/**
 * A map of small records under one key, capped at `max` entries: the least
 * recently written go first. For per-table choices and drafts.
 */
export function boundedMap<T>(key: string, max: number, validate: (raw: unknown) => T | null) {
  const store = persisted<Readonly<Record<string, { at: number; v: T }>>>(key, {}, (raw) => {
    if (!isObject(raw)) return null
    const out: Record<string, { at: number; v: T }> = {}
    for (const [k, e] of Object.entries(raw)) {
      if (!isObject(e) || typeof e.at !== 'number') continue
      const v = validate(e.v)
      if (v !== null) out[k] = { at: e.at, v }
    }
    return out
  })
  return {
    get: (k: string): T | undefined => store.get()[k]?.v,
    set(k: string, v: T | undefined) {
      const next = { ...store.get() }
      if (v === undefined) delete next[k]
      else next[k] = { at: Date.now(), v }
      const keys = Object.keys(next)
      if (keys.length > max) {
        keys.sort((a, b) => next[a].at - next[b].at)
        for (const old of keys.slice(0, keys.length - max)) delete next[old]
      }
      store.set(next)
    },
  }
}
