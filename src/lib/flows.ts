import { account } from '../api/account'
import { asApiError } from '../api/errors'
import { relayCall } from '../api/relay'
import type { HostInfo } from '../api/types'
import { fromB64u, toB64u } from '../crypto/bytes'
import { openHandOver, unwrapSyncKey } from '../crypto/seal'
import { getAccount, phoneDevice, setAccount } from '../state/account'
import { addPairedHost, dropAccountHosts, syncAccountHosts, type Host } from '../state/hosts'
import { parseLink } from './links'

export type ScanOutcome =
  | { readonly type: 'host'; readonly host: Host }
  | { readonly type: 'signedIn'; readonly needsPassphrase: boolean }

/**
 * What a scanned code does. A pair code adds the host (asking it what kind it
 * is, if it's awake). A sign-in code signs this phone in; a desktop's code
 * also carries the sync key, so no passphrase is needed.
 */
export async function handleScanned(text: string): Promise<ScanOutcome> {
  const link = parseLink(text)
  if (link === null) throw new Error("That isn't a Stroke code. Scan the code in Stroke's Phone access panel, from strokedb pair, or at stroke.click/app.")
  if (link.type === 'pair') {
    // Listed at once; whether it's a server or a computer comes from the host
    // when it answers (asleep, it says so next time).
    const host = addPairedHost(link, async () => {
      const info = await relayCall<HostInfo>({ origin: link.origin, room: link.room, key: link.key, name: link.name }, '/info', {}, { timeoutMs: 10_000 })
      return info.kind === 'desktop' ? 'desktop' : 'server'
    })
    return { type: 'host', host }
  }
  const session = await account.redeem(link.code, phoneDevice())
  let syncKey: string | null = null
  if (link.transferKey !== null && session.sealed !== null) {
    try {
      syncKey = openHandOver(fromB64u(link.transferKey), session.sealed).syncKey
    } catch {
      syncKey = null
    }
  }
  setAccount({ token: session.token, user: session.user, syncKey })
  if (syncKey !== null) await syncAccountHosts().catch(() => {})
  return { type: 'signedIn', needsPassphrase: syncKey === null }
}

/** After sign-in with a code: keep the session; the sync key comes next. */
export function signedIn(session: { token: string; user: { id: string; email: string; name: string | null; image: string | null } }): void {
  setAccount({ token: session.token, user: session.user, syncKey: null })
}

/**
 * Unlock the account's hosts with the sync passphrase. Argon2id runs in JS:
 * a few seconds on a phone, reported through `onProgress` (0 to 1).
 * Returns false when the account has no sync set up yet.
 */
export async function unlockWithPassphrase(passphrase: string, onProgress?: (p: number) => void): Promise<boolean> {
  const a = getAccount()
  if (a === null) throw new Error('Sign in first.')
  const remote = await account.syncKey(a.token)
  if (remote === null) return false
  const key = await unwrapSyncKey(passphrase, remote.wrapped_key, remote.kdf, onProgress)
  const current = getAccount()
  if (current === null || current.token !== a.token) throw new Error('Signed out while unlocking.')
  setAccount({ ...current, syncKey: toB64u(key) })
  await syncAccountHosts().catch((e: unknown) => {
    throw asApiError(e)
  })
  return true
}

export function signOut(): void {
  dropAccountHosts()
  setAccount(null)
}
