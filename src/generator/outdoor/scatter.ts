/**
 * Props over a zone's land: solid clumps (trees, rocks) and walk-through
 * cover (grass, shells). Ported from the AE generator (`world/scatter.ts`).
 *
 * A solid prop only goes where its whole footprint is free land at least one
 * tile from any cliff, and marks that footprint `SOLID`; so the trail, the
 * arrival and the exit (all `TRAIL` or `RESERVED`) stay clear, and the
 * caller's flood fill still proves the exit reachable. Bounded: a fixed
 * number of draws, each placing at most one clump.
 */

import type { Rand } from '../core/rand'
import type { BiomeDef, ScatterEntry } from './biomes'
import { WorldGrid } from './grid'

const TILES_PER_CLUMP = 80
const TILES_PER_TUFT = 10
const CLUMP_SPREAD = 4

/** `place` gets tile coordinates (fractions allowed: a prop's centre). `density` is 0–100. */
export function scatterProps(rand: Rand, grid: WorldGrid, biome: BiomeDef, density: number, place: (path: string, x: number, y: number) => void): void {
  // draw only on free land (AE drew over the whole map, sea included)
  const spots: number[] = []
  for (let i = 0; i < grid.flags.length; i++) if (grid.free(i % grid.width, Math.floor(i / grid.width))) spots.push(i)
  const land = spots.length
  const spot = () => {
    const i = spots[rand.iRand(0, spots.length)]
    return { x: i % grid.width, y: Math.floor(i / grid.width) }
  }
  const share = Math.max(0, Math.min(100, density)) / 100

  const fits = (x: number, y: number, radius: number) =>
    grid.discAll({ x, y }, radius + 1, (cx, cy) => !grid.has(cx, cy, WorldGrid.CLIFF | WorldGrid.HIGH) && grid.has(cx, cy, WorldGrid.LAND)) &&
    grid.discAll({ x, y }, radius, (cx, cy) => grid.free(cx, cy))

  const clumps = Math.round((land * share * biome.clumpDensity) / TILES_PER_CLUMP)
  for (let c = 0; c < clumps && biome.clumps.length > 0 && land > 0; c++) {
    const { x: cx, y: cy } = spot()
    if (!grid.free(cx, cy)) continue
    const count = rand.iRand(3, 9)
    for (let k = 0; k < count; k++) {
      const entry = pick(rand, biome.clumps)
      const x = cx + rand.iRand(-CLUMP_SPREAD, CLUMP_SPREAD + 1)
      const y = cy + rand.iRand(-CLUMP_SPREAD, CLUMP_SPREAD + 1)
      if (!fits(x, y, entry.solid)) continue
      place(entry.path, x + 0.5, y + 0.5)
      // a walk-through clump blocks nothing; it only keeps the next prop off its tile
      if (entry.solid > 0) grid.markDisc({ x, y }, entry.solid, WorldGrid.SOLID)
      else grid.set(x, y, WorldGrid.RESERVED)
    }
  }

  const tufts = Math.round((land * share) / TILES_PER_TUFT)
  for (let t = 0; t < tufts && biome.cover.length > 0 && land > 0; t++) {
    const entry = pick(rand, biome.cover)
    const { x, y } = spot()
    if (!grid.free(x, y) || grid.has(x + 1, y, WorldGrid.CLIFF) || grid.has(x, y + 1, WorldGrid.CLIFF)) continue
    const ox = rand.nextFloat()
    const oy = rand.nextFloat()
    if (entry.solid > 0) {
      if (!fits(x, y, entry.solid)) continue
      place(entry.path, x + 0.5, y + 0.5)
      grid.markDisc({ x, y }, entry.solid, WorldGrid.SOLID)
      continue
    }
    place(entry.path, x + ox, y + oy)
  }
}

/** A weighted pick: one draw. */
export function pick<T extends { weight: number }>(rand: Rand, entries: readonly T[]): T {
  const total = entries.reduce((s, e) => s + e.weight, 0)
  let r = rand.nextFloat() * total
  for (const e of entries) {
    r -= e.weight
    if (r < 0) return e
  }
  return entries[entries.length - 1]
}

export type { ScatterEntry }
