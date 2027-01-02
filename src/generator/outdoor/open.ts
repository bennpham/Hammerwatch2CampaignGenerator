import type { Rand } from '../core/rand'
import type { ZoneSize } from '../config/parameters'
import type { BiomeDef } from './biomes'
import { coastUnits } from './coast'
import type { CoastUnit } from './coast'
import { WorldGrid, dist2 } from './grid'
import type { Tile } from './grid'
import { OUTCROP_H, inOutcrop, outcropAt } from './outcrop'
import type { Outcrop } from './outcrop'
import type { Site, SiteKind } from './sites'

/**
 * The layout of an open zone (option `openWorld`, outdoor-levels.md, Open
 * zones): wide land with no trail to follow. The way down is a cave mouth at
 * one of eight places round the land, across from the arrival, with a landmark
 * near it; the other landmarks, bare crags and the packs are spread over the
 * rest.
 *
 * All loops are bounded: every spot is tried at most once per thing placed.
 */

export interface OpenSizeDef {
  width: number
  height: number
  /** land always kept round the centre */
  core: number
  /** factor on the spec's packs */
  packs: number
  /** landmarks wanted, and the fewest that will do */
  sites: readonly [number, number]
  /** bare rocks to walk round */
  crags: number
  /** how long the party searches before the marker shows, in ms */
  search: number
}

export const OPEN_SIZES: Readonly<Record<ZoneSize, OpenSizeDef>> = {
  small: { width: 84, height: 84, core: 26, packs: 1.25, sites: [3, 2], crags: 3, search: 120_000 },
  medium: { width: 108, height: 104, core: 34, packs: 1.75, sites: [4, 3], crags: 5, search: 150_000 },
  large: { width: 136, height: 128, core: 44, packs: 2.5, sites: [6, 4], crags: 7, search: 180_000 }
}

/** Where a cave mouth may be: shares of the width and the height, clockwise from the north. */
const PLACES: ReadonlyArray<readonly [number, number]> = [
  [0.5, 0.13],
  [0.76, 0.17],
  [0.78, 0.44],
  [0.75, 0.72],
  [0.5, 0.78],
  [0.25, 0.72],
  [0.22, 0.44],
  [0.24, 0.17]
]
/** the fewest places between the arrival and the way down, either way round */
const PLACES_APART = 3

/** tiles of land either side of the line from an outcrop to the middle */
const STRIP = 9
/** tiles kept between a pack and the arrival, the way down, and another pack or landmark */
const PACK_OFF_ARRIVAL = 18
const PACK_OFF_EXIT = 9
const PACK_APART = 14
/** tiles of trail left round the arrival, the way down and each landmark */
const STUB = 6
/** the landmark that the hint names: this far from the way down, in tiles */
export const BY_THE_WAY: readonly [number, number] = [14, 24]

/** The two outcrops: the arrival at any of the places, the way down at one on the far side of the land. */
export function openCrops(rand: Rand, width: number, height: number, margin: number, south: number): { arrival: Outcrop; exit: Outcrop } {
  const from = rand.iRand(0, PLACES.length)
  const to = (from + rand.iRand(PLACES_APART, PLACES.length - PLACES_APART + 1)) % PLACES.length
  const crop = ([fx, fy]: readonly [number, number]) => {
    const x = Math.round(width * fx) + rand.iRand(-3, 4)
    const y = Math.round(height * fy) - OUTCROP_H / 2 + rand.iRand(-3, 4)
    return outcropAt(rand, x, Math.max(margin + 3, Math.min(height - margin - south - OUTCROP_H, y)))
  }
  return { arrival: crop(PLACES[from]), exit: crop(PLACES[to]) }
}

/** Whether a tile is on the broad strip of land from an outcrop's mouth to the middle. */
export function onStrip(o: Outcrop, width: number, height: number, x: number, y: number): boolean {
  const a = { x: (o.x0 + o.x1) / 2, y: o.y1 + 3 }
  const b = { x: width / 2, y: height / 2 }
  const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / len))
  return Math.hypot(x - a.x - t * (b.x - a.x), y - a.y - t * (b.y - a.y)) <= STRIP
}

