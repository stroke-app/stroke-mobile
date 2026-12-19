import type { Kdf } from '../crypto/seal'
import { ApiError } from './errors'
import { httpError, requestJson } from './http'
import type { AccountUser } from './types'

/** stroke.click, where the account lives. */
export const ACCOUNT_ORIGIN = 'https://stroke.click'
export const APP_VERSION = '0.2.0'

export interface PhoneDevice {
  readonly device_id: string
  readonly device_name: string
  readonly os: 'ios' | 'android'
  readonly version: string
}

export interface DeviceFlow {
  readonly device_code: string
  readonly user_code: string
  readonly verify_url: string
  readonly expires_in: number
  readonly interval: number
}

export interface Session {
  readonly token: string
  readonly user: AccountUser
}

export interface AccountHost {
  readonly id: string
  readonly kind: 'server' | 'desktop'
  readonly sealed: string
  readonly updated_at: number
}

async function call<T>(path: string, init: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; token?: string; signal?: AbortSignal } = {}): Promise<T> {
  const { status, payload } = await requestJson<T>(`${ACCOUNT_ORIGIN}${path}`, init)
  if (status < 200 || status >= 300) throw httpError(status, payload)
  return payload
}

export const account = {
  /** Sign in on the phone, step 1: a code to show and approve at stroke.click/link. */
  startSignIn: (device: PhoneDevice) => call<DeviceFlow>('/api/mobile/device', { method: 'POST', body: device }),

  /** Step 2, polled: the session once approved, null while still waiting. */
  async pollSignIn(deviceCode: string, signal?: AbortSignal): Promise<Session | null> {
    try {
      return await call<Session>('/api/mobile/token', { method: 'POST', body: { device_code: deviceCode }, signal })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'authorization_pending') return null
      throw e
    }
  },

  /** A sign-in QR from a desktop or the account page: one use, five minutes. */
  redeem: (code: string, device: PhoneDevice) =>
    call<Session & { source: 'desktop' | 'web'; sealed: string | null }>('/api/mobile/redeem', { method: 'POST', body: { code, ...device } }),

  me: (token: string, signal?: AbortSignal) => call<{ user: AccountUser }>('/api/me', { token, signal }),

  /** The wrapped sync key, or null when sync isn't set up on this account. */
  async syncKey(token: string): Promise<{ wrapped_key: string; kdf: Kdf } | null> {
    try {
      return await call<{ wrapped_key: string; kdf: Kdf }>('/api/sync/key', { token })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'no_sync_key') return null
      throw e
    }
  },

  hosts: (token: string, signal?: AbortSignal) => call<{ hosts: AccountHost[] }>('/api/hosts', { token, signal }).then((r) => r.hosts),
  putHost: (token: string, id: string, kind: 'server' | 'desktop', sealed: string) =>
    call<{ id: string; updated_at?: number }>(`/api/hosts/${id}`, { method: 'PUT', token, body: { kind, sealed } }),
  async deleteHost(token: string, id: string): Promise<void> {
    try {
      await call<null>(`/api/hosts/${id}`, { method: 'DELETE', token })
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e
    }
  },
}
