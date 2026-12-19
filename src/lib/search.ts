import type { Column } from '../api/types'

/**
 * Plain-text search over a table, as the WHERE clause the host's `/rows`
 * already takes. The host runs `where` in the database's own dialect, so the
 * clause is built per engine: identifiers quoted the engine's way, the term as
 * an escaped string literal, case-insensitive where the engine needs asking.
 *
 * Text columns match anywhere in the value; when the term is a number, number
 * columns match it exactly. A table with neither gets a clause matching nothing
 * rather than the whole table.
 */

type Dialect = 'postgres' | 'mysql' | 'generic'

const POSTGRES = new Set(['postgres', 'postgresql', 'cockroachdb', 'cockroach', 'timescale', 'neon', 'supabase', 'redshift'])
const MYSQL = new Set(['mysql', 'mariadb', 'tidb', 'planetscale'])

export function dialectOf(engine: string | undefined): Dialect {
  const e = (engine ?? '').toLowerCase()
  if (POSTGRES.has(e)) return 'postgres'
  if (MYSQL.has(e)) return 'mysql'
  return 'generic'
}

const TEXT_TYPE = /char|text|string|clob|uuid|citext|enum|name|varchar/i
const NUMBER_TYPE = /int|numeric|decimal|real|double|float|number|money|serial/i
const NUMBER_TERM = /^-?\d+(\.\d+)?$/

export function isTextColumn(c: Column): boolean {
  // SQLite allows a column with no declared type; it holds text often enough.
  return c.type === '' || TEXT_TYPE.test(c.type)
}

function ident(d: Dialect, name: string): string {
  return d === 'mysql' ? `\`${name.replace(/`/g, '``')}\`` : `"${name.replace(/"/g, '""')}"`
}

function literal(d: Dialect, s: string): string {
  // MySQL reads backslashes in string literals as escapes; the others don't.
  const body = d === 'mysql' ? s.replace(/\\/g, '\\\\') : s
  return `'${body.replace(/'/g, "''")}'`
}

export function searchWhere(engine: string | undefined, term: string, columns: readonly Column[]): string {
  const t = term.trim()
  if (t === '') return ''
  const d = dialectOf(engine)
  const pattern = literal(d, `%${t}%`)
  const parts: string[] = []
  for (const c of columns) {
    if (isTextColumn(c)) {
      const col = ident(d, c.name)
      // Postgres LIKE is case-sensitive; MySQL and SQLite compare text case-insensitively already.
      parts.push(d === 'postgres' ? `${col}::text ILIKE ${pattern}` : `${col} LIKE ${pattern}`)
    } else if (NUMBER_TERM.test(t) && NUMBER_TYPE.test(c.type)) {
      parts.push(`${ident(d, c.name)} = ${t}`)
    }
  }
  return parts.length === 0 ? '1 = 0' : parts.join(' OR ')
}
