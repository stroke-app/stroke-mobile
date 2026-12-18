import { getPairing } from '../state/pairing'
import type { Cell, PairReply, RowsPage, Session, TableInfo } from './types'

export const DEFAULT_PORT = 39850
const TIMEOUT_MS = 20_000
/** Opening a database can take a while: an unreachable host takes ~30 s to fail. */
const CONNECT_TIMEOUT_MS = 100_000

export class ApiError extends Error {
  /** HTTP status, 0 when the computer could not be reached, -1 when cancelled. */
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
  /** The computer no longer knows this phone. */
  get unpaired(): boolean {
    return this.status === 401
  }
  /** Stroke on the computer switched databases under the phone. */
  get switched(): boolean {
    return this.status === 409
  }
}

/**
 * "192.168.1.20", "192.168.1.20:39850" or "http://mac.local:39850/" to
 * "http://192.168.1.20:39850". Returns null for something that isn't an address.
 */
export function normalizeAddress(input: string): string | null {
  let s = input.trim().toLowerCase()
  if (s === '') return null
  s = s.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  const m = s.match(/^([a-z0-9.-]+|\[[0-9a-f:]+\])(?::(\d{1,5}))?$/)
  if (m === null) return null
  const port = m[2] === undefined ? DEFAULT_PORT : Number(m[2])
  if (!(port > 0 && port < 65536)) return null
  return `http://${m[1]}:${port}`
}

async function request<T>(
  base: string,
  path: string,
  init: { method?: 'GET' | 'POST'; body?: unknown; token?: string; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? TIMEOUT_MS)
  const onAbort = () => controller.abort()
  init.signal?.addEventListener('abort', onAbort)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  if (init.token !== undefined) headers.Authorization = `Bearer ${init.token}`
  let response: Awaited<ReturnType<typeof fetch>>
  try {
    response = await fetch(base + path, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
      credentials: 'omit',
    })
  } catch {
    if (init.signal?.aborted === true) throw new ApiError('Cancelled.', -1)
    const host = base.replace(/^https?:\/\//, '')
    throw new ApiError(
      `Can't reach ${host}. Check that your phone is on the same network as your computer, and that the mobile server is on in Stroke (Settings → Mobile app).`,
      0,
    )
  } finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', onAbort)
  }
  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  if (!response.ok) {
    const message =
      payload !== null && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Stroke answered with HTTP ${response.status}.`
    throw new ApiError(message, response.status)
  }
  return payload as T
}

function paired() {
  const p = getPairing()
  if (p === null) throw new ApiError('This phone isn\u2019t paired with a computer.', 401)
  return p
}

function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const p = paired()
  return request<T>(p.baseUrl, path, { token: p.token, signal })
}

function post<T>(path: string, body: unknown, opts: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<T> {
  const p = paired()
  return request<T>(p.baseUrl, path, { method: 'POST', body, token: p.token, ...opts })
}

const q = (params: Record<string, string>) => new URLSearchParams(params).toString()

export const api = {
  async pair(baseUrl: string, code: string, deviceName: string): Promise<PairReply> {
    const info = await request<{ app?: string }>(baseUrl, '/api/v1/info')
    if (info?.app !== 'stroke') throw new ApiError('That address answers, but it isn\u2019t Stroke.', 0)
    return request<PairReply>(baseUrl, '/api/v1/pair', { method: 'POST', body: { code, deviceName } })
  },
  session: (signal?: AbortSignal) => get<Session>('/api/v1/session', signal),
  connect: (id: string) => post<{ activeId: string }>('/api/v1/connect', { id }, { timeoutMs: CONNECT_TIMEOUT_MS }),
  schemas: (connectionId: string, signal?: AbortSignal) =>
    get<{ schemas: string[] }>(`/api/v1/schemas?${q({ connectionId })}`, signal).then((r) => r.schemas),
  tables: (connectionId: string, schema: string, signal?: AbortSignal) =>
    get<{ tables: TableInfo[] }>(`/api/v1/tables?${q({ connectionId, schema })}`, signal).then((r) => r.tables),
  rowCounts: (connectionId: string, schema: string, tables: string[], signal?: AbortSignal) =>
    post<{ counts: { name: string; rowCount: number }[] }>('/api/v1/row-counts', { connectionId, schema, tables }, { signal }).then((r) => r.counts),
  rows: (
    args: { connectionId: string; schema: string; table: string; offset: number; limit: number; search?: string; sortColumn?: string; sortDirection?: 'asc' | 'desc' },
    signal?: AbortSignal,
  ) => post<RowsPage>('/api/v1/rows', args, { signal }),
}

export type { Cell }
