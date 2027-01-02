import type { Rand } from '../core/rand'
import type { Tier } from '../catalog/themes'
import type { BiomeDef } from './biomes'
import { coastUnits } from './coast'
import type { CoastUnit } from './coast'
import { WorldGrid, dist2 } from './grid'
import type { Tile } from './grid'
import { inOutcrop, outcropAt } from './outcrop'
import { carveTrails } from './paths'

/**
 * What a bigger zone holds off its main trail, so the space isn't empty
 * (outdoor-levels.md, Zone sizes). Each site sits well away from the trail, at
 * the end of a side trail of its own, with a chest and a pack guarding it:
 *
 * - `plateau`: raised rock with stairs up its south face (`_stairs.unit`, as
 *   the stock regions climb their cliffs), the chest on top;
 * - `camp`: a campfire, log seats and supplies;
 * - `shrine`: an old statue between braziers, gravestones round it;
 * - `clearing`: supplies someone left behind.
 *
 * All optional: nothing on the way forward needs one. Every spot is tried at
 * most once per site, so this is bounded.
 */

export type SiteKind = 'plateau' | 'camp' | 'shrine' | 'clearing'

export interface Site {
  kind: SiteKind
  /** the middle: the campfire, the statue, the plateau's top */
  at: Tile
  /** where its side trail ends */
  entrance: Tile
  /** the tile to stand on to open the chest */
  goal: Tile
  /** where its pack stands */
  pack: Tile
}

export interface PlacedProp {
  path: string
  /** tiles; fractions allowed */
  x: number
  y: number
}

export interface Sites {
  sites: Site[]
  cliffs: CoastUnit[]
  props: PlacedProp[]
}

/** tiles between a site and the main trail, the arrival, the exit and other sites */
const OFF_TRAIL = 8
const OFF_ENDS = 14
const APART = 17
/** radius of a level site's ground, in tiles */
const GROUND = 4
/** free tiles kept round a plateau, and under its south face, so the party can walk round it */
const ROUND = 2
const UNDER = 6

const CAMPFIRE = 'doodads/generic/campfire.unit'
const LOG = 'doodads/terrain/log.unit'
const STATUE = 'doodads/generic/statue_armor.unit'
const BRAZIER = 'doodads/lamps/brazier.unit'
const GRAVE = 'doodads/generic/gravestone.unit'
const SUPPLIES = ['doodads/generic/containers/barrel_wood.unit', 'doodads/generic/containers/crate_wood_16x16.unit', 'doodads/generic/containers/crate_wood_12x12.unit']

const chest = (tier: Tier, quality: 'common' | 'uncommon' | 'rare'): string => `items/misc/chest_${tier}_${quality}.unit`

/** The kinds for `count` sites: every kind once before any repeats, the first two always a plateau and a camp or shrine. */
export function siteKinds(rand: Rand, count: number): SiteKind[] {
  const camp = rand.nextFloat() < 0.5
  const order: SiteKind[] = ['plateau', camp ? 'camp' : 'shrine', 'clearing', camp ? 'shrine' : 'camp', 'plateau', 'clearing']
  return Array.from({ length: count }, (_, i) => order[i % order.length])
}

export interface SiteOptions {
  /** the kinds, in order; default `siteKinds` */
  kinds?: readonly SiteKind[]
  /** where the first site should stand, if it finds room there */
  first?: (t: Tile) => boolean
  /** paint the side trails; default true. Unpainted ones are still kept clear */
  paint?: boolean
}

/**
 * Places up to `count` sites on free ground and carves each one's side trail
 * from the main trail. Null when fewer than `least` find room.
 */
