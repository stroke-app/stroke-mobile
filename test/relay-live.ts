// Live check of the phone's relay client against stroke.click and a real
// `strokedb pair` host. Not part of `bun test` (it needs the network):
//
//   bun run test/relay-live.ts [path to stroke/cli/bin/strokedb.js]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Database } from 'bun:sqlite'

import { relayCall, relayOnline, type RelayTarget } from '../src/api/relay'
type HostInfo = { pair: number; readonly: boolean; hostName: string }
type Connection = { id: string; engine: string }
type QueryResult = { rows: unknown[][] }
import { hostApi } from '../src/api/client'
import { toCard } from '../src/lib/cards'
import { parseLink } from '../src/lib/links'

const cli = process.argv[2] ?? path.join(os.homedir(), 'stroke/cli/bin/strokedb.js')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stroke-relay-live-'))
const file = path.join(dir, 'shop.db')
const db = new Database(file)
db.run('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, total REAL)')
const ins = db.prepare('INSERT INTO orders VALUES (?, ?, ?)')
db.transaction(() => {
  for (let i = 1; i <= 10_000; i++) ins.run(i, `customer-${i % 97}`, i * 1.5)
})()
db.close()

let fails = 0
const ok = (c: boolean, label: string, extra = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${label}${extra ? `  (${extra})` : ''}`)
  if (!c) fails++
}

const child = spawn(process.execPath.includes('bun') ? 'node' : process.execPath, [cli, 'pair', file, '--name', 'live-box', '--no-qr', '--json'], {
  env: { ...process.env, XDG_CONFIG_HOME: path.join(dir, 'cfg') },
  stdio: ['ignore', 'pipe', 'pipe'],
})
const link = await new Promise<string>((resolve, reject) => {
  let out = ''
  let found: string | null = null
  const t = setTimeout(() => reject(new Error(`host did not start: ${out}`)), 30_000)
  child.stdout.on('data', (d) => {
    out += d
    for (const line of String(d).split('\n')) {
      if (line.startsWith('{"pair"')) found = JSON.parse(line).pair
      if (line.includes('Phones: online') && found !== null) {
        clearTimeout(t)
        resolve(found)
      }
    }
  })
  child.stderr.on('data', (d) => (out += d))
})

try {
  const parsed = parseLink(link)
  ok(parsed?.type === 'pair', 'the printed link parses as a pair link', link.slice(0, 40))
  if (parsed?.type !== 'pair') throw new Error('no pair link')
  const host: RelayTarget = { origin: parsed.origin, room: parsed.room, key: parsed.key, name: parsed.name }
  ok(await relayOnline(host), 'status says online')

  const time = async <T>(fn: () => Promise<T>) => {
    const t = performance.now()
    const v = await fn()
    return [v, Math.round(performance.now() - t)] as const
  }
  const [info, infoMs] = await time(() => relayCall<HostInfo>(host, '/info'))
  ok(info.pair === 1 && info.readonly && info.hostName === 'live-box', '/info', `${infoMs} ms`)
  const conns = await relayCall<Connection[]>(host, '/connections')
  ok(conns.length === 1 && conns[0].engine === 'sqlite', '/connections')
  const connection = conns[0].id
  const tables = await relayCall<{ name: string }[]>(host, '/tables', { connection })
  ok(tables.some((t) => t.name === 'orders'), '/tables')
  const times: number[] = []
  for (let page = 0; page < 20; page++) {
    const [r, ms] = await time(() =>
      relayCall<{ rows: unknown[][]; total: number }>(host, '/rows', { connection, schema: 'main', table: 'orders', limit: 50, offset: page * 50, sort: { column: 'id', dir: 'asc' } }),
    )
    times.push(ms)
    if (r.rows[0]?.[0] !== page * 50 + 1 || r.total !== 10_000) ok(false, `page ${page}`)
  }
  times.sort((a, b) => a - b)
  ok(true, '20 pages of 50 rows', `p50 ${times[10]} ms, p95 ${times[18]} ms, max ${times[19]} ms`)

  // What the Rows screen does to reach its 5,000-row cap: 100 pages through
  // hostApi (gate, retries), each page turned into cards as it lands.
  const api = hostApi(host)
  let cardMs = 0
  let cards = 0
  const [, capMs] = await time(async () => {
    for (let offset = 0; offset < 5000; offset += 50) {
      const page = await api.rows({ connection, schema: 'main', table: 'orders', offset, limit: 50, where: 'total > 0', sort: { column: 'id', dir: 'desc' } })
      const t = performance.now()
      for (let i = 0; i < page.rows.length; i++) toCard(offset + i, page.rows[i], page.columns, 0)
      cardMs += performance.now() - t
      cards += page.rows.length
    }
  })
  ok(cards === 5000, 'Rows screen path to the 5,000-row cap', `${capMs} ms for 100 pages, ${(capMs / 100).toFixed(0)} ms a page, cards ${cardMs.toFixed(1)} ms in all`)
  const [burst, burstMs] = await time(() => Promise.all(Array.from({ length: 12 }, (_, i) => api.rows({ connection, schema: 'main', table: 'orders', offset: i * 50, limit: 50 }))))
  ok(burst.every((p) => p.rows.length === 50), '12 pages at once through the 4-call gate', `${burstMs} ms`)
  const [q, qMs] = await time(() => relayCall<QueryResult>(host, '/query', { connection, sql: 'SELECT COUNT(*) AS n FROM orders WHERE total > 100' }))
  ok(q.rows[0][0] === 9934, 'SELECT through /query', `${qMs} ms`)
  try {
    await relayCall(host, '/query', { connection, sql: 'DELETE FROM orders' })
    ok(false, 'DELETE is refused')
  } catch (e) {
    ok(e instanceof Error && /read-only|read only|not allowed/i.test(e.message), 'DELETE is refused', (e as Error).message.slice(0, 60))
  }
  const wrongKey = { ...host, key: 'A'.repeat(43) }
  try {
    await relayCall(wrongKey, '/info')
    ok(false, 'a wrong key fails')
  } catch (e) {
    ok(true, 'a wrong key fails', (e as Error).message.slice(0, 60))
  }
  child.kill()
  await new Promise((r) => setTimeout(r, 2000))
  try {
    await relayCall(host, '/info')
    ok(false, 'a stopped host reads as asleep')
  } catch (e) {
    ok((e as { asleep?: boolean }).asleep === true, 'a stopped host reads as asleep', (e as Error).message.slice(0, 50))
  }
  ok(!(await relayOnline(host)), 'status says offline')
} finally {
  child.kill()
  fs.rmSync(dir, { recursive: true, force: true })
}
console.log(fails === 0 ? 'ALL PASS' : `${fails} FAILED`)
process.exit(fails === 0 ? 0 : 1)
