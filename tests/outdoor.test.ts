import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { hw2AssetExists } from '../src/generator/catalog/assets'
import { checkScenario } from '../src/generator/check'
import { Rand } from '../src/generator/core/rand'
import { renderLevel } from '../src/generator/hw2/levelWriter'
import { buildOutdoorZone } from '../src/generator/levels/outdoorZone'
import type { OutdoorZoneSpec, ZoneArrival, ZoneExit } from '../src/generator/levels/outdoorZone'
import { BIOMES, BIOME_IDS } from '../src/generator/outdoor/biomes'
import type { BiomeId } from '../src/generator/outdoor/biomes'
import { CLIFF_SETS, COAST_PIECE_NAMES, coastUnits } from '../src/generator/outdoor/coast'
import { HW2_ROOT, assetFile } from './hw2Install'

const spec = (biome: BiomeId, arrival: ZoneArrival, exit: ZoneExit): OutdoorZoneSpec => ({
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

const KINDS: Array<[ZoneArrival, ZoneExit]> = [
  ['neck', 'neck'],
  ['neck', 'cave'],
  ['cave', 'neck'],
  ['beach', 'neck'],
  ['beach', 'cave']
]

describe('outdoor zones', () => {
  it('are deterministic: same seed, same file', () => {
    const a = buildOutdoorZone(new Rand(11), spec('highlands', 'neck', 'cave'))!
    const b = buildOutdoorZone(new Rand(11), spec('highlands', 'neck', 'cave'))!
    expect(renderLevel(a.level)).toBe(renderLevel(b.level))
    const c = buildOutdoorZone(new Rand(12), spec('highlands', 'neck', 'cave'))!
    expect(renderLevel(c.level)).not.toBe(renderLevel(a.level))
  })

  it('build for every biome, arrival and exit over many seeds, and only emit assets that exist', () => {
    for (const biome of BIOME_IDS) {
      for (const [arrival, exit] of KINDS) {
        for (let seed = 1; seed <= 6; seed++) {
          const zone = buildOutdoorZone(new Rand(seed * 101), spec(biome, arrival, exit))
          expect(zone, `${biome} ${arrival}→${exit} seed ${seed}`).not.toBeNull()
          const lvl = zone!.level
          const missing = [
            ...lvl.units.map((u) => u.path),
            ...lvl.tileCells.flatMap((c) => c.datasets.map((d) => d.tileset)),
            lvl.environment ?? ''
          ].filter((p) => !hw2AssetExists(p))
          expect([...new Set(missing)], `${biome} ${arrival}→${exit}`).toEqual([])
          expect(lvl.gameMode?.cls).toBe('WorldGameMode')
          // one arrival (plus the default), one exit
          expect(lvl.scripts.filter((s) => s.cls === 'LevelStart')).toHaveLength(2)
          expect(lvl.scripts.filter((s) => s.cls === 'AllPlayersLevelExit')).toHaveLength(1)
          expect(lvl.scripts.filter((s) => s.cls === 'EnemyPlacement')).toHaveLength(3)
        }
      }
    }
  })

  it('pass the scenario checks as a chain', () => {
    const a = buildOutdoorZone(new Rand(3), { ...spec('coast', 'beach', 'cave'), target: { level: 'levels/t/b.lvl', startId: 'from_prev' } })!
    const b = buildOutdoorZone(new Rand(4), { ...spec('woods', 'cave', 'neck'), target: { level: 'levels/t/a.lvl', startId: 'from_prev' } })!
    expect(
      checkScenario(
        [
          { path: 'levels/t/a.lvl', level: a.level },
          { path: 'levels/t/b.lvl', level: b.level }
        ],
        { startLevels: ['levels/t/a.lvl'] }
      )
    ).toEqual([])
  })

  it('put a cave mouth in the outcrop, with its sensor in the doorway', () => {
    const zone = buildOutdoorZone(new Rand(5), spec('desert', 'neck', 'cave'))!
    const doors = zone.level.units.filter((u) => u.path === 'doodads/cliffs/basalt/_exit_s.unit')
    expect(doors).toHaveLength(1)
    const exit = zone.level.scripts.find((s) => s.cls === 'AllPlayersLevelExit')!
    const area = exit.params.find((p) => p.name === 'Areas')!
    const sensor = zone.level.units.find((u) => area.kind === 'ids' && u.id === area.value[0])!
    // as the stock randomcave_entrance_*_s_setup.pfb: centred on the 32-px door, 12 px up, radius 12
    expect(sensor.path).toBe(':Physics_Circle')
    expect([sensor.x - doors[0].x, sensor.y - doors[0].y]).toEqual([16, -12])
  })

  it('fence the low ground with solid rectangles that let shots through', () => {
    const zone = buildOutdoorZone(new Rand(6), spec('snow', 'neck', 'neck'))!
    const fences = zone.level.units.filter((u) => u.path === ':Physics_Rectangle' && u.state?.['sensor']?.value === false)
    expect(fences.length).toBeGreaterThan(20)
    for (const f of fences) expect(f.state?.['shot-through']?.value).toBe(true)
  })
})

describe('cliff pieces', () => {
  it('every set ships every piece, and the cave mouth', () => {
    for (const set of CLIFF_SETS) {
      for (const piece of [...COAST_PIECE_NAMES, '_exit_s']) expect(hw2AssetExists(`doodads/cliffs/${set}/${piece}.unit`), `${set}/${piece}`).toBe(true)
    }
  })

  it('a rectangle gets corners, paired faces and no gaps', () => {
    const inRect = (x: number, y: number) => x >= 2 && x <= 11 && y >= 2 && y <= 7
    const pieces = coastUnits('basalt', 16, 12, inRect).map((p) => p.piece)
    expect(pieces.filter((p) => ['nw', 'ne', 'sw', 'se'].includes(p)).sort()).toEqual(['ne', 'nw', 'se', 'sw'])
    // 10 wide: 8 cells between the corners → four 32-px pieces on each long side
    expect(pieces.filter((p) => p === 'n_32')).toHaveLength(4)
    expect(pieces.filter((p) => p === 's_32')).toHaveLength(4)
    // 6 high: 4 cells between the corners → two 32-px pieces on each short side
    expect(pieces.filter((p) => p === 'e_32')).toHaveLength(2)
    expect(pieces.filter((p) => p === 'w_32')).toHaveLength(2)
  })
})

describe.skipIf(HW2_ROOT === null)('biome tile layers (the game install)', () => {
  const layers = new Map<string, number>()
  const layerOf = (tileset: string): number => {
    if (layers.size === 0) {
      for (const m of assetFile('tilesets/layers.inc').matchAll(/%replace\s+"([A-Z0-9_]+)"\s+"(-?\d+)"/g)) layers.set(m[1], Number(m[2]))
    }
    const name = /layer="([^"]+)"/.exec(assetFile(tileset))![1]
    return /^-?\d+$/.test(name) ? Number(name) : layers.get(name)!
  }

  it('draw every trail, patch and second ground over the ground', () => {
    for (const id of BIOME_IDS) {
      const b = BIOMES[id]
      const ground = layerOf(b.ground)
      for (const t of [b.trail, ...b.patches, ...(b.ground2 === undefined ? [] : [b.ground2])]) {
        expect(layerOf(t), `${id}: ${t} over ${b.ground}`).toBeGreaterThan(ground)
      }
      if (b.ground2 !== undefined) expect(layerOf(b.trail), `${id}: trail over ${b.ground2}`).toBeGreaterThan(layerOf(b.ground2))
    }
  })
})

describe.skipIf(HW2_ROOT === null)('biome scatter (the game install)', () => {
  /** every file under `dir` ending in one of `exts` */
  const files = (dir: string, exts: string[]): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name), exts) : exts.some((x) => e.name.endsWith(x)) ? [join(dir, e.name)] : []
    )

  it('only uses props a stock level or prefab places (O5: the unused tree_oak_shadowed drew pink)', () => {
    const stock = [
      ...files(join(HW2_ROOT!, 'scenarios', 'hammerwatch2', 'levels'), ['.lvl']),
      ...files(join(HW2_ROOT!, 'unpacked_assets_137', 'prefabs'), ['.pfb'])
    ]
    const wanted = new Set(BIOME_IDS.flatMap((id) => [...BIOMES[id].clumps, ...BIOMES[id].cover, ...(BIOMES[id].lowScatter ?? [])]).map((e) => e.path))
    const seen = new Set<string>()
    for (const file of stock) {
      const text = readFileSync(file, 'utf-8')
      for (const p of wanted) if (!seen.has(p) && text.includes(p)) seen.add(p)
      if (seen.size === wanted.size) break
    }
    expect([...wanted].filter((p) => !seen.has(p))).toEqual([])
  }, 60000)
})
