import { Rand } from '../core/rand'
import { ARENA_H as H, ARENA_W as W, clearOfFight, makeNoise, solidShapes } from '../catalog/arenas'
import type { ArenaLook, SolidShape } from '../catalog/arenas'
import { HW2_UNIT_SET, tilesetSize } from '../catalog/assets'
import { TILE } from '../hw2/model'
import type { Hw2Level } from '../hw2/model'
import { TileLayers } from '../hw2/tiles'
import { placeWalls } from '../hw2/walls'
import { px } from './common'

/**
 * Builds the room of a boss arena from its look (`catalog/arenas.ts`): walls,
 * ground, props. Everything random comes from the dressing's own seed, so a
 * look can change without moving any other draw of the campaign.
 */

/** tiles kept free between scattered props, and between them and the placed ones */
const EDGE_GAP = 1.5
/** a scattered piece at a wall stands this close to it, in tiles */
const EDGE_REACH = 2
const TRIES_PER_PROP = 40

type Cells = (x: number, y: number) => boolean

/** The room's wall cells: what the look asks for, minus what the fight needs, tidied so no nook or splinter is left. */
export function arenaSolid(look: ArenaLook, noise: (x: number, y: number) => number): Cells {
  const idx = (x: number, y: number): number => y * W + x
  const inside: Cells = (x, y) => x >= 0 && y >= 0 && x < W && y < H
  let wall = Array.from({ length: W * H }, (_, i) => {
    const [x, y] = [i % W, Math.floor(i / W)]
    return clearOfFight(x + 0.5, y + 0.5, 1) && look.solid(x, y, noise)
  })
  const at: Cells = (x, y) => !inside(x, y) || wall[idx(x, y)]
  // a floor cell shut in between two walls, or a wall cell sticking out alone, reads as a glitch
  for (let pass = 0; pass < 3; pass++) {
    wall = wall.map((w, i) => {
      const [x, y] = [i % W, Math.floor(i / W)]
      const h = Number(at(x - 1, y)) + Number(at(x + 1, y))
      const v = Number(at(x, y - 1)) + Number(at(x, y + 1))
      if (w) return h > 0 && v > 0
      return (h === 2 || v === 2) && clearOfFight(x + 0.5, y + 0.5, 1)
    })
  }
  // floor is what a body two tiles wide can walk to: no nook, pinch or shut-off cave survives
  const fits: Cells = (x, y) => !at(x, y) && !at(x + 1, y) && !at(x, y + 1) && !at(x + 1, y + 1)
  const walked = new Set<number>([idx(W / 2, H / 2)])
  const queue = [...walked]
  const seen = new Set<number>()
  while (queue.length > 0) {
    const i = queue.pop()!
    const [x, y] = [i % W, Math.floor(i / W)]
    for (const [a, b] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) seen.add(idx(a, b))
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!inside(a, b) || walked.has(idx(a, b)) || !fits(a, b)) continue
      walked.add(idx(a, b))
      queue.push(idx(a, b))
    }
  }
  return (x, y) => !inside(x, y) || !seen.has(idx(x, y))
}

/** the player's body circle (`player.inc`) */
const BODY = 5.5
const CELL = 8

/** Where a player can stand, in 8-px cells: kept in one piece, so nobody ends up shut in behind a crate. */
class Ground {
  private readonly w = (W * TILE) / CELL
  private readonly h = (H * TILE) / CELL
  private blocked: Uint8Array

