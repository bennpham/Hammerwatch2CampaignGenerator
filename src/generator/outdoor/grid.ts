/**
 * Per-tile flags of an outdoor zone under construction, and the flood fill
 * that proves it finishable. Ported from the AE generator (`world/grid.ts`).
 *
 * `CLIFF` marks a cell a cliff piece's collision covers (part of it); `SOLID`
 * a cell under a solid prop's footprint; `RESERVED` a cell the scatter keeps
 * off (the arrival, the exit, the encounters); `TRAIL` the painted trail;
 * `HIGH` raised rock (an outcrop's top), never walkable. The flood walks LAND
 * that is none of CLIFF, SOLID or HIGH, 4-way, so it is conservative: a cell
 * counted as blocked here may be partly walkable in game, never the reverse.
 */

export interface Tile {
  x: number
  y: number
}

export class WorldGrid {
  static readonly LAND = 1
  static readonly CLIFF = 2
  static readonly TRAIL = 4
  static readonly SOLID = 8
  static readonly RESERVED = 16
  /** the corridor from the arrival to the exit, painted as a trail or not */
  static readonly PATH = 32
  /** raised rock: an outcrop's cells, never walkable */
  static readonly HIGH = 64

  readonly flags: Uint8Array

  constructor(
    readonly width: number,
    readonly height: number
  ) {
    this.flags = new Uint8Array(width * height)
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height
  }

  has(x: number, y: number, flag: number): boolean {
    return this.inside(x, y) && (this.flags[y * this.width + x] & flag) !== 0
  }

  set(x: number, y: number, flag: number): void {
    if (this.inside(x, y)) this.flags[y * this.width + x] |= flag
  }

  clear(x: number, y: number, flag: number): void {
    if (this.inside(x, y)) this.flags[y * this.width + x] &= ~flag
  }

  /** Land the party can stand on: not cliff, not raised rock, not under a solid prop. */
  walkable(x: number, y: number): boolean {
    return this.has(x, y, WorldGrid.LAND) && !this.has(x, y, WorldGrid.CLIFF | WorldGrid.SOLID | WorldGrid.HIGH)
  }

  /** Walkable and free of everything placed so far: where a new prop may go. */
  free(x: number, y: number): boolean {
    return this.walkable(x, y) && !this.has(x, y, WorldGrid.RESERVED | WorldGrid.TRAIL)
  }

  /** Every cell within `radius` (a disc) satisfies `ok`. */
  discAll(at: Tile, radius: number, ok: (x: number, y: number) => boolean): boolean {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= radius * radius && !ok(at.x + dx, at.y + dy)) return false
      }
    }
    return true
  }

  /** Set `flag` on a disc of tiles. */
  markDisc(at: Tile, radius: number, flag: number): void {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= radius * radius) this.set(at.x + dx, at.y + dy, flag)
      }
    }
  }

  /** Every tile reachable on foot from `from`: 1 = reached. Bounded: each cell is pushed once. */
  reach(from: Tile): Uint8Array {
    const { width, height } = this
    const seen = new Uint8Array(width * height)
    if (!this.walkable(from.x, from.y)) return seen
    const stack = [from.y * width + from.x]
    seen[stack[0]] = 1
    while (stack.length > 0) {
      const i = stack.pop()!
      const x = i % width
      const y = (i - x) / width
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1]
      ]) {
        if (!this.walkable(nx, ny)) continue
        const j = ny * width + nx
        if (seen[j] === 1) continue
        seen[j] = 1
        stack.push(j)
      }
    }
    return seen
  }
}

/** Squared distance between two tiles. */
export function dist2(a: Tile, b: Tile): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}
