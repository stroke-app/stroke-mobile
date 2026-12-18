import { useCallback, useSyncExternalStore } from 'react'

import type { Cell, Column } from '../api/types'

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

// ── Schema per connection ────────────────────────────────────────────────────

export interface SchemaChoice {
  readonly schemas: readonly string[]
  readonly selected: string
}

const schemaStore = keyedStore<SchemaChoice>()
export const setSchemaChoice = (connectionId: string, c: SchemaChoice) => schemaStore.set(connectionId, c)
export const getSchemaChoice = (connectionId: string) => schemaStore.get(connectionId)
export const useSchemaChoice = (connectionId: string) => useKeyed(schemaStore, connectionId)

// ── Sort per table ───────────────────────────────────────────────────────────

export interface SortState {
  readonly columns: readonly string[]
  readonly column: string | null
  readonly direction: 'asc' | 'desc'
}

const sortStore = keyedStore<SortState>()
export const tableKey = (connectionId: string, schema: string, table: string) => `${connectionId}\u0000${schema}\u0000${table}`
export const setSort = (key: string, s: SortState) => sortStore.set(key, s)
export const getSort = (key: string) => sortStore.get(key)
export const useSort = (key: string) => useKeyed(sortStore, key)

// ── The open row ─────────────────────────────────────────────────────────────

export interface OpenRow {
  readonly columns: readonly Column[]
  readonly values: readonly Cell[]
  readonly primaryKey: readonly string[]
  readonly previewColumns: readonly string[]
}

let openRow: { key: string; row: OpenRow } | null = null
export function setOpenRow(key: string, row: OpenRow): void {
  openRow = { key, row }
}
export function getOpenRow(key: string): OpenRow | null {
  return openRow?.key === key ? openRow.row : null
}
