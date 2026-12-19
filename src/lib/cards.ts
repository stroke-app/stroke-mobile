import type { Cell } from '../api/types'
import { cellKind, cellPreview, type CellKind } from './format'

/** Columns shown on a row card; the row screen has them all. */
export const PREVIEW_COLUMNS = 4

export type Line = { readonly name: string; readonly value: string; readonly kind: CellKind }
export type RowCard = { readonly index: number; readonly title: string; readonly titleKind: CellKind; readonly lines: readonly Line[] }

/**
 * Which columns a card shows, as indexes: the chosen ones in table order, or
 * the first few after the title. Names no longer in the table are skipped.
 */
export function previewIndexes(columns: readonly string[], titleIndex: number, shown: readonly string[] | null): number[] {
  const out: number[] = []
  if (shown !== null) {
    const want = new Set(shown)
    columns.forEach((c, i) => {
      if (i !== titleIndex && want.has(c)) out.push(i)
    })
    return out
  }
  for (let c = 0; c < columns.length && out.length < PREVIEW_COLUMNS; c++) if (c !== titleIndex) out.push(c)
  return out
}

/** Card text for one row: work done once per row, when its page lands or the shown columns change. */
export function toCard(index: number, row: readonly Cell[], columns: readonly string[], titleIndex: number, preview: readonly number[]): RowCard {
  const title = row[titleIndex] ?? null
  const lines: Line[] = []
  for (const c of preview) {
    const v = row[c] ?? null
    lines.push({ name: columns[c], value: cellPreview(v, 80), kind: cellKind(v) })
  }
  return { index, title: cellPreview(title, 80), titleKind: cellKind(title), lines }
}
