/**
 * The two QR codes the phone scans, both on stroke.click with everything that
 * matters after the #, which browsers never send to a server:
 *
 * - Pair:  https://stroke.click/pair#v=1&host=<id>&room=<room>&key=<key>&name=<name>
 *          from `strokedb pair` or Stroke's Phone access panel.
 * - Link:  https://stroke.click/link#c=<code>[&t=<key>]
 *          signs this phone in; `t` unlocks the desktop's sealed sync key.
 */

export interface PairLink {
  readonly type: 'pair'
  readonly origin: string
  readonly hostId: string
  readonly room: string
  readonly key: string
  readonly name: string
}

export interface SignInLink {
  readonly type: 'link'
  readonly origin: string
  readonly code: string
  readonly transferKey: string | null
}

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/
/** stroke.click, or a local stroke-web for testing. */
const ORIGIN = /^https:\/\/([a-z0-9-]+\.)*stroke\.click$|^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/

export function parseLink(text: string): PairLink | SignInLink | null {
  const trimmed = text.trim()
  const m = trimmed.match(/^(https?:\/\/[^/#?]+)\/(pair|link)\/?#(.*)$/)
  if (m === null || !ORIGIN.test(m[1])) return null
  const q = new Map<string, string>()
  for (const part of m[3].split('&')) {
    const i = part.indexOf('=')
    if (i <= 0) continue
    try {
      q.set(decodeURIComponent(part.slice(0, i)), decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' ')))
    } catch {
      return null
    }
  }
  if (m[2] === 'pair') {
    const hostId = q.get('host') ?? ''
    const room = q.get('room') ?? ''
    const key = q.get('key') ?? ''
    if (q.get('v') !== '1' || !TOKEN.test(hostId) || !TOKEN.test(room) || !TOKEN.test(key)) return null
    const name = (q.get('name') ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80) || 'Stroke host'
    return { type: 'pair', origin: m[1], hostId, room, key, name }
  }
  const code = q.get('c') ?? ''
  const t = q.get('t') ?? null
  if (!TOKEN.test(code) || (t !== null && !TOKEN.test(t))) return null
  return { type: 'link', origin: m[1], code, transferKey: t }
}
