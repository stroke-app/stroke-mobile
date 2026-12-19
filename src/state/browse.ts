import { useCallback, useSyncExternalStore } from 'react'

import type { Cell, Column } from '../api/types'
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

/** How the filter field reads its text: plain search, or a raw WHERE clause. */
export type FilterMode = 'search' | 'sql'

interface TablePrefs {
  readonly column: string | null
  readonly direction: 'asc' | 'desc'
  readonly where: string
  readonly mode: FilterMode
  /** Columns the row cards show, in table order; null is the first few. */
  readonly shown: readonly string[] | null
}

const prefs = boundedMap<TablePrefs>('table.v1', 200, (v) =>
  isObject(v) && (v.column === null || typeof v.column === 'string') && (v.direction === 'asc' || v.direction === 'desc') && typeof v.where === 'string'
    ? {
        column: v.column,
        direction: v.direction,
        where: v.where,
        // Saved before search existed, a filter was always SQL.
        mode: v.mode === 'search' || v.mode === 'sql' ? v.mode : 'sql',
        shown: Array.isArray(v.shown) && v.shown.every((c) => typeof c === 'string') ? (v.shown as string[]) : null,
      }
    : null,
)

const sortStore = keyedStore<SortState>()
const filterStore = keyedStore<{ readonly where: string; readonly mode: FilterMode }>()
const shownStore = keyedStore<readonly string[] | null>()
const columnsStore = keyedStore<readonly Column[]>()
export const tableKey = (hostId: string, connectionId: string, schema: string, table: string) => `${hostId}\u0000${connectionId}\u0000${schema}\u0000${table}`

function savePrefs(key: string) {
  const s = sortStore.get(key)
  // Read through to the saved prefs: in a new session the in-memory values are
  // unset until they change, and the first page load (which records the
  // columns via setSort) used to save that as "no filter" over the saved one.
  const { where, mode } = getFilter(key)
  const shown = getShown(key)
  // Only when this session has no sort yet; a sort set to null is "default order".
  const saved = prefs.get(key)
  const column = s !== undefined ? s.column : (saved?.column ?? null)
  const direction = s !== undefined ? s.direction : (saved?.direction ?? 'asc')
  const plain = column === null && where === '' && mode === 'search' && shown === null
  prefs.set(key, plain ? undefined : { column, direction, where, mode, shown })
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

/** The filter text and how to read it. A table never filtered starts in search. */
export function getFilter(key: string): { readonly where: string; readonly mode: FilterMode } {
  const f = filterStore.get(key)
  if (f !== undefined) return f
  const p = prefs.get(key)
  return p === undefined ? { where: '', mode: 'search' } : { where: p.where, mode: p.mode }
}
export function setFilter(key: string, where: string, mode: FilterMode) {
  filterStore.set(key, { where, mode })
  savePrefs(key)
}

export function getShown(key: string): readonly string[] | null {
  const s = shownStore.get(key)
  return s !== undefined ? s : (prefs.get(key)?.shown ?? null)
}
export function setShown(key: string, shown: readonly string[] | null) {
  shownStore.set(key, shown)
  savePrefs(key)
}
export function useShown(key: string): readonly string[] | null {
  const s = useKeyed(shownStore, key)
  return s !== undefined ? s : getShown(key)
}

/** The table's columns with types and keys, once the screen has them; for the sheets. */
export const setTableColumns = (key: string, c: readonly Column[]) => columnsStore.set(key, c)
export const useTableColumns = (key: string) => useKeyed(columnsStore, key)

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
