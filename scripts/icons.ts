// Writes src/assets/icons/*.svg from Lucide (the icon set Stroke's desktop app
// uses). Every shape becomes one <path>, which both the iOS asset catalog and
// Android's VectorDrawable conversion take. Icons are black and tinted in the
// app with style.tintColor.
//
//   node scripts/icons.ts [path to @lucide/svelte/dist/icons]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const ICONS = [
  'database', 'table-2', 'eye', 'layers', 'search', 'settings', 'chevron-right', 'chevron-down',
  'check', 'laptop', 'wifi-off', 'refresh-cw', 'arrow-up-down', 'arrow-up', 'arrow-down', 'x',
  'key-round', 'circle-alert', 'unplug', 'smartphone', 'log-out', 'hash', 'file-text', 'server',
  'scan-line', 'play', 'square-terminal', 'lock-keyhole', 'trash-2', 'user-round', 'log-in',
  'eye-off', 'copy', 'history', 'circle-check',
]

const source = process.argv[2] ?? join(import.meta.dirname, '../../stroke/node_modules/@lucide/svelte/dist/icons')
const out = new URL('../src/assets/icons/', import.meta.url).pathname
mkdirSync(out, { recursive: true })

type Attrs = Record<string, string>
const n = (a: Attrs, k: string) => Number(a[k] ?? 0)

function toPath([tag, a]: [string, Attrs]): string {
  switch (tag) {
    case 'path': return a.d
    case 'line': return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`
    case 'polyline': return `M${a.points.trim().replace(/\s+/g, ' ')}`
    case 'polygon': return `M${a.points.trim().replace(/\s+/g, ' ')}Z`
    case 'circle': return ellipse(n(a, 'cx'), n(a, 'cy'), n(a, 'r'), n(a, 'r'))
    case 'ellipse': return ellipse(n(a, 'cx'), n(a, 'cy'), n(a, 'rx'), n(a, 'ry'))
    case 'rect': {
      const [x, y, w, h] = [n(a, 'x'), n(a, 'y'), n(a, 'width'), n(a, 'height')]
      const rx = Math.min(Number(a.rx ?? a.ry ?? 0), w / 2), ry = Math.min(Number(a.ry ?? a.rx ?? 0), h / 2)
      if (!rx) return `M${x} ${y}h${w}v${h}h${-w}Z`
      return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${-(w - 2 * rx)}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${-(h - 2 * ry)}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`
    }
    default: throw new Error(`Unsupported shape <${tag}>`)
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
}

for (const name of ICONS) {
  const svelte = readFileSync(join(source, `${name}.svelte`), 'utf8')
  const match = svelte.match(/const iconNode = (\[.*?\]);\n/s)
  if (!match) throw new Error(`No iconNode in ${name}`)
  const nodes = JSON.parse(match[1]) as [string, Attrs][]
  const d = nodes.map(toPath).join(' ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`
  writeFileSync(join(out, `${name}.svg`), svg)
}
console.log(`Wrote ${ICONS.length} icons to ${out}`)
