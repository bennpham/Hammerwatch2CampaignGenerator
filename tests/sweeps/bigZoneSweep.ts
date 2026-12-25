import { expect, it } from 'vitest'
import { hw2AssetExists } from '../../src/generator/catalog/assets'
import type { ZoneSize } from '../../src/generator/config/parameters'
import { Rand } from '../../src/generator/core/rand'
import { ZONE_SIZES, buildOutdoorZone } from '../../src/generator/levels/outdoorZone'
import { BIOMES, BIOME_IDS } from '../../src/generator/outdoor/biomes'
import type { BiomeId } from '../../src/generator/outdoor/biomes'
import { WorldGrid } from '../../src/generator/outdoor/grid'

const PACKS = 4

/** Bigger zones over every biome and way in and out: the sites are there, furnished, and reachable. */
export function bigZoneSweep(size: ZoneSize, seeds: readonly number[], biomes: readonly BiomeId[] = BIOME_IDS): void {
  for (const biome of biomes) {
    it(`${size} ${biome}: sites with a chest and a pack, all reachable`, () => {
      for (const [arrival, exit] of [['neck', 'neck'], ['cave', 'cave'], ['beach', 'neck']] as const) {
        for (const seed of seeds) {
          const at = `${size} ${biome} ${arrival}→${exit} seed ${seed}`
          const zone = buildOutdoorZone(new Rand(seed * 101), {
            biome: BIOMES[biome],
            arrival,
            exit,
            target: { level: 'levels/t/next.lvl', startId: 'from_prev' },
            arrivalStartId: 'from_prev',
            title: 'Zone',
            text: 'Zone',
            race: 'beetle',
            packs: PACKS,
            size,
            tier: 'expert',
            oasis: biome === 'desert' && arrival === 'neck',
            wreck: arrival === 'beach'
          })!
          expect(zone, at).not.toBeNull()
          const { level, grid, sites } = zone
          const def = ZONE_SIZES[size]
          expect([grid.width, grid.height], at).toEqual([def.width, def.height])
          expect(sites.length, at).toBeGreaterThanOrEqual(def.sites[1])
          expect(sites[0].kind, at).toBe('plateau')

          const units = level.units.map((u) => u.path)
          expect(units.filter((p) => !hw2AssetExists(p)), at).toEqual([])
          expect(units.filter((p) => p.startsWith('items/misc/chest_expert_')).length, at).toBe(sites.length)
          expect(units.filter((p) => p.endsWith('/_stairs.unit')).length, at).toBe(sites.filter((s) => s.kind === 'plateau').length)
          expect(level.scripts.filter((s) => s.cls === 'EnemyPlacement').length, at).toBe(Math.round(PACKS * def.packs) + sites.length)

          // every chest, side trail and pack can be walked to, and so can the exit
          const reached = grid.reach(zone.arrival)
          for (const t of [zone.exit, ...sites.flatMap((s) => [s.goal, s.entrance, s.pack])]) expect(reached[t.y * grid.width + t.x], `${at}: ${t.x},${t.y}`).toBe(1)
          // each side trail joins the trails
          for (const s of sites) expect(grid.has(s.entrance.x, s.entrance.y, WorldGrid.TRAIL), at).toBe(true)

          // one obvious way: one onward exit, its marker visible from anywhere
          expect(level.scripts.filter((s) => s.cls === 'AllPlayersLevelExit'), at).toHaveLength(1)
          const way = level.scripts.find((s) => s.label === 'way forward')!
          expect(way.params.find((p) => p.name === 'FadeNearStart')?.value, at).toBe(-1)
        }
      }
    }, 60_000)
  }
}