  constructor(private readonly solid: Cells) {
    this.blocked = new Uint8Array(this.w * this.h)
    for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) if (solid(x, y)) this.stamp(this.blocked, [0, 0, TILE, TILE], x * TILE, y * TILE)
  }

  /** Put a prop down, unless part of it is in a wall or it would cut any floor off from the rest. */
  place(shapes: readonly SolidShape[], x: number, y: number): boolean {
    if (shapes.length === 0) return !this.solid(Math.floor(x / TILE), Math.floor((y + 1) / TILE)) || y < TILE
    for (const s of shapes) {
      const [x0, y0, x1, y1] = s.length === 4 ? s : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]
      for (const [a, b] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) if (this.solid(Math.floor((x + a) / TILE), Math.floor((y + b) / TILE))) return false
    }
    const next = this.blocked.slice()
    for (const s of shapes) this.stamp(next, s, x, y)
    if (!this.whole(next)) return false
    this.blocked = next
    return true
  }

  private stamp(map: Uint8Array, s: SolidShape, x: number, y: number): void {
    const box = s.length === 4
    const [x0, y0, x1, y1] = box ? s : [s[0], s[1], s[0], s[1]]
    const reach = BODY + (box ? 0 : s[2])
    const lo = (v: number): number => Math.max(0, Math.floor((v - reach) / CELL))
    for (let j = lo(y + y0); j < Math.min(this.h, Math.ceil((y + y1 + reach) / CELL)); j++) {
      for (let i = lo(x + x0); i < Math.min(this.w, Math.ceil((x + x1 + reach) / CELL)); i++) {
        const [cx, cy] = [(i + 0.5) * CELL - x, (j + 0.5) * CELL - y]
        const dx = Math.max(x0 - cx, 0, cx - x1)
        const dy = Math.max(y0 - cy, 0, cy - y1)
        if (Math.hypot(dx, dy) < reach) map[j * this.w + i] = 1
      }
    }
  }

  private whole(map: Uint8Array): boolean {
    let free = 0
    for (const b of map) free += 1 - b
    const start = (this.h / 2) * this.w + this.w / 2
    if (map[start] === 1) return false
    const seen = new Uint8Array(map)
    const stack = [start]
    seen[start] = 1
    let found = 0
    while (stack.length > 0) {
      const k = stack.pop()!
      found++
      const i = k % this.w
      const j = (k - i) / this.w
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        const n = b * this.w + a
        if (a < 0 || b < 0 || a >= this.w || b >= this.h || seen[n] === 1) continue
        seen[n] = 1
        stack.push(n)
      }
    }
    return found === free
  }
}

/** `reserved`: spots in pixels where something of up to 18 px round stands later (the testing statues) */
export function dressArena(lvl: Hw2Level, look: ArenaLook, seed: number, reserved: ReadonlyArray<{ x: number; y: number }> = []): Cells {
  const rand = new Rand(seed)
  const noise = makeNoise(rand)
  const solid = arenaSolid(look, noise)

  const floor: Array<[number, number]> = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid(x, y)) floor.push([x, y])
  const under = look.ground.filter((g) => g.under === true)
  const tiles = new TileLayers(tilesetSize)
  tiles.paint16(look.floor, floor, [2, 3, 2, 2], under.length === 0 ? undefined : (x, y) => under.some((g) => g.at(x, y, noise)))
  for (const g of look.ground) tiles.paint16(g.tileset, floor.filter(([x, y]) => g.at(x, y, noise)))
  lvl.tileCells = tiles.cells()
  const grid = { width: W, height: H, solid, reserved: () => false }
  for (const piece of placeWalls(grid, look.walls, (p) => HW2_UNIT_SET.has(p))) lvl.addUnit(piece.path, piece.x, piece.y)

  const ground = new Ground(solid)
  for (const r of reserved) ground.place([[0, 0, 18]], r.x, r.y)
  const taken: Array<[number, number]> = []
  /** false when the prop would stand in a wall or shut off a pocket: then it is left out */
  const add = (unit: string, x: number, y: number, scene?: string): boolean => {
    const at = { x: Math.round(px(x)), y: Math.round(px(y)) }
    if (!ground.place(solidShapes(unit, scene), at.x, at.y)) return false
    lvl.addUnit(unit, at.x, at.y, scene === undefined ? undefined : { start: { kind: 'string', value: scene } })
    return true
  }
  for (const p of look.props) {
    let y = p.y
    if (p.hang === true) {
      let foot = Math.floor(H / 4)
      while (foot > 0 && !solid(Math.floor(p.x), foot - 1)) foot--
      y += foot
    }
    if (add(p.unit, p.x, y, p.scene) && !p.unit.includes('/carpeting/')) taken.push([p.x, y])
  }

  const wallNear = (x: number, y: number, reach: number): boolean => {
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (solid(Math.floor(x + dx), Math.floor(y + dy))) return true
    return false
  }
  for (const s of look.scatter) {
    for (let n = 0; n < s.count; n++) {
      for (let t = 0; t < TRIES_PER_PROP; t++) {
        const x = 1 + rand.nextFloat() * (W - 2)
        const y = 1 + rand.nextFloat() * (H - 2)
        const unit = s.units[rand.nextInt(s.units.length)]
        if (solid(Math.floor(x), Math.floor(y))) continue
        if (s.where === 'edge') {
          // against a wall but not in it, off everything the fight uses, and never behind the south wall's face
          if (!clearOfFight(x, y, 1) || !wallNear(x, y, EDGE_REACH) || solid(Math.floor(x), Math.floor(y + 2.5))) continue
          if (taken.some(([a, b]) => Math.hypot(a - x, b - y) < EDGE_GAP)) continue
        } else if (wallNear(x, y, 0.5)) continue
        if (!add(unit, x, y, s.scene)) continue
        if (s.where === 'edge') taken.push([x, y])
        break
      }
    }
  }
  return solid
}
