/** Shapes of the Stroke desktop app's mobile API (src-tauri/src/mobile/server.rs). */

export interface Connection {
  readonly id: string
  readonly name: string
  readonly type: string
  readonly host?: string
  readonly port?: number
  readonly database?: string
  readonly file_path?: string
}

export interface Session {
  readonly hostName: string
  readonly version: string
  readonly deviceName: string
  readonly connections: readonly Connection[]
  readonly activeId: string | null
  readonly connected: boolean
}

export interface TableInfo {
  readonly name: string
  /** -1 when the engine only knows it after a COUNT(*). */
  readonly rowCount: number
  readonly kind: string
  readonly system?: boolean
}

export interface Column {
  readonly name: string
  readonly dataType: string
  readonly nullable: boolean
}

export type Cell = string | number | boolean | null | Record<string, unknown> | unknown[]

export interface RowsPage {
  readonly columns: readonly Column[]
  readonly rows: readonly (readonly Cell[])[]
  readonly total: number
  readonly primaryKey: readonly string[]
  readonly queryMs: number
  readonly previewColumns: readonly string[]
  readonly truncated: boolean
}

export interface PairReply {
  readonly token: string
  readonly deviceId: string
  readonly hostName: string
}

export interface AccountUser {
  readonly id: string
  readonly email: string
  readonly name: string | null
  readonly image: string | null
}
