import { useCallback, useSyncExternalStore } from 'react'

import type { Cell } from '../api/types'
import { boundedMap, isObject } from './storage'

/**
 * Choices made on a sheet (schema, sort) that the screen under it reads, and
 * the row the row screen shows. Small and bounded: one entry per connection
 * or table the person opened in this session, and a single row.
 */

type Listener = () => void

function keyedStore<T>() {
  const values = new Map<string, T>()
  const listeners = new Map<string, Set<Listener>>()
  return {
    get: (key: string) => values.get(key),
    set(key: string, value: T) {
      values.set(key, value)
      for (const l of listeners.get(key) ?? []) l()
    },
    subscribe(key: string, l: Listener) {
      let set = listeners.get(key)
      if (set === undefined) listeners.set(key, (set = new Set()))
      set.add(l)
      return () => {
        set.delete(l)
        if (set.size === 0) listeners.delete(key)
      }
    },
  }
}

function useKeyed<T>(store: ReturnType<typeof keyedStore<T>>, key: string): T | undefined {
  const subscribe = useCallback((l: Listener) => store.subscribe(key, l), [store, key])
  const get = useCallback(() => store.get(key), [store, key])
  return useSyncExternalStore(subscribe, get)
}

// ── Schema per database ────────────────────────────────────────────────────

export interface SchemaChoice {
  readonly schemas: readonly string[]
  readonly selected: string
}

const schemaStore = keyedStore<SchemaChoice>()
/** One database on one host. */
export const browseKey = (hostId: string, connectionId: string) => `${hostId}\u0000${connectionId}`
export const setSchemaChoice = (key: string, c: SchemaChoice) => schemaStore.set(key, c)
export const getSchemaChoice = (key: string) => schemaStore.get(key)
export const useSchemaChoice = (key: string) => useKeyed(schemaStore, key)

// ── Sort and filter per table (kept across launches) ────────────────────────

export interface SortState {
  /** The table's columns, known once a page has loaded; empty until then. */
  readonly columns: readonly string[]
  readonly column: string | null
  readonly direction: 'asc' | 'desc'
}

interface TablePrefs {
  readonly column: string | null
  readonly direction: 'asc' | 'desc'
  readonly where: string
}

const prefs = boundedMap<TablePrefs>('table.v1', 200, (v) =>
  isObject(v) && (v.column === null || typeof v.column === 'string') && (v.direction === 'asc' || v.direction === 'desc') && typeof v.where === 'string'
    ? { column: v.column, direction: v.direction, where: v.where }
    : null,
)

const sortStore = keyedStore<SortState>()
const filterStore = keyedStore<string>()
export const tableKey = (hostId: string, connectionId: string, schema: string, table: string) => `${hostId}\u0000${connectionId}\u0000${schema}\u0000${table}`

function savePrefs(key: string) {
  const s = sortStore.get(key)
  const where = filterStore.get(key) ?? ''
  const column = s?.column ?? null
  prefs.set(key, column === null && where === '' ? undefined : { column, direction: s?.direction ?? 'asc', where })
}

export function getSort(key: string): SortState | undefined {
  const s = sortStore.get(key)
  if (s !== undefined) return s
  const p = prefs.get(key)
  return p === undefined || p.column === null ? undefined : { columns: [], column: p.column, direction: p.direction }
}
export function setSort(key: string, s: SortState) {
  sortStore.set(key, s)
  savePrefs(key)
}
export function useSort(key: string): SortState | undefined {
  return useKeyed(sortStore, key) ?? getSort(key)
}

export function getFilter(key: string): string {
  return filterStore.get(key) ?? prefs.get(key)?.where ?? ''
}
export function setFilter(key: string, where: string) {
  filterStore.set(key, where)
  savePrefs(key)
}

// ── The open row ─────────────────────────────────────────────────────────────

export interface OpenRow {
  readonly columns: readonly { readonly name: string; readonly type: string }[]
  readonly values: readonly Cell[]
  readonly primaryKey: readonly string[]
}

let openRow: { key: string; row: OpenRow } | null = null
export function setOpenRow(key: string, row: OpenRow): void {
  openRow = { key, row }
}
export function getOpenRow(key: string): OpenRow | null {
  return openRow?.key === key ? openRow.row : null
}
