import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { hw2AssetExists } from '../src/generator/catalog/assets'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { planCampaign } from '../src/generator/campaign'
import { checkScenario, exitTargets, levelStarts } from '../src/generator/check'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level } from '../src/generator/hw2/model'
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
  ['cave', 'cave'],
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

  it('put an oasis off the trail: a fenced pool ringed with palms', () => {
    const fenceCount = (l: Hw2Level) => l.units.filter((u) => u.path === ':Physics_Rectangle' && u.state?.['sensor']?.value === false).length
    for (let seed = 1; seed <= 12; seed++) {
      const zone = buildOutdoorZone(new Rand(seed), { ...spec('desert', 'neck', 'neck'), oasis: true })
      expect(zone, `seed ${seed}`).not.toBeNull()
      const lvl = zone!.level
      const tilesets = new Set(lvl.tileCells.flatMap((c) => c.datasets.map((d) => d.tileset)))
      expect(tilesets.has('tilesets/water_clear.tileset'), `seed ${seed}`).toBe(true)
      expect(tilesets.has('tilesets/grass_1_sparse.tileset')).toBe(true)
      expect(lvl.units.filter((u) => u.path === 'doodads/terrain/tree_palm.unit').length).toBeGreaterThanOrEqual(3)
      // the pool is fenced past its first row: a fence run sits on water
      const water = lvl.tileCells.flatMap((c) => c.datasets.filter((d) => d.tileset === 'tilesets/water_clear.tileset').map(() => c))
      expect(water.length).toBeGreaterThan(0)
      expect(fenceCount(lvl)).toBeGreaterThan(20)
    }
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
      for (const t of [b.trail, ...b.patches, ...(b.ground2 === undefined ? [] : [b.ground2]), ...(b.ground2Edge === undefined ? [] : [b.ground2Edge])]) {
        expect(layerOf(t), `${id}: ${t} over ${b.ground}`).toBeGreaterThan(ground)
      }
      if (b.ground2 !== undefined) expect(layerOf(b.trail), `${id}: trail over ${b.ground2}`).toBeGreaterThan(layerOf(b.ground2))
      if (b.ground2 !== undefined && b.ground2Edge !== undefined) {
        expect(layerOf(b.ground2Edge), `${id}: ${b.ground2Edge} over ${b.ground2}`).toBeGreaterThan(layerOf(b.ground2))
      }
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

describe('the campaign: starts and act zones', () => {
  const run = (params: Partial<CampaignParameters>, seed = 42) => {
    const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 2, floorsPerAct: 2, ...params }, seed)
    if (!r.ok) throw new Error(r.errors.join('\n'))
    const levels = new Map(r.files.filter((f) => f.path.endsWith('.lvl')).map((f) => [f.path.replace('levels/hw2cg_42/', '').replace('.lvl', ''), readLevel(f.content).level]))
    const info = r.files.find((f) => f.path === 'info.xml')!.content
    return { r, levels, info }
  }
  const targets = (l: Hw2Level | undefined) => exitTargets(l!).map((t) => `${t.level.replace('levels/hw2cg_42/', '')}@${t.startId}`)
  const starts = (l: Hw2Level | undefined) => [...levelStarts(l!)].sort()
  const startsQuest = (l: Hw2Level | undefined) => l!.scripts.some((s) => s.cls === 'CheckQuest' && s.params.some((p) => p.kind === 'string' && p.value === 'hw2cg_42_mq_town'))

  it('opens each start the right way, into the town, starting "Find <town>"', () => {
    const beach = run({ start: 'beach', actZones: false })
    expect(beach.info).toContain('Shipwrecked near')
    expect(beach.levels.get('start')!.gameMode?.cls).toBe('WorldGameMode')
    expect(beach.levels.get('start')!.units.some((u) => u.path === 'doodads/generic/boat.unit')).toBe(true)
    expect(targets(beach.levels.get('start'))).toEqual(['town.lvl@from_start'])
    expect(startsQuest(beach.levels.get('start'))).toBe(true)

    const desert = run({ start: 'desert', actZones: false })
    expect(desert.info).toContain('Lost in the desert')
    expect(desert.levels.get('start')!.environment).toBe(BIOMES.desert.env)
    expect(desert.levels.get('start')!.tileCells.some((c) => c.datasets.some((d) => d.tileset === 'tilesets/water_clear.tileset'))).toBe(true)
    expect(startsQuest(desert.levels.get('start'))).toBe(true)

    const escape = run({ start: 'escape', actZones: false })
    expect(escape.info).toContain('Escape from the cells')
    const cells = escape.levels.get('start')!
    expect(cells.gameMode?.cls).toBe('DungeonGameMode')
    expect(starts(cells)).toContain('')
    expect(startsQuest(cells)).toBe(true)
    // no way back up: only the deeper exit, out to the surface
    expect(targets(cells)).toEqual(['start_surface.lvl@zone_arrival'])
    const surface = escape.levels.get('start_surface')!
    expect(surface.gameMode?.cls).toBe('WorldGameMode')
    expect(targets(surface).sort()).toEqual(['start.lvl@random_secondary-instance', 'town.lvl@from_start'])
  })

  it('draws every start over the seeds when random, and keeps the rest of the plan as it was', () => {
    const kinds = new Set<string>()
    for (let seed = 0; seed < 40; seed++) kinds.add(planCampaign({ ...DEFAULT_PARAMETERS, start: 'random' }, seed).start.kind)
    expect([...kinds].sort()).toEqual(['beach', 'desert', 'escape', 'road'])
    // the start and zone draws come last: acts, rooms and bosses don't move
    const strip = (p: ReturnType<typeof planCampaign>) => JSON.stringify(p.acts.map((a) => ({ ...a, zone: null })))
    for (const seed of [1, 42, 777]) {
      const a = planCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false }, seed)
      const b = planCampaign({ ...DEFAULT_PARAMETERS, start: 'random', actZones: true }, seed)
      expect(strip(b)).toBe(strip(a))
      expect(b.townName).toBe(a.townName)
    }
  })

  it('puts an outdoor zone before each act: in and out by cave mouths, and back the way you came', () => {
    const { levels } = run({ start: 'road', actZones: true, startTier: 'adept' })
    expect(targets(levels.get('town')).filter((t) => t.startsWith('act'))).toEqual(['act1_outside.lvl@zone_arrival', 'act2_outside.lvl@zone_arrival'])
    const zone = levels.get('act1_outside')!
    expect(zone.gameMode?.cls).toBe('WorldGameMode')
    expect(targets(zone).sort()).toEqual(['act1_floor1.lvl@random-instance', 'town.lvl@from_act'])
    expect(starts(zone)).toEqual(['zone_arrival', 'zone_from_below'])
    // going down into the act is fresh, as the town's hole was
    const down = zone.scripts.find((s) => s.cls === 'AllPlayersLevelExit' && s.params.some((p) => p.kind === 'string' && p.value.endsWith('act1_floor1.lvl')))!
    expect(down.params.some((p) => p.name === 'ResetLevel' && p.kind === 'bool' && p.value)).toBe(true)
    // the act's first floor leads back up to the zone; the arena onward to the next act's zone
    expect(targets(levels.get('act1_floor1'))).toContain('act1_outside.lvl@zone_from_below')
    expect(targets(levels.get('act1_boss'))).toContain('act2_outside.lvl@zone_arrival')
    // the act is reached in its zone; a late joiner there catches up to the act's tier
    expect(zone.scripts.some((s) => s.cls === 'SetFlag' && s.params.some((p) => p.kind === 'string' && p.value === 'hw2cg_42_act1_reached'))).toBe(true)
    expect(zone.scripts.some((s) => s.label === 'tier catch-up')).toBe(true)
    // act 1's way in finishes the town quest, once: in the zone, not again on the floor below
    const finishesTown = (name: string) => levels.get(name)!.scripts.some((s) => s.cls === 'SetQuest' && s.label === 'finish hw2cg_42_mq_town')
    expect(['act1_outside', 'act1_floor1', 'act2_outside'].map(finishesTown)).toEqual([true, false, false])
    // no biome twice in a row
    const plan = planCampaign({ ...DEFAULT_PARAMETERS, acts: 8, actZones: true }, 42)
    for (let i = 1; i < plan.acts.length; i++) expect(plan.acts[i].zone!.biome).not.toBe(plan.acts[i - 1].zone!.biome)
  })

  it('is deterministic with zones and every start', () => {
    for (const start of ['road', 'beach', 'escape', 'desert'] as const) {
      const a = generateCampaign({ ...DEFAULT_PARAMETERS, start, actZones: true }, 9)
      const b = generateCampaign({ ...DEFAULT_PARAMETERS, start, actZones: true }, 9)
      expect(a.ok && b.ok).toBe(true)
      if (a.ok && b.ok) expect(b.files).toEqual(a.files)
    }
  })

  it('rejects an unknown start', () => {
    expect(generateCampaign({ ...DEFAULT_PARAMETERS, start: 'volcano' as never }, 1).ok).toBe(false)
  })
})
