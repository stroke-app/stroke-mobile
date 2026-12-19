import { Platform } from 'nitro-ui-core'

import { APP_VERSION, type PhoneDevice } from '../api/account'
import type { AccountUser } from '../api/types'
import { randomBytes, toB64u } from '../crypto/bytes'
import { isObject, persisted, str } from './storage'

/**
 * The Stroke account on this phone. The token is this phone's own (listed and
 * revocable at stroke.click/app). The sync key opens the account's hosts; it
 * stays on the phone and the server never sees it.
 */
export interface AccountState {
  readonly token: string
  readonly user: AccountUser
  /** base64url, 32 bytes. Null until unlocked with the passphrase or a desktop's QR. */
  readonly syncKey: string | null
}

const store = persisted<AccountState | null>('account.v1', null, (raw) => {
  if (!isObject(raw) || str(raw.token) === null || !isObject(raw.user)) return null
  const u = raw.user
  if (str(u.id) === null || str(u.email) === null) return null
  return {
    token: raw.token as string,
    user: { id: u.id as string, email: u.email as string, name: str(u.name), image: str(u.image) },
    syncKey: str(raw.syncKey),
  }
})

export const getAccount = store.get
export const setAccount = store.set
export const useAccount = store.use

const deviceStore = persisted<string>('device.v1', '', (raw) => (typeof raw === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(raw) ? raw : null))

/** A random id for this install: stroke.click lists the phone by it and replaces its old token. */
export function deviceId(): string {
  let id = deviceStore.get()
  if (id === '') {
    id = toB64u(randomBytes(18))
    deviceStore.set(id)
  }
  return id
}

export function phoneDevice(): PhoneDevice {
  const os = Platform.OS === 'ios' ? 'ios' : 'android'
  return { device_id: deviceId(), device_name: os === 'ios' ? 'iPhone' : 'Android phone', os, version: APP_VERSION }
}
