import { boundedMap, isObject, persisted } from './storage'

/** The SQL screen's draft per database, and the last 20 queries run anywhere. */

const drafts = boundedMap<string>('sql.drafts.v1', 30, (v) => (typeof v === 'string' ? v : null))
export const getDraft = (browseKey: string) => drafts.get(browseKey) ?? ''
export const setDraft = (browseKey: string, sql: string) => drafts.set(browseKey, sql.trim() === '' ? undefined : sql)

export interface HistoryEntry {
  readonly sql: string
  readonly browseKey: string
  readonly at: number
}

export const HISTORY_MAX = 20

const history = persisted<readonly HistoryEntry[]>('sql.history.v1', [], (raw) =>
  Array.isArray(raw)
    ? raw.filter((e): e is HistoryEntry => isObject(e) && typeof e.sql === 'string' && typeof e.browseKey === 'string' && typeof e.at === 'number').slice(0, HISTORY_MAX)
    : null,
)
export const useHistory = history.use

/** Newest first; running the same text again moves it to the top. */
export function addHistory(browseKey: string, sql: string): void {
  const text = sql.trim()
  if (text === '') return
  const rest = history.get().filter((e) => !(e.sql === text && e.browseKey === browseKey))
  history.set([{ sql: text, browseKey, at: Date.now() }, ...rest].slice(0, HISTORY_MAX))
}
