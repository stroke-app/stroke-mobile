import { isObject, readJson, writeJson } from './storage'

/**
 * Lists the phone showed last time (connections of a host, tables of a
 * database), so a screen draws at once and refreshes behind. One MMKV key per
 * list and an index of them; past MAX_ENTRIES the oldest go.
 */

const PREFIX = 'cache.v1:'
const INDEX = 'cache.v1'
const MAX_ENTRIES = 40

export interface Cached<T> {
  readonly at: number
  readonly data: T
}

let index: Record<string, number> | null = null
function getIndex(): Record<string, number> {
  if (index === null) {
    const raw = readJson(INDEX)
    index = {}
    if (isObject(raw)) for (const [k, at] of Object.entries(raw)) if (typeof at === 'number') index[k] = at
  }
  return index
}

export function readCache<T>(key: string, validate: (raw: unknown) => T | null): Cached<T> | null {
  const at = getIndex()[key]
  if (at === undefined) return null
  const data = validate(readJson(PREFIX + key))
  return data === null ? null : { at, data }
}

export function writeCache(key: string, data: unknown): void {
  const idx = getIndex()
  idx[key] = Date.now()
  writeJson(PREFIX + key, data)
  const keys = Object.keys(idx)
  if (keys.length > MAX_ENTRIES) {
    keys.sort((a, b) => idx[a] - idx[b])
    for (const old of keys.slice(0, keys.length - MAX_ENTRIES)) {
      delete idx[old]
      writeJson(PREFIX + old, null)
    }
  }
  writeJson(INDEX, idx)
}

/** Drop every list under a host, e.g. when it is forgotten. */
export function dropCache(prefix: string): void {
  const idx = getIndex()
  for (const k of Object.keys(idx)) {
    if (!k.startsWith(prefix)) continue
    delete idx[k]
    writeJson(PREFIX + k, null)
  }
  writeJson(INDEX, idx)
}

export const arrayOf =
  <T>(item: (v: unknown) => v is T) =>
  (raw: unknown): T[] | null =>
    Array.isArray(raw) && raw.every(item) ? raw : null

/** "just now", "5 min ago", "3 h ago", "2 d ago". */
export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86_400)} d ago`
}