/** The landmarks' kinds in random order, every kind once before any repeats. */
export function openKinds(rand: Rand, count: number): SiteKind[] {
  const out: SiteKind[] = []
  while (out.length < count) {
    const left: SiteKind[] = ['plateau', 'camp', 'shrine', 'clearing']
    while (left.length > 0) out.push(...left.splice(rand.iRand(0, left.length), 1))
  }
  return out.slice(0, count)
}

/** `count` pack spots over the whole land, each the farthest of a few random tries from the ones before. Null when there is no room. */
export function openPacks(rand: Rand, grid: WorldGrid, arrival: Tile, exit: Tile, sites: readonly Site[], count: number): Tile[] | null {
  const reached = grid.reach(arrival)
  const fits: Tile[] = []
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = { x, y }
      if (reached[y * grid.width + x] !== 1 || dist2(t, arrival) < PACK_OFF_ARRIVAL ** 2 || dist2(t, exit) < PACK_OFF_EXIT ** 2) continue
      if (grid.discAll(t, 2, (a, b) => grid.free(a, b))) fits.push(t)
    }
  }
  const out: Tile[] = []
  const gap = (t: Tile) => Math.min(...[...out, ...sites.map((s) => s.pack)].map((o) => dist2(o, t)))
  for (let k = 0; k < count; k++) {
    let best: Tile | null = null
    for (let tries = 0; tries < 24 && fits.length > 0; tries++) {
      const t = fits[rand.iRand(0, fits.length)]
      if (best === null || gap(t) > gap(best)) best = t
    }
    if (best === null || gap(best) < PACK_APART ** 2) return null
    out.push(best)
  }
  return out
}

/** Bare rocks on free ground, with room to walk all the way round each: as many as fit, up to `count`. */
export function placeCrags(rand: Rand, grid: WorldGrid, biome: BiomeDef, count: number): { crops: Outcrop[]; cliffs: CoastUnit[] } {
  const crops: Outcrop[] = []
  const cliffs: CoastUnit[] = []
  for (let k = 0; k < count; k++) {
    const w = rand.iRand(4, 8) * 2
    const h = rand.iRand(5, 9)
    const fits: Tile[] = []
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        let ok = true
        // two tiles round it, the south ones below the two rows its face hangs over
        for (let b = y - 2; b <= y + h + 3 && ok; b++) for (let a = x - w / 2 - 2; a <= x + w / 2 + 1 && ok; a++) if (!grid.free(a, b)) ok = false
        if (ok) fits.push({ x, y })
      }
    }
    if (fits.length === 0) continue
    const at = fits[rand.iRand(0, fits.length)]
    const o = outcropAt(rand, at.x, at.y, w, h)
    for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) if (inOutcrop(o, x, y)) grid.set(x, y, WorldGrid.HIGH)
    for (let y = o.y1 + 1; y <= o.y1 + 2; y++) for (let x = o.x0; x <= o.x1; x++) grid.set(x, y, WorldGrid.CLIFF)
    cliffs.push(...coastUnits(biome.cliffs, grid.width, grid.height, (x, y) => inOutcrop(o, x, y)))
    crops.push(o)
  }
  return { crops, cliffs }
}

/** A worn patch of trail round each of `spots`, along the corridors kept clear; between them there is nothing to follow. */
export function paintStubs(grid: WorldGrid, spots: readonly Tile[]): void {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (grid.has(x, y, WorldGrid.PATH) && spots.some((s) => dist2(s, { x, y }) <= STUB ** 2)) grid.set(x, y, WorldGrid.TRAIL)
    }
  }
}

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'] as const

/** The compass word for the way from `a` to `b` (y runs south). */
export function compass(a: Tile, b: Tile): (typeof COMPASS)[number] {
  return COMPASS[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8]
}

const LANDMARK: Readonly<Record<SiteKind, string>> = { plateau: 'a high rock', camp: 'a camp', shrine: 'a shrine', clearing: 'a clearing' }

/** What the party is told on the way in (≤ 50 characters): the direction, and the landmark by the way down when there is one. */
export function openHint(arrival: Tile, exit: Tile, sites: readonly Site[]): string {
  const near = sites.filter((s) => dist2(s.at, exit) <= BY_THE_WAY[1] ** 2).sort((a, b) => dist2(a.at, exit) - dist2(b.at, exit))[0]
  const where = compass(arrival, exit)
  return near === undefined ? `The cave mouth lies to the ${where}.` : `The cave mouth is ${where}, near ${LANDMARK[near.kind]}.`
}
