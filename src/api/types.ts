/**
 * What a Stroke Pair host answers through the relay: `strokedb pair` on a
 * server (cli/src/pair.js) or the desktop app (src/lib/phone-host.js). Both
 * are read-only.
 */

export interface HostInfo {
  readonly pair: number
  readonly bridge: string
  readonly hostName: string
  readonly kind: 'server' | 'desktop'
  readonly readonly: boolean
  readonly connections: number
}

export interface Connection {
  readonly id: string
  readonly name: string
  readonly engine: string
  readonly database: string
  readonly host: string
  readonly version?: string
}

export interface TableInfo {
  readonly schema: string
  readonly name: string
  readonly kind: 'table' | 'view' | string
  /** Null when the engine only knows it after a COUNT(*). */
  readonly rows: number | null
}

export interface Column {
  readonly name: string
  readonly type: string
  readonly nullable: boolean
  readonly primaryKey: boolean
}

export type Cell = string | number | boolean | null | Record<string, unknown> | unknown[]

export interface RowsPage {
  readonly columns: readonly string[]
  readonly rows: readonly (readonly Cell[])[]
  readonly total: number
  readonly estimated?: boolean
}

export interface QueryResult {
  readonly columns: readonly string[]
  readonly rows: readonly (readonly Cell[])[]
  readonly rowCount: number
  readonly durationMs: number
}

export interface AccountUser {
  readonly id: string
  readonly email: string
  readonly name: string | null
  readonly image: string | null
}
