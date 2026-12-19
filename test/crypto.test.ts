import { expect, test } from 'bun:test'

import { fromB64u, fromUtf8, toB64u, utf8 } from '../src/crypto/bytes'
import { openHandOver, openRecord, relayOpen, relaySeal, sealRecord, unwrapSyncKey } from '../src/crypto/seal'

// Produced by Stroke's Rust (src-tauri/src/pair.rs seal_host, seal_hand_over;
// sync.rs derive_kek, wrap_key_with_nonce) for these inputs.
const V = {
  syncKey: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8',
  t: 'yMfGxcTDwsHAv769vLu6ubi3trW0s7KxsK-urayrqqk',
  hostId: 'hostAAAAbbbb1234',
  host: 'QLNaqQ0rVcXktSyH-nSZnyFMqKMdAY1fOHDjjslFfavinn-ISFR6wyEGjurCuweqv6RlH-63y_4T_2_KUZ_R5Zqdy7ZQ_PTDNfyDVw82FposANOCjSldg8S7Yc1BQtiqZIMZxvByfq6GlDGBcvp3x4IgruYQ2HDZrV-GaPDKbkHuxzPebEbHME98jcV82rzgSsFqmYm50mbgE2mGVxyFTK7cByB6iuEJ',
  handOver: 'fI0g7Ugoz1RJxYpvBEuClQ0pG4UiUIFMTOQOXzDu98ORZcI-2bOvO-Vyf2WdAEGUGvcC8lOjs2OAHykEeBd8Gp2mNF2YaPKxYuIBQ80EcjYaMiVFpqcSk5Wg447TqHifLF-2pCXFmJQ6h-CR-Qe_ncOoIGZFRtfQ4G-IV_5G',
  passphrase: 'correct horse battery',
  salt: 'CQkJCQkJCQkJCQkJCQkJCQ',
  wrapped: 'BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFsLwHOqqAX0Pda04F39PYTpUOPRkOBy_eQ1IFQXxCAlfH5cLO2cNaA1eMgbV7UP1Z',
}

test('base64url and UTF-8 round trip like Buffer does', () => {
  for (const n of [0, 1, 2, 3, 31, 32, 33, 100]) {
    const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255)
    expect(toB64u(b)).toBe(Buffer.from(b).toString('base64url'))
    expect(Buffer.from(fromB64u(toB64u(b))).equals(Buffer.from(b))).toBe(true)
  }
  for (const s of ['', 'abc', 'é', '日本語', '😀 emoji', 'x'.repeat(1000)]) {
    expect(Buffer.from(utf8(s)).equals(Buffer.from(s, 'utf8'))).toBe(true)
    expect(fromUtf8(utf8(s))).toBe(s)
  }
  expect(() => fromB64u('a!b')).toThrow()
})

test('opens a host record the desktop sealed with the sync key', () => {
  const key = fromB64u(V.syncKey)
  const host = openRecord<{ v: number; kind: string; name: string; room: string; key: string }>(key, 'host', V.hostId, V.host)
  expect(host).toEqual({ v: 1, kind: 'desktop', name: 'Laptop é', room: 'roomRRRRRRRRRRRRRRRRRR', key: 'keyKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK' })
  expect(() => openRecord(key, 'host', 'someOtherHostId1', V.host)).toThrow()
  // And the other way: what the phone seals, the same function opens.
  const mine = sealRecord(key, 'host', 'abcdefgh12345678', { v: 1, kind: 'server', name: 'db', room: 'r', key: 'k' })
  expect(openRecord<{ name: string }>(key, 'host', 'abcdefgh12345678', mine).name).toBe('db')
})

test('opens the desktop hand-over with the QR key', () => {
  const h = openHandOver(fromB64u(V.t), V.handOver)
  expect(h.syncKey).toBe(V.syncKey)
  expect(h.wrapped).toBe('wrappedXYZ')
  expect(() => openHandOver(fromB64u(V.syncKey), V.handOver)).toThrow()
})

test('unwraps the sync key with the passphrase (Argon2id, 64 MiB, t=3)', async () => {
  const kdf = { alg: 'argon2id', salt: V.salt, m: 65536, t: 3, p: 1 }
  const t0 = performance.now()
  let last = 0
  const key = await unwrapSyncKey(V.passphrase, V.wrapped, kdf, (p) => (last = p))
  console.log(`argon2id unwrap: ${Math.round(performance.now() - t0)} ms`)
  expect(toB64u(key)).toBe(V.syncKey)
  expect(last).toBeGreaterThan(0.9)
  await expect(unwrapSyncKey('wrong passphrase', V.wrapped, kdf)).rejects.toThrow("doesn't unlock")
  await expect(unwrapSyncKey(V.passphrase, V.wrapped, { ...kdf, m: 4_000_000 })).rejects.toThrow('unusable')
}, 60_000)

test('relay sealing matches WebCrypto AES-GCM both ways', async () => {
  const raw = Uint8Array.from({ length: 32 }, (_, i) => i)
  const wc = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
  const s = relaySeal(raw, { path: '/info', body: { é: 1 } })
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64u(s.iv) }, wc, fromB64u(s.ct))
  expect(JSON.parse(Buffer.from(pt).toString())).toEqual({ path: '/info', body: { é: 1 } })
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wc, utf8('{"status":200,"data":[1]}')))
  expect(relayOpen<{ status: number }>(raw, { iv: toB64u(iv), ct: toB64u(ct) }).status).toBe(200)
})