export function placeSites(rand: Rand, grid: WorldGrid, biome: BiomeDef, tier: Tier, ends: readonly Tile[], count: number, least: number, opts: SiteOptions = {}): Sites | null {
  const out: Sites = { sites: [], cliffs: [], props: [] }
  const off = trailDistance(grid)
  const { width: W, height: H } = grid
  for (const kind of opts.kinds ?? siteKinds(rand, count)) {
    const w = kind === 'plateau' ? rand.iRand(5, 8) * 2 : 2 * GROUND + 1
    const h = kind === 'plateau' ? rand.iRand(7, 10) : 2 * GROUND + 1
    const fits: Tile[] = []
    const clear = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!grid.free(x, y)) return false
      return true
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = off[y * W + x]
        if (d < OFF_TRAIL || ends.some((e) => dist2(e, { x, y }) < OFF_ENDS ** 2) || out.sites.some((s) => dist2(s.at, { x, y }) < APART ** 2)) continue
        const ok =
          kind === 'plateau'
            ? clear(x - w / 2 - ROUND, y - Math.floor(h / 2) - ROUND, x + w / 2 - 1 + ROUND, y - Math.floor(h / 2) + h - 1 + UNDER)
            : grid.discAll({ x, y }, GROUND + 1, (a, b) => grid.free(a, b))
        if (ok) fits.push({ x, y })
      }
    }
    if (fits.length === 0) continue
    const wanted = opts.first !== undefined && out.sites.length === 0 ? fits.filter(opts.first) : []
    const from = wanted.length > 0 ? wanted : fits
    const at = from[rand.iRand(0, from.length)]
    const site = kind === 'plateau' ? plateau(rand, grid, biome, tier, at, w, h, out) : ground(rand, grid, tier, kind, at, out)
    if (site === null) continue
    const join = towardsTrail(grid, off, site.entrance)
    if (join === null || !carveTrails(rand, grid, site.entrance, [join], opts.paint ?? true)) return null
    out.sites.push(site)
  }
  return out.sites.length >= least ? out : null
}

/** Raised rock with stairs in the middle of its south face; the top's inner tiles stay walkable. */
function plateau(rand: Rand, grid: WorldGrid, biome: BiomeDef, tier: Tier, at: Tile, w: number, h: number, out: Sites): Site | null {
  const rock = outcropAt(rand, at.x, at.y - Math.floor(h / 2), w, h)
  const inside = (x: number, y: number) => inOutcrop(rock, x, y)
  const pieces = coastUnits(biome.cliffs, grid.width, grid.height, inside)
  const mid = at.x * 16
  const stairs = pieces.filter((p) => p.piece === 's_32').sort((a, b) => Math.abs(a.x + 16 - mid) - Math.abs(b.x + 16 - mid) || a.x - b.x)[0]
  if (stairs === undefined) return null
  stairs.path = `doodads/cliffs/${biome.cliffs}/_stairs.unit`
  stairs.piece = '_stairs'
  const sx = stairs.cell.x

  const top: Tile[] = []
  for (let y = rock.y0; y <= rock.y1; y++) {
    for (let x = rock.x0; x <= rock.x1; x++) {
      if (!inside(x, y)) continue
      let inner = true
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inside(x + dx, y + dy)) inner = false
      if (inner) {
        top.push({ x, y })
        grid.set(x, y, WorldGrid.RESERVED)
      } else grid.set(x, y, WorldGrid.CLIFF)
    }
  }
  // the south face hangs two rows over the ground below it, but for the stairs
  for (let y = rock.y1 + 1; y <= rock.y1 + 2; y++) for (let x = rock.x0; x <= rock.x1; x++) grid.set(x, y, WorldGrid.CLIFF)
  for (let y = rock.y1; y <= rock.y1 + 2; y++) {
    for (const x of [sx, sx + 1]) {
      grid.clear(x, y, WorldGrid.CLIFF)
      grid.set(x, y, WorldGrid.RESERVED)
    }
  }
  const entrance = { x: sx, y: rock.y1 + 4 }
  grid.markDisc(entrance, 1, WorldGrid.RESERVED)

  // the chest at the back of the top, off the stairs' column
  const back = Math.min(...top.map((t) => t.y))
  const row = top.filter((t) => t.y === back + 1)
  if (row.length === 0) return null
  const spot = row[rand.iRand(0, row.length)]
  const goal = { x: spot.x, y: spot.y + 1 }
  if (!grid.walkable(goal.x, goal.y)) return null
  out.cliffs.push(...pieces)
  out.props.push({ path: chest(tier, rand.nextFloat() < 0.35 ? 'rare' : 'uncommon'), x: spot.x + 0.5, y: spot.y + 0.5 })
  grid.set(spot.x, spot.y, WorldGrid.SOLID)
  // its pack waits at the foot of the stairs
  return { kind: 'plateau', at, entrance, goal, pack: { x: sx, y: rock.y1 + 5 } }
}

