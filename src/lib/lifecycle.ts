import { AppLifecycle, SecureRandom } from 'app-strokekit'

import { setAppActive } from '../api/lifecycle'
import { setRandomSource } from '../crypto/bytes'

let started = false

/**
 * Wire the platform into the app once, before the first render: secure random
 * bytes for the ciphers (Hermes has no crypto.getRandomValues), and the
 * foreground signal that pauses network work in the background.
 */
export function startPlatform(): void {
  if (started) return
  started = true
  const random = (n: number) => new Uint8Array(SecureRandom.bytes(n))
  setRandomSource(random)
  const g = globalThis as { crypto?: { getRandomValues?: <T extends ArrayBufferView>(a: T) => T } }
  if (typeof g.crypto?.getRandomValues !== 'function') {
    // For any library that asks the standard way.
    g.crypto = {
      ...g.crypto,
      getRandomValues: <T extends ArrayBufferView>(a: T): T => {
        new Uint8Array(a.buffer, a.byteOffset, a.byteLength).set(random(a.byteLength))
        return a
      },
    }
  }
  setAppActive(AppLifecycle.isActive)
  AppLifecycle.addListener((active) => setAppActive(active))
}
