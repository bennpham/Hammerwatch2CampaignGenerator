import { expect, it } from 'vitest'
import { hw2AssetExists } from '../../src/generator/catalog/assets'
import { Rand } from '../../src/generator/core/rand'
import { buildOutdoorZone } from '../../src/generator/levels/outdoorZone'
import type { ZoneArrival, ZoneExit } from '../../src/generator/levels/outdoorZone'
import { BIOMES } from '../../src/generator/outdoor/biomes'
import type { BiomeId } from '../../src/generator/outdoor/biomes'

const KINDS: Array<[ZoneArrival, ZoneExit]> = [
  ['neck', 'neck'],
  ['cave', 'cave'],
  ['neck', 'cave'],
  ['cave', 'neck'],
  ['beach', 'neck'],
  ['beach', 'cave']
]

/** Zones of a biome for every arrival and exit over six seeds: they build, and only emit assets that exist. */
export function zoneSweep(biome: BiomeId): void {
  it(`${biome}: builds for every arrival and exit over many seeds`, () => {
    for (const [arrival, exit] of KINDS) {
      for (let seed = 1; seed <= 6; seed++) {
        const at = `${biome} ${arrival}→${exit} seed ${seed}`
        const zone = buildOutdoorZone(new Rand(seed * 101), {
          biome: BIOMES[biome],
          arrival,
          exit,
          target: { level: 'levels/t/next.lvl', startId: 'from_prev' },
          arrivalStartId: 'from_prev',
          defaultStart: true,
          title: 'Zone',
          text: 'Zone',
          race: 'beetle',
          packs: 3
        })
        expect(zone, at).not.toBeNull()
        const lvl = zone!.level
        const missing = [...lvl.units.map((u) => u.path), ...lvl.tileCells.flatMap((c) => c.datasets.map((d) => d.tileset)), lvl.environment ?? ''].filter((p) => !hw2AssetExists(p))
        expect([...new Set(missing)], at).toEqual([])
        expect(lvl.gameMode?.cls).toBe('WorldGameMode')
        // one arrival (plus the default), one exit
        expect(lvl.scripts.filter((s) => s.cls === 'LevelStart')).toHaveLength(2)
        expect(lvl.scripts.filter((s) => s.cls === 'AllPlayersLevelExit')).toHaveLength(1)
        expect(lvl.scripts.filter((s) => s.cls === 'EnemyPlacement')).toHaveLength(3)
      }
    }
  }, 60_000)
}
