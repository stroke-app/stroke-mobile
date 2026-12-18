import type { Cell, Connection } from '../api/types'

const ENGINE_LABELS: Record<string, string> = {
  postgres: 'PostgreSQL',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mariadb: 'MariaDB',
  sqlite: 'SQLite',
  d1: 'Cloudflare D1',
  libsql: 'libSQL',
  turso: 'Turso',
  duckdb: 'DuckDB',
  mssql: 'SQL Server',
  oracle: 'Oracle',
  clickhouse: 'ClickHouse',
  redis: 'Redis',
  mongo: 'MongoDB',
  mongodb: 'MongoDB',
  dynamodb: 'DynamoDB',
  cassandra: 'Cassandra',
  elastic: 'Elasticsearch',
  couchdb: 'CouchDB',
  firestore: 'Firestore',
  bigquery: 'BigQuery',
  snowflake: 'Snowflake',
  spanner: 'Spanner',
  neo4j: 'Neo4j',
  influx: 'InfluxDB',
  convex: 'Convex',
  posthog: 'PostHog',
  odbc: 'ODBC',
}

export function engineLabel(type: string): string {
  return ENGINE_LABELS[type.toLowerCase()] ?? type
}

/** Where a connection points, without credentials: "db.internal:5432 · shop" or a file name. */
export function connectionWhere(c: Connection): string {
  if (c.file_path !== undefined) return c.file_path.split(/[\\/]/).pop() ?? c.file_path
  const host = c.host === undefined ? '' : c.port === undefined ? c.host : `${c.host}:${c.port}`
  return [host, c.database].filter((s) => s !== undefined && s !== '').join(' · ')
}

/** 1234567 to "1,234,567" (no Intl: Hermes' support differs between iOS and Android). */
export function thousands(n: number): string {
  return Math.trunc(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function formatCount(n: number): string {
  if (n < 0) return '…'
  if (n < 10_000) return thousands(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 100_000 ? 1 : 0)}k`
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0)}M`
  return `${(n / 1_000_000_000).toFixed(1)}B`
}

export function rowsLabel(n: number): string {
  if (n < 0) return 'Counting rows'
  return n === 1 ? '1 row' : `${thousands(n)} rows`
}

/** One line for a row preview: newlines folded, long text cut, so a cell never measures more than one line. */
export function cellPreview(v: Cell, max = 140): string {
  if (v === null || v === undefined) return 'NULL'
  let s = typeof v === 'object' ? JSON.stringify(v) : String(v)
  if (s.length > max) s = `${s.slice(0, max)}…`
  return s.replace(/\s+/g, ' ')
}

/** The full value for the row screen. */
export function cellFull(v: Cell): string {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'object') return JSON.stringify(v, null, 2)
  return String(v)
}

export type CellKind = 'null' | 'number' | 'boolean' | 'text'

export function cellKind(v: Cell): CellKind {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'number') return 'number'
  if (typeof v === 'boolean') return 'boolean'
  return 'text'
}
