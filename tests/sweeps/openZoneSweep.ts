import { expect, it } from 'vitest'
import { hw2AssetExists } from '../../src/generator/catalog/assets'
import type { ZoneSize } from '../../src/generator/config/parameters'
import { Rand } from '../../src/generator/core/rand'
import { buildOutdoorZone } from '../../src/generator/levels/outdoorZone'
import { BIOMES, BIOME_IDS } from '../../src/generator/outdoor/biomes'
import { dist2 } from '../../src/generator/outdoor/grid'
import { BY_THE_WAY, OPEN_SIZES, openHint } from '../../src/generator/outdoor/open'

const PACKS = 4

/** Open zones over every biome: they build, everything in them can be walked to, and the way down is far off with its landmark near. */
export function openZoneSweep(size: ZoneSize, seeds: readonly number[]): void {
  for (const biome of BIOME_IDS) {
    it(`open ${size} ${biome}: a way down to look for, and all of it reachable`, () => {
      for (const seed of seeds) {
        const at = `open ${size} ${biome} seed ${seed}`
        const zone = buildOutdoorZone(new Rand(seed * 7919), {
          biome: BIOMES[biome],
          arrival: 'cave',
          exit: 'cave',
          open: { foundFlag: 't_way' },
          target: { level: 'levels/t/next.lvl', startId: 'from_prev' },
          back: { level: 'levels/t/town.lvl', startId: 'from_act' },
          arrivalStartId: 'from_prev',
          exitStartId: 'from_below',
          title: 'Zone',
          text: 'Zone',
          race: 'beetle',
          packs: PACKS,
          size,
          tier: 'expert'
        })!
        expect(zone, at).not.toBeNull()
        const { level, grid, sites, arrival, exit } = zone
        const def = OPEN_SIZES[size]
        expect([zone.width, zone.height, grid.width, grid.height], at).toEqual([def.width, def.height, def.width, def.height])
        expect(sites.length, at).toBeGreaterThanOrEqual(def.sites[1])
        expect([...new Set(level.units.map((u) => u.path))].filter((p) => !hw2AssetExists(p)), at).toEqual([])
        expect(level.scripts.filter((s) => s.cls === 'EnemyPlacement').length, at).toBe(Math.round(PACKS * def.packs) + sites.length)
        // in and back out: two cave mouths, two exits
        expect(level.units.filter((u) => u.path.endsWith('/_exit_s.unit')).length, at).toBe(2)
        expect(level.scripts.filter((s) => s.cls === 'AllPlayersLevelExit').length, at).toBe(2)

        const reached = grid.reach(arrival)
        const packs = level.scripts.filter((s) => s.cls === 'EnemyPlacement').map((s) => ({ x: Math.floor(s.x / 16), y: Math.floor(s.y / 16) }))
        for (const t of [exit, ...packs, ...sites.flatMap((s) => [s.goal, s.entrance])]) expect(reached[t.y * grid.width + t.x], `${at}: ${t.x},${t.y}`).toBe(1)

        // something to look for: well out of sight, and no pack on top of the arrival
        expect(Math.sqrt(dist2(arrival, exit)), at).toBeGreaterThan(Math.min(def.width, def.height) * 0.4)
        for (const p of packs) expect(Math.sqrt(dist2(arrival, p)), at).toBeGreaterThan(12)
        const hint = openHint(arrival, exit, sites)
        expect(hint.length, hint).toBeLessThanOrEqual(50)
        if (hint.includes('near')) expect(sites.some((s) => dist2(s.at, exit) <= BY_THE_WAY[1] ** 2), at).toBe(true)
      }
    }, 60_000)
  }
}