/** A camp, a shrine or a clearing: level ground, the chest behind the middle, the way in from below. */
function ground(rand: Rand, grid: WorldGrid, tier: Tier, kind: 'camp' | 'shrine' | 'clearing', at: Tile, out: Sites): Site {
  const { x, y } = at
  const put = (path: string, dx: number, dy: number, radius = 0) => {
    out.props.push({ path, x: x + dx + 0.5, y: y + dy + 0.5 })
    grid.markDisc({ x: x + dx, y: y + dy }, radius, WorldGrid.SOLID)
  }
  grid.markDisc(at, GROUND, WorldGrid.RESERVED)
  const supply = () => SUPPLIES[rand.iRand(0, SUPPLIES.length)]
  if (kind === 'camp') {
    put(CAMPFIRE, 0, 0, 1)
    // the default scene is one of the log's four directions at random, so its whole reach is kept clear
    put(LOG, -3, 1, 1)
    put(supply(), 3, -1)
    put(supply(), 3, 0)
    put(chest(tier, 'uncommon'), 0, -3)
  } else if (kind === 'shrine') {
    put(STATUE, 0, -1)
    put(BRAZIER, -2, -1)
    put(BRAZIER, 2, -1)
    put(GRAVE, -3, 1)
    put(GRAVE, 3, 1)
    put(chest(tier, 'uncommon'), 0, -3)
  } else {
    put(supply(), -2, -2)
    put(supply(), -1, -3)
    put(supply(), 2, -2)
    put(chest(tier, 'common'), 0, -2)
  }
  const goal = { x: kind === 'clearing' ? x : x + 1, y: kind === 'clearing' ? y - 1 : y - 3 }
  return { kind, at, entrance: { x, y: y + GROUND }, goal, pack: { x, y: y + 2 } }
}

/** Steps on foot from the nearest trail tile, for every walkable tile; -1 where there is no way. */
export function trailDistance(grid: WorldGrid): Int32Array {
  const { width: W, height: H } = grid
  const dist = new Int32Array(W * H).fill(-1)
  const queue: number[] = []
  for (let i = 0; i < dist.length; i++) {
    if (!grid.has(i % W, Math.floor(i / W), WorldGrid.PATH)) continue
    dist[i] = 0
    queue.push(i)
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]
    const x = i % W
    const y = (i - x) / W
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!grid.walkable(nx, ny)) continue
      const j = ny * W + nx
      if (dist[j] !== -1) continue
      dist[j] = dist[i] + 1
      queue.push(j)
    }
  }
  return dist
}

/** The main trail's tile nearest `from` on foot, down the distance field. Bounded: every step gets closer. */
function towardsTrail(grid: WorldGrid, dist: Int32Array, from: Tile): Tile | null {
  const W = grid.width
  let { x, y } = from
  let d = dist[y * W + x]
  while (d > 0) {
    const next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].find(([a, b]) => grid.inside(a, b) && dist[b * W + a] === d - 1)
    if (next === undefined) return null
    ;[x, y] = next
    d--
  }
  return d === 0 ? { x, y } : null
}
