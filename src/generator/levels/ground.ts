import { TILE } from '../hw2/model'
import type { SolidShape } from '../catalog/arenas'

/**
 * Where a player can stand in a level of our own, in 8-px cells. Props go down
 * only where they leave that in one piece, so nobody ends up shut in behind a
 * crate. Used by the built floors; the arenas (`arenaDressing.ts`) keep their
 * own version, because old seeds depend on every prop it turns down.
 */

/** the player's body circle (`player.inc`) */
export const PLAYER_BODY = 5.5
const CELL = 8

export class Ground {
  private readonly w: number
  private readonly h: number
  private readonly blocked: Uint8Array
  private last: number[] = []

  /** `solid` is asked for one tile outside the grid, too. */
  constructor(
    private readonly solid: (x: number, y: number) => boolean,
    width: number,
    height: number,
    /** radius of who must get everywhere */
    private readonly body = PLAYER_BODY
  ) {
    this.w = (width * TILE) / CELL
    this.h = (height * TILE) / CELL
    this.blocked = new Uint8Array(this.w * this.h)
    for (let y = -1; y <= height; y++) {
      for (let x = -1; x <= width; x++) if (solid(x, y)) for (const i of this.cells([0, 0, TILE, TILE], x * TILE, y * TILE)) this.blocked[i] = 1
    }
  }

  /** Put a prop down, unless part of it is in a wall or it would cut any floor off from the rest. */
  place(shapes: readonly SolidShape[], x: number, y: number): boolean {
    const wall = (px: number, py: number): boolean => this.solid(Math.floor(px / TILE), Math.floor(py / TILE))
    if (shapes.length === 0) return !wall(x, y + 1)
    for (const s of shapes) {
      const [x0, y0, x1, y1] = s.length === 4 ? s : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]
      for (const [a, b] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) if (wall(x + a, y + b)) return false
    }
    const mine = shapes.flatMap((s) => this.cells(s, x, y)).filter((i) => this.blocked[i] === 0)
    for (const i of mine) this.blocked[i] = 1
    this.last = mine
    if (this.stillWhole(mine)) return true
    this.undo()
    return false
  }

  /** Take the last prop away again. */
  undo(): void {
    for (const i of this.last) this.blocked[i] = 0
    this.last = []
  }

  /** Whether a player can stand at a pixel. */
  free(x: number, y: number): boolean {
    return this.blocked[Math.floor(y / CELL) * this.w + Math.floor(x / CELL)] === 0
  }

  private cells(s: SolidShape, x: number, y: number): number[] {
    const out: number[] = []
    const box = s.length === 4
    const [x0, y0, x1, y1] = box ? s : [s[0], s[1], s[0], s[1]]
    const reach = this.body + (box ? 0 : s[2])
    const lo = (v: number): number => Math.max(0, Math.floor((v - reach) / CELL))
    for (let j = lo(y + y0); j < Math.min(this.h, Math.ceil((y + y1 + reach) / CELL)); j++) {
      for (let i = lo(x + x0); i < Math.min(this.w, Math.ceil((x + x1 + reach) / CELL)); i++) {
        const [cx, cy] = [(i + 0.5) * CELL - x, (j + 0.5) * CELL - y]
        if (Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1)) < reach) out.push(j * this.w + i)
      }
    }
    return out
  }

  /**
   * Whether the free cells around newly blocked ones still reach each other.
   * Everything was in one piece before, so only the prop's own rim can have
   * come apart: flood from one rim cell until the others are found.
   */
  private stillWhole(fresh: readonly number[]): boolean {
    const around = (k: number): number[] => {
      const i = k % this.w
      const j = (k - i) / this.w
      const out: number[] = []
      if (i > 0) out.push(k - 1)
      if (i < this.w - 1) out.push(k + 1)
      if (j > 0) out.push(k - this.w)
      if (j < this.h - 1) out.push(k + this.w)
      return out.filter((n) => this.blocked[n] === 0)
    }
    const rim = new Set(fresh.flatMap(around))
    if (rim.size === 0) return true
    const first = rim.values().next().value!
    const seen = new Set([first])
    rim.delete(first)
    // breadth first: the rim is close by, so it is found long before the whole floor is walked
    let wave = [first]
    while (wave.length > 0 && rim.size > 0) {
      const next: number[] = []
      for (const k of wave) {
        for (const n of around(k)) {
          if (seen.has(n)) continue
          seen.add(n)
          rim.delete(n)
          next.push(n)
        }
      }
      wave = next
    }
    return rim.size === 0
  }
}
