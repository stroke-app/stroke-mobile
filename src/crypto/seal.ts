import { gcm } from '@noble/ciphers/aes.js'
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js'
import { argon2idAsync } from '@noble/hashes/argon2.js'

import { fromB64u, fromUtf8, randomBytes, toB64u, utf8 } from './bytes'

/**
 * The three ciphers the phone speaks, each matching its other end:
 * - Relay calls: AES-256-GCM, 12-byte IV, key from the pair link
 *   (stroke-web relay-crypto.ts, strokedb cli/src/relay.js).
 * - Account records (hosts) and the QR hand-over: XChaCha20-Poly1305 as
 *   `b64u(nonce24 || ct)` (Stroke's src-tauri/src/sync.rs).
 * - The sync key wrapped under the passphrase: Argon2id, then XChaCha20.
 */

export interface Sealed {
  readonly iv: string
  readonly ct: string
}

export function relaySeal(key: Uint8Array, value: unknown): Sealed {
  const iv = randomBytes(12)
  return { iv: toB64u(iv), ct: toB64u(gcm(key, iv).encrypt(utf8(JSON.stringify(value)))) }
}

export function relayOpen<T>(key: Uint8Array, s: Sealed): T {
  return JSON.parse(fromUtf8(gcm(key, fromB64u(s.iv)).decrypt(fromB64u(s.ct)))) as T
}

export function xSeal(key: Uint8Array, plaintext: Uint8Array, aad: string): string {
  const nonce = randomBytes(24)
  const ct = xchacha20poly1305(key, nonce, utf8(aad)).encrypt(plaintext)
  const out = new Uint8Array(24 + ct.length)
  out.set(nonce)
  out.set(ct, 24)
  return toB64u(out)
}

export function xOpen(key: Uint8Array, sealed: string, aad: string): Uint8Array {
  const raw = fromB64u(sealed)
  if (raw.length < 24 + 16) throw new Error('Ciphertext too short')
  return xchacha20poly1305(key, raw.subarray(0, 24), utf8(aad)).decrypt(raw.subarray(24))
}

/** Sync's record format: aad "<kind>:<id>". */
export const sealRecord = (key: Uint8Array, kind: string, id: string, json: unknown) => xSeal(key, utf8(JSON.stringify(json)), `${kind}:${id}`)
export const openRecord = <T>(key: Uint8Array, kind: string, id: string, sealed: string) => JSON.parse(fromUtf8(xOpen(key, sealed, `${kind}:${id}`))) as T

/** What a desktop's "Sign in a phone" QR carries, sealed with the QR's key. */
export interface HandOver {
  readonly v: number
  readonly syncKey: string
  readonly wrapped: string
}

export function openHandOver(transferKey: Uint8Array, sealed: string): HandOver {
  const h = JSON.parse(fromUtf8(xOpen(transferKey, sealed, 'stroke-link-v1'))) as HandOver
  if (typeof h?.syncKey !== 'string' || fromB64u(h.syncKey).length !== 32) throw new Error('The hand-over has no sync key')
  return h
}

export interface Kdf {
  readonly alg: string
  readonly salt: string
  readonly m: number
  readonly t: number
  readonly p: number
}

/**
 * The sync key from the passphrase. Same bounds as the desktop, so a hostile
 * server can't make this eat the phone's memory. Takes seconds on a phone:
 * `onProgress` reports 0 to 1.
 */
export async function unwrapSyncKey(passphrase: string, wrapped: string, kdf: Kdf, onProgress?: (p: number) => void): Promise<Uint8Array> {
  if (kdf.alg !== 'argon2id') throw new Error(`Unsupported key derivation: ${kdf.alg}`)
  if (!(kdf.m >= 8 && kdf.m <= 262_144) || !(kdf.t >= 1 && kdf.t <= 10) || !(kdf.p >= 1 && kdf.p <= 8)) {
    throw new Error('The server sent unusable key-derivation parameters.')
  }
  const kek = await argon2idAsync(utf8(passphrase), fromB64u(kdf.salt), { m: kdf.m, t: kdf.t, p: kdf.p, dkLen: 32, asyncTick: 20, onProgress })
  let key: Uint8Array
  try {
    key = xOpen(kek, wrapped, 'stroke-sync-key-v1')
  } catch {
    throw new Error("That passphrase doesn't unlock sync.")
  }
  if (key.length !== 32) throw new Error('The sync key has the wrong length.')
  return key
}
