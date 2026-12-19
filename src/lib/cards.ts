import type { Cell } from '../api/types'
import { cellKind, cellPreview, type CellKind } from './format'

/** Columns shown on a row card; the row screen has them all. */
export const PREVIEW_COLUMNS = 4

export type Line = { readonly name: string; readonly value: string; readonly kind: CellKind }
export type RowCard = { readonly index: number; readonly title: string; readonly titleKind: CellKind; readonly lines: readonly Line[] }

/** Card text for one row: work done once per row, when its page lands. */
export function toCard(index: number, row: readonly Cell[], columns: readonly string[], titleIndex: number): RowCard {
  const title = row[titleIndex] ?? null
  const lines: Line[] = []
  for (let c = 0; c < columns.length && lines.length < PREVIEW_COLUMNS; c++) {
    if (c === titleIndex) continue
    const v = row[c] ?? null
    lines.push({ name: columns[c], value: cellPreview(v, 80), kind: cellKind(v) })
  }
  return { index, title: cellPreview(title, 80), titleKind: cellKind(title), lines }
}
