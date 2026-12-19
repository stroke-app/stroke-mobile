import { ApiError } from './errors'
import { anySignal, appSignal } from './lifecycle'

/** JSON over HTTPS with a timeout and an optional abort signal. */
export async function requestJson<T>(
  url: string,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; token?: string; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<{ status: number; payload: T }> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, init.timeoutMs ?? 20_000)
  // Reads stop when the app goes to the background; writes run to the end.
  const signal = (init.method ?? 'GET') === 'GET' ? anySignal([init.signal, appSignal()]) : init.signal
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  if (init.token !== undefined) headers.Authorization = `Bearer ${init.token}`
  let response: Awaited<ReturnType<typeof fetch>>
  try {
    response = await fetch(url, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
      credentials: 'omit',
    })
  } catch {
    if (signal?.aborted === true) throw new ApiError('Cancelled.', -1)
    if (timedOut) throw new ApiError('stroke.click took too long to answer. Try again.', 0, 'timeout')
    throw new ApiError("Can't reach stroke.click. Check your internet connection.", 0)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
  let payload: unknown = null
  try {
    payload = response.status === 204 ? null : await response.json()
  } catch {
    payload = null
  }
  return { status: response.status, payload: payload as T }
}

/** The server's `{ error, message }`, or a plain line for the status. */
export function httpError(status: number, payload: unknown): ApiError {
  const p = (payload ?? {}) as { error?: unknown; message?: unknown }
  const code = typeof p.error === 'string' ? p.error : null
  const message = typeof p.message === 'string' ? p.message : code ?? `stroke.click answered HTTP ${status}.`
  return new ApiError(message, status, code)
}
