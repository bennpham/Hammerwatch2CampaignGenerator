import type { Hw2TileCell } from './model'

/**
 * Hammerwatch 2 tile layers. Ported unchanged from the AE generator (`ae/tiles.ts`):
 * the engine is shared. [VERIFIED] against HW2 stock chunks (`7e7e04` is a full
 * 32-px chunk, superbia_passage_1 `aa04f404f404f401fe018a` sums to 256).
 *
 * A level's floor is a list of 512-px cells. A cell's `pos` is its CENTRE, so
 * it covers `pos - 256 .. pos + 256`, and must be a multiple of 512 — the game floors
 * any other `pos` onto that grid, shifting the whole cell. Each cell holds one
 * dataset per tileset; a dataset is a presence grid of `(512 / size)²` tiles,
 * `size` coming from the `.tileset` file. The game picks tile variants and borders
 * itself, so the grid only says WHERE a tileset is painted.
 *
 * `data-rle` stores that grid row by row as signed bytes: `n > 0` is a run of
 * `n` painted tiles, `n < 0` a run of `-n` empty ones, capped at 126 either way
 * (`0x7e` / `0x82`). [VERIFIED] decoding every chunk of Castle level_1 sums to
 * exactly `(512/size)²`.
 */

export const CELL = 512
const HALF = CELL / 2
const MAX_RUN = 126

export function decodeRle(hex: string, side: number): boolean[] {
  const out: boolean[] = []
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const b = Number.parseInt(hex.slice(i, i + 2), 16)
    const n = b >= 128 ? b - 256 : b
    for (let k = 0; k < Math.abs(n); k++) out.push(n > 0)
  }
  const total = side * side
  while (out.length < total) out.push(false)
  return out.slice(0, total)
}

/** Sum of run lengths — what a well-formed dataset's grid size must equal. */
export function rleLength(hex: string): number {
  let total = 0
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const b = Number.parseInt(hex.slice(i, i + 2), 16)
    total += Math.abs(b >= 128 ? b - 256 : b)
  }
  return total
}

export function encodeRle(grid: boolean[]): string {
  let out = ''
  let i = 0
  while (i < grid.length) {
    const v = grid[i]
    let j = i
    while (j < grid.length && grid[j] === v && j - i < MAX_RUN) j++
    const n = j - i
    const byte = v ? n : 256 - n
    out += byte.toString(16).padStart(2, '0')
    i = j
  }
  return out
}

/** One number per tile (faster than a string per tile); any level's coordinates fit. */
const SPAN = 2 ** 21
const keyOf = (x: number, y: number): number => (y + SPAN / 2) * SPAN + x + SPAN / 2
const xOf = (key: number): number => (key % SPAN) - SPAN / 2
const yOf = (key: number): number => Math.floor(key / SPAN) - SPAN / 2

/** (left, up, right, down) growth in 16-px tiles */
export type Grow = [number, number, number, number]

/**
 * Collects painted tiles per tileset and emits cells.
 *
 * Input is always in 16-px tiles (the generator's grid, origin at pixel
 * 0,0). A finer tileset gets every sub-tile; a coarser one is painted where at
 * least half of it is covered — or, when `grow` is given, wherever it touches
 * at all, since a grown bottom layer only has to reach under the walls.
 */
export class TileLayers {
  private layers = new Map<string, Set<number>>()
  private order: string[] = []

  constructor(private sizeOf: (tileset: string) => number) {}

  /**
   * `except`: tiles kept clear even after growing (another tileset's, on a
   * lower layer, that this one would hide). A coarser tile is then skipped
   * where at least half of it is excepted.
   */
  paint16(tileset: string, tiles: Iterable<[number, number]>, grow?: Grow, except?: (x: number, y: number) => boolean): void {
    let cells: Array<[number, number]> = [...tiles]
    if (grow !== undefined) {
      const [l, u, r, d] = grow
      const seen = new Set<number>()
      const grown: Array<[number, number]> = []
      for (const [x, y] of cells) {
        for (let dx = -l; dx <= r; dx++) {
          for (let dy = -u; dy <= d; dy++) {
            const k = keyOf(x + dx, y + dy)
            if (seen.has(k)) continue
            seen.add(k)
            grown.push([x + dx, y + dy])
          }
        }
      }
      cells = grown
    }
    if (except !== undefined) cells = cells.filter(([x, y]) => !except(x, y))

    const s = this.sizeOf(tileset)
    let layer = this.layers.get(tileset)
    if (layer === undefined) {
      layer = new Set()
      this.layers.set(tileset, layer)
      this.order.push(tileset)
    }
    if (s <= 16) {
      const k = 16 / s
      for (const [tx, ty] of cells) {
        for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) layer.add(keyOf(tx * k + a, ty * k + b))
      }
    } else {
      const k = s / 16
      const need = grow !== undefined ? 1 : Math.floor((k * k + 1) / 2)
      const counts = new Map<number, number>()
      for (const [tx, ty] of cells) {
        const key = keyOf(Math.floor(tx / k), Math.floor(ty / k))
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
      for (const [key, c] of counts) {
        if (c < need) continue
        if (except !== undefined) {
          const [cx, cy] = [xOf(key), yOf(key)]
          let out = 0
          for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (except(cx * k + a, cy * k + b)) out++
          if (out * 2 >= k * k) continue
        }
        layer.add(key)
      }
    }
  }

  /** Cells in paint order per cell; sorted by row then column. */
  cells(): Hw2TileCell[] {
    const out = new Map<number, Hw2TileCell>()
    for (const ts of this.order) {
      const s = this.sizeOf(ts)
      const side = CELL / s
      const byCell = new Map<number, boolean[]>()
      for (const key of this.layers.get(ts)!) {
        const tx = xOf(key)
        const ty = yOf(key)
        const cx = Math.floor((tx * s + HALF) / CELL)
        const cy = Math.floor((ty * s + HALF) / CELL)
        const x0 = (cx * CELL - HALF) / s
        const y0 = (cy * CELL - HALF) / s
        const ck = keyOf(cx, cy)
        let grid = byCell.get(ck)
        if (grid === undefined) {
          grid = new Array<boolean>(side * side).fill(false)
          byCell.set(ck, grid)
        }
        grid[(ty - y0) * side + tx - x0] = true
      }
      for (const [ck, grid] of byCell) {
        let cell = out.get(ck)
        if (cell === undefined) {
          cell = { x: xOf(ck) * CELL, y: yOf(ck) * CELL, datasets: [] }
          out.set(ck, cell)
        }
        cell.datasets.push({ tileset: ts, rle: encodeRle(grid) })
      }
    }
    return [...out.values()].sort((a, b) => a.y - b.y || a.x - b.x)
  }
}
