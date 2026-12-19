import { relayCall, type RelayTarget } from './relay'
import type { Cell, Column, Connection, HostInfo, QueryResult, RowsPage, TableInfo } from './types'

export { ApiError } from './errors'

/** Pages and results past this many rows aren't loaded on the phone. */
export const QUERY_ROW_CAP = 500

/** The routes of one paired host. Every call is a sealed relay call; the host enforces read-only. */
export function hostApi(host: RelayTarget) {
  return {
    info: (signal?: AbortSignal) => relayCall<HostInfo>(host, '/info', {}, { signal, timeoutMs: 20_000 }),
    connections: (signal?: AbortSignal) => relayCall<Connection[]>(host, '/connections', {}, { signal }),
    tables: (connection: string, signal?: AbortSignal) => relayCall<TableInfo[]>(host, '/tables', { connection }, { signal }),
    columns: (connection: string, schema: string, table: string, signal?: AbortSignal) =>
      relayCall<Column[]>(host, '/columns', { connection, schema, table }, { signal }),
    rows: (
      args: { connection: string; schema: string; table: string; offset: number; limit: number; where?: string; sort?: { column: string; dir: 'asc' | 'desc' } },
      signal?: AbortSignal,
    ) => relayCall<RowsPage>(host, '/rows', args, { signal }),
    /** Read-only SQL. The host refuses anything that writes. */
    async query(connection: string, sql: string, signal?: AbortSignal): Promise<QueryResult & { capped: boolean }> {
      const r = await relayCall<QueryResult>(host, '/query', { connection, sql }, { signal })
      const capped = r.rows.length > QUERY_ROW_CAP
      return { ...r, rows: capped ? r.rows.slice(0, QUERY_ROW_CAP) : r.rows, capped }
    },
  }
}

export type HostApi = ReturnType<typeof hostApi>
export type { Cell }
