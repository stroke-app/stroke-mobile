import type { Routes } from '../navigation'
import { isObject, persisted } from './storage'

/**
 * Where I was: the host, database and table screens open last time, so the
 * app opens there again. Only browse screens are kept; a row or a sheet is not.
 */

type Kept = 'Connections' | 'Tables' | 'Rows'
export type KeptRoute = { [K in Kept]: { readonly name: K; readonly params: Routes[K] } }[Kept]

const ORDER: readonly Kept[] = ['Connections', 'Tables', 'Rows']

const strings = (v: unknown, keys: readonly string[]): boolean => isObject(v) && keys.every((k) => typeof v[k] === 'string')

function valid(r: unknown): r is KeptRoute {
  if (!isObject(r)) return false
  switch (r.name) {
    case 'Connections':
      return strings(r.params, ['hostId', 'name'])
    case 'Tables':
      return strings(r.params, ['hostId', 'connectionId', 'name'])
    case 'Rows':
      return strings(r.params, ['hostId', 'connectionId', 'schema', 'table'])
    default:
      return false
  }
}

const store = persisted<readonly KeptRoute[]>('route.v1', [], (raw) => {
  if (!Array.isArray(raw) || !raw.every(valid)) return null
  // In order and from one host, or nothing.
  const ok = raw.every((r, i) => r.name === ORDER[i] && r.params.hostId === raw[0].params.hostId)
  return ok ? raw : null
})

export const getLastRoutes = store.get

/** Called with the stack on every navigation; keeps its browse screens. */
export function rememberStack(routes: readonly { readonly name: string; readonly params?: unknown }[]): void {
  const kept: KeptRoute[] = []
  for (const r of routes) {
    const candidate = { name: r.name, params: r.params }
    if (valid(candidate) && candidate.name === ORDER[kept.length]) kept.push(candidate)
  }
  const prev = store.get()
  if (prev.length === kept.length && JSON.stringify(prev) === JSON.stringify(kept)) return
  store.set(kept.length === 0 ? [] : kept)
}

export function forgetLastRoutes(): void {
  store.set([])
}
