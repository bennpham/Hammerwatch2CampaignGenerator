/**
 * The cliff rim round raised land, and the invisible fence beyond it.
 * Ported from the AE generator (`world/coast.ts`).
 *
 * HW2's cliff sets (`doodads/cliffs/<set>/`) are edge pieces for raised
 * ground. Every set's units include the same `.inc` geometry
 * (outdoor-levels.md, Cliff pieces), drawn up from an anchor at the bottom-left:
 *
 * - `s_16`/`s_32`, `se`, `sw`: a 16-px lip over the last land row and a 32-px
 *   face hanging two rows below it; collision 40 px up from the anchor. So the
 *   anchor is three rows below the land cell's top.
 * - `n_16`/`n_32`, `ne`, `nw`: a 16-px lip over the first land row; collision
 *   its top 8 px. Anchor one row below the cell's top.
 * - `e_16`/`e_32`, `w_16`/`w_32`: a 16-px-wide lip down the edge column;
 *   collision its outer 8 px. `_32` spans two rows, anchored at the lower one's
 *   bottom.
 * - `*_i`: an inner corner, a lip in the one land cell whose only low
 *   neighbour is diagonal; collision a triangle in that corner.
 *
 * So each piece sits ON the land cell at the edge, and only the outer half of
 * that cell (more for a south face) is blocked. Straight runs pair up into
 * the 32-px pieces. `island.ts` cleans the mask until every edge cell has a
 * piece here, and leaves room under every south face.
 *
 * Water blocks nothing (outdoor-levels.md), so the low ground is fenced as
 * well: solid, invisible `:Physics_Rectangle`s, one per horizontal run of
 * fence cells. They let shots through, as the stock fences do.
 *
 * Pure: no RNG.
 */

export type CoastPiece = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'ne_i' | 'nw_i' | 'se_i' | 'sw_i'

export type IsLand = (x: number, y: number) => boolean

/**
 * The piece a land cell takes: a `CoastPiece` on the edge, `'inland'` with no
 * low ground round it, or null when no piece fits (low ground on two opposite
 * sides, or on more than one diagonal only). `island.ts` removes such a cell.
 */
export function coastPiece(isLand: IsLand, x: number, y: number): CoastPiece | 'inland' | null {
  const n = !isLand(x, y - 1)
  const s = !isLand(x, y + 1)
  const e = !isLand(x + 1, y)
  const w = !isLand(x - 1, y)
  if ((n && s) || (e && w)) return null
  if (s && e) return 'se'
  if (s && w) return 'sw'
  if (n && e) return 'ne'
  if (n && w) return 'nw'
  if (s) return 's'
  if (n) return 'n'
  if (e) return 'e'
  if (w) return 'w'
  const diagonals = [
    !isLand(x + 1, y + 1) ? 'se_i' : null,
    !isLand(x - 1, y + 1) ? 'sw_i' : null,
    !isLand(x + 1, y - 1) ? 'ne_i' : null,
    !isLand(x - 1, y - 1) ? 'nw_i' : null
  ].filter((p): p is CoastPiece => p !== null)
  if (diagonals.length === 0) return 'inland'
  return diagonals.length === 1 ? diagonals[0] : null
}

/** A cliff unit to emit, in pixels. `cell` is the land cell it sits on. */
export interface CoastUnit {
  path: string
  piece: string
  x: number
  y: number
  cell: { x: number; y: number }
}

/**
 * Rows below the land cell's top at which each piece is anchored. The south
 * faces hang two rows below their lip, and the south inner corners are
 * anchored with them (AE boot checklist #96); a `_32` side piece spans two rows.
 */
const ANCHOR_ROWS: Readonly<Record<string, number>> = {
  n_16: 1,
  n_32: 1,
  s_16: 3,
  s_32: 3,
  e_16: 1,
  e_32: 2,
  w_16: 1,
  w_32: 2,
  ne: 1,
  nw: 1,
  se: 3,
  sw: 3,
  ne_i: 1,
  nw_i: 1,
  se_i: 3,
  sw_i: 3
}

function anchorRows(piece: string): number {
  return ANCHOR_ROWS[piece] ?? 1
}

/** Where the piece for `cell` is anchored, in pixels. */
export function pieceAnchor(piece: string, cell: { x: number; y: number }): { x: number; y: number } {
  return { x: cell.x * 16, y: (cell.y + anchorRows(piece)) * 16 }
}

/**
 * Every cliff piece for the land of a `width`×`height` grid, from the `set`
 * folder. `rim(x, y)` says which land cells carry a piece (default all); a
 * beach's cells don't. Horizontal runs of `s`/`n` and vertical runs of `e`/`w`
 * pair into `_32` pieces left to right and top to bottom; an odd cell out
 * takes the `_16`.
 */
export function coastUnits(set: string, width: number, height: number, isLand: IsLand, rim: IsLand = () => true): CoastUnit[] {
  const kind: Array<CoastPiece | 'inland' | null> = new Array(width * height).fill('inland')
  const drawn = (x: number, y: number) => isLand(x, y) && rim(x, y)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (drawn(x, y)) kind[y * width + x] = coastPiece(isLand, x, y)
  }
  const out: CoastUnit[] = []
  const done = new Uint8Array(width * height)
  const emit = (piece: string, x: number, y: number) => {
    const at = pieceAnchor(piece, { x, y })
    out.push({ path: `doodads/cliffs/${set}/${piece}.unit`, piece, x: at.x, y: at.y, cell: { x, y } })
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (!drawn(x, y) || done[i] === 1) continue
      const k = kind[i]
      if (k === 'inland' || k === null) continue
      done[i] = 1
      if (k === 's' || k === 'n') {
        const pair = x + 1 < width && drawn(x + 1, y) && kind[i + 1] === k && done[i + 1] === 0
        if (pair) done[i + 1] = 1
        emit(`${k}_${pair ? 32 : 16}`, x, y)
      } else if (k === 'e' || k === 'w') {
        const pair = y + 1 < height && drawn(x, y + 1) && kind[i + width] === k && done[i + width] === 0
        if (pair) done[i + width] = 1
        emit(`${k}_${pair ? 32 : 16}`, x, y)
      } else {
        emit(k, x, y)
      }
    }
  }
  return out
}

/** The piece names `coastUnits` can emit: every set must ship all of them. */
export const COAST_PIECE_NAMES: readonly string[] = [
  'n_16',
  'n_32',
  's_16',
  's_32',
  'e_16',
  'e_32',
  'w_16',
  'w_32',
  'ne',
  'nw',
  'se',
  'sw',
  'ne_i',
  'nw_i',
  'se_i',
  'sw_i'
]

/** The HW2 cliff sets (AE's `granite2` doesn't exist in HW2). */
export const CLIFF_SETS = ['basalt', 'granite', 'silt'] as const
export type CliffSet = (typeof CLIFF_SETS)[number]

/** A solid fence rectangle, centred, in pixels. */
export interface FenceRect {
  x: number
  y: number
  w: number
  h: number
}

/** One solid rectangle per horizontal run of `isFence` cells, centred on the run. */
export function fenceRuns(width: number, height: number, isFence: IsLand): FenceRect[] {
  const out: FenceRect[] = []
  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      if (!isFence(x, y)) {
        x++
        continue
      }
      let end = x
      while (end < width && isFence(end, y)) end++
      const w = (end - x) * 16
      out.push({ x: x * 16 + w / 2, y: y * 16 + 8, w, h: 16 })
      x = end
    }
  }
  return out
}
