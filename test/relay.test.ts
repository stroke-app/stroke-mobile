import { afterEach, beforeEach, expect, test } from 'bun:test'

import { setAppActive } from '../src/api/lifecycle'
import { BREAKER_THRESHOLD, hostHealth, MAX_IN_FLIGHT, relayCall, relayOnline, resetRelayState, type RelayTarget } from '../src/api/relay'
import { toB64u } from '../src/crypto/bytes'
import { relayOpen, relaySeal } from '../src/crypto/seal'

const keyBytes = Uint8Array.from({ length: 32 }, (_, i) => i + 1)
const host: RelayTarget = { origin: 'https://stroke.click', room: 'r'.repeat(22), key: toB64u(keyBytes), name: 'box', kind: 'server' }
const realFetch = globalThis.fetch

type Handler = (path: string, body: unknown, url: string) => Promise<Response> | Response
let handler: Handler
let calls: string[] = []
let inFlight = 0
let maxInFlight = 0

beforeEach(() => {
  resetRelayState()
  setAppActive(true)
  calls = []
  inFlight = 0
  maxInFlight = 0
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (url.endsWith('/status')) {
      calls.push('status')
      return handler('/status', null, url)
    }
    const req = relayOpen<{ path: string; body: unknown }>(keyBytes, JSON.parse(String(init.body)))
    calls.push(req.path)
    inFlight++
    maxInFlight = Math.max(maxInFlight, inFlight)
    try {
      return await new Promise<Response>((resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')))
        Promise.resolve(handler(req.path, req.body, url)).then(resolve, reject)
      })
    } finally {
      inFlight--
    }
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
})

const ok = (data: unknown) => new Response(JSON.stringify(relaySeal(keyBytes, { status: 200, data })), { status: 200 })
const hostError = (status: number, error: string) => new Response(JSON.stringify(relaySeal(keyBytes, { status, error })), { status: 200 })
const asleep = () => new Response(JSON.stringify({ offline: true }), { status: 503 })

test('a read survives two network blips; /query is never retried', async () => {
  let n = 0
  handler = () => (++n <= 2 ? Promise.reject(new Error('net')) : ok([1]))
  expect(await relayCall(host, '/tables', {})).toEqual([1])
  expect(calls).toEqual(['/tables', '/tables', '/tables'])
  calls = []
  n = 0
  await expect(relayCall(host, '/query', { sql: 'select 1' })).rejects.toThrow("Can't reach")
  expect(calls).toEqual(['/query'])
})

test('the host refusing (read-only) is passed on as its message and not retried', async () => {
  handler = () => hostError(400, 'This shared studio is read-only: run SELECT.')
  await expect(relayCall(host, '/rows', {})).rejects.toThrow('read-only')
  expect(calls.length).toBe(1)
  expect(hostHealth(host.room)).toBe('ok')
})

test('asleep says what to do for the kind of host', async () => {
  handler = () => asleep()
  await expect(relayCall(host, '/info')).rejects.toThrow('Start strokedb pair')
  await expect(relayCall({ ...host, kind: 'desktop' }, '/info')).rejects.toThrow('Open Stroke on box')
})

test(`the breaker opens after ${BREAKER_THRESHOLD} failures, fails fast, and closes when /status says online`, async () => {
  handler = (p) => (p === '/status' ? new Response('{"online":false}') : asleep())
  for (let i = 0; i < BREAKER_THRESHOLD; i++) await expect(relayCall(host, '/info')).rejects.toThrow('asleep')
  expect(hostHealth(host.room)).toBe('asleep')
  calls = []
  await expect(relayCall(host, '/info')).rejects.toThrow('asleep')
  expect(calls).toEqual([]) // failed fast, nothing sent
  handler = (p) => (p === '/status' ? new Response('{"online":true}') : ok({ pair: 1 }))
  expect(await relayOnline(host)).toBe(true)
  expect(hostHealth(host.room)).toBe('ok')
  expect(await relayCall(host, '/info')).toEqual({ pair: 1 })
})

test(`at most ${MAX_IN_FLIGHT} calls in flight per host; the rest wait their turn`, async () => {
  handler = () => new Promise((r) => setTimeout(() => r(ok(1)), 20))
  const results = await Promise.all(Array.from({ length: 12 }, () => relayCall(host, '/columns')))
  expect(results.length).toBe(12)
  expect(maxInFlight).toBe(MAX_IN_FLIGHT)
})

test('a superseded call is cancelled, queued or in flight', async () => {
  handler = () => new Promise((r) => setTimeout(() => r(ok(1)), 50))
  const ctl = new AbortController()
  const p = Promise.all(Array.from({ length: 6 }, () => relayCall(host, '/rows', {}, { signal: ctl.signal })))
  setTimeout(() => ctl.abort(), 5)
  await expect(p).rejects.toThrow('Cancelled')
  // The gate is free again afterwards.
  handler = () => ok(2)
  expect(await relayCall(host, '/rows')).toBe(2)
})

test('going to the background aborts calls in flight', async () => {
  handler = () => new Promise((r) => setTimeout(() => r(ok(1)), 200))
  const p = relayCall(host, '/rows')
  setTimeout(() => setAppActive(false), 5)
  await expect(p).rejects.toThrow('Cancelled')
  setAppActive(true)
  handler = () => ok(3)
  expect(await relayCall(host, '/rows')).toBe(3)
})
