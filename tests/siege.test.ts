import { existsSync, readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign, parseParameters } from '../src/generator'
import type { CampaignParameters, TownImport } from '../src/generator'
import { STOCK_TOWNS } from '../src/generator/catalog/stockTowns'
import { hw2AssetExists } from '../src/generator/catalog/assets'
import { HW2_ENEMY_RACES } from '../src/generator/catalog/hw2Assets.generated'
import { readLevel } from '../src/generator/hw2/levelReader'
import { renderLevel } from '../src/generator/hw2/levelWriter'
import { Hw2Level } from '../src/generator/hw2/model'
import type { Hw2Script } from '../src/generator/hw2/model'
import { importTown } from '../src/generator/hw2/townImport'
import { houseFires } from '../src/generator/catalog/houseFires'
import { fireUnit } from '../src/generator/hw2/fireFiles'
import { FIRE_CLEARANCE, RAID_WAVES, SIEGE_ENV, TOWN_FIRE, raidLeader, raiders } from '../src/generator/levels/siege'
import { townSpots } from '../src/generator/levels/town'
import { HW2_ROOT } from './hw2Install'
import { UnitShapes } from './walkability'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 3, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
type Built = ReturnType<typeof gen>
const level = (r: Built, end: string) => readLevel(r.files.find((f) => f.path.endsWith(end))!.content).level
const startOf = (u: { state?: Hw2Level['units'][number]['state'] }): unknown => u.state?.['start']?.value
const param = (s: Hw2Script, name: string): unknown => s.params.find((p) => p.name === name)?.value

/** enter a town with these Run flags set: the raid that starts, or null; sets its flag */
function enter(scripts: readonly Hw2Script[], flags: Set<string>): string | null {
  const byId = new Map(scripts.map((s) => [s.id, s]))
  let raid: string | null = null
  const run = (s: Hw2Script): void => {
    if (/^raid \d+$/.test(s.label ?? '')) raid = s.label!
    if (s.cls === 'SetFlag') flags.add(param(s, 'Flag') as string)
    if (s.cls === 'CheckFlag') for (const t of (param(s, flags.has(param(s, 'Flag') as string) ? 'OnTrue' : 'OnFalse') as number[] | undefined) ?? []) run(byId.get(t)!)
    for (const [t] of s.connections) run(byId.get(t)!)
  }
  run(scripts.find((s) => s.label === 'guidance')!)
  return raid
}

describe('the burning town', () => {
  it('is off by default, and changes only the towns and the words', () => {
    expect(DEFAULT_PARAMETERS.burningTown).toBe(false)
    const others = (r: Built) => r.files.filter((f) => f.path.endsWith('.lvl') && !/town\.lvl$/.test(f.path)).map((f) => f.content)
    expect(others(gen({ burningTown: true, hub: 'acts' }))).toEqual(others(gen({ hub: 'acts' })))
  })

  it('is raided once per act, by the furthest open act only, and never again on coming back', () => {
    const r = gen({ burningTown: true })
    const { scripts, environment } = level(r, '/town.lvl')
    expect(environment).toBe(SIEGE_ENV)
    const flags = new Set<string>()
    expect(enter(scripts, flags)).toBe('raid 1')
    expect(enter(scripts, flags)).toBeNull()
    // two acts opened without coming home: only the newer raid, and the older never catches up
    flags.add('hw2cg_42_act1_cleared').add('hw2cg_42_act2_cleared')
    expect(enter(scripts, flags)).toBe('raid 3')
    expect(enter(scripts, flags)).toBeNull()
  })

  it('sends the act\'s own rank and file', () => {
    const r = gen({ burningTown: true })
    const { scripts } = level(r, '/town.lvl')
    const sent = scripts.filter((s) => s.label === 'raider')
    expect(sent).toHaveLength(3 * RAID_WAVES.reduce((a, b) => a + b, 0))
    const mine = new Set(r.summary.acts.flatMap((a) => HW2_ENEMY_RACES[a.race].units))
    for (const s of sent) expect(mine.has(param(s, 'UnitType') as string)).toBe(true)
    for (const race of Object.keys(HW2_ENEMY_RACES)) {
      expect(raiders(race).length, race).toBeGreaterThan(0)
      expect(HW2_ENEMY_RACES[race].units, race).toContain(raidLeader(race))
    }
  })

  it('leaves the fight to the party: the soldiers come after the last wave, and few of them', () => {
    const { scripts } = level(gen({ burningTown: true }), '/town.lvl')
    const byId = new Map(scripts.map((s) => [s.id, s]))
    for (const go of scripts.filter((s) => /^raid \d+$/.test(s.label ?? ''))) {
      const at = (label: RegExp) => go.connections.filter(([t]) => label.test(byId.get(t)!.label ?? '')).map(([, delay]) => delay ?? 0)
      const help = at(/, help$/)
      expect(at(/, wave \d+$/)).toHaveLength(RAID_WAVES.length)
      expect(help).toHaveLength(1)
      expect(help[0]).toBeGreaterThan(Math.max(...at(/, wave \d+$/)))
      expect(at(/^kingdom$/)).toEqual([])
      const soldiers = byId.get(go.connections.find(([t]) => /, help$/.test(byId.get(t)!.label ?? ''))![0])!.connections.filter(([t]) => byId.get(t)!.label === 'kingdom')
      expect(soldiers.length).toBeGreaterThanOrEqual(1)
      expect(soldiers.length).toBeLessThanOrEqual(3)
    }
  })

  it('ships its fire as a unit of its own, without collision or damage, out of pieces the game has', () => {
    const own = (r: Built) => r.files.filter((f) => f.path.startsWith('doodads/'))
    expect(own(gen())).toEqual([])
    const files = own(gen({ burningTown: true }))
    expect(files.map((f) => f.path).sort()).toEqual(['doodads/hw2cg_42/fire.unit', 'doodads/hw2cg_42/flames.effect'])
    for (const f of files) {
      expect(f.content).not.toMatch(/collision|behavior/)
      for (const m of f.content.matchAll(/(?:src|texture)="([^"?]+)/g)) expect(files.some((o) => o.path === m[1]) || hw2AssetExists(m[1]) || /\.(effect|png)$/.test(m[1]), m[1]).toBe(true)
    }
  })

  it('raids each act\'s own town with a town per act', () => {
    const r = gen({ burningTown: true, hub: 'acts', town: 'square' })
    for (const f of ['/town.lvl', '/act2_town.lvl', '/act3_town.lvl']) {
      const l = level(r, f)
      expect(l.scripts.filter((s) => /^raid \d+$/.test(s.label ?? ''))).toHaveLength(1)
      const fires = l.units.filter((u) => u.path === TOWN_FIRE)
      expect(fires.length).toBeGreaterThanOrEqual(4)
      // a campfire lies unlit unless told otherwise [IN-GAME 2026-12-31, row F31]
      for (const u of fires) expect(startOf(u)).toBe('on')
      expect(enter(l.scripts, new Set())).toBe('raid 1')
    }
  })

  it('sets a stock town\'s houses on fire at install time, clear of every service', () => {
    expect(hw2AssetExists(TOWN_FIRE)).toBe(true)
    for (const t of STOCK_TOWNS) {
      const area = t.layout.area!
      const stock = new Hw2Level('effects/env/outside.env')
      stock.gameMode = { cls: 'WorldGameMode' }
      stock.tileCells = [{ x: (area.x0 + area.x1) / 2, y: (area.y0 + area.y1) / 2, datasets: [{ tileset: 'tilesets/grass_1_default.tileset', rle: '' }] }]
      for (let i = 0; i < 120; i++) stock.addUnit('doodads/generic/gravestone.unit', area.x0 + i, area.y0)
      // a house right on top of every service, and a crowd of others
      for (const p of townSpots(t.layout)) stock.prefabs.push({ path: 'prefabs/houses/house_stone_1_96x96_s.pfb', x: p.x - 40, y: p.y - 48 })
      for (let i = 0; i < 20; i++) stock.prefabs.push({ path: 'prefabs/houses/house_stone_3_224x128.pfb', x: area.x0 + 30 * i, y: area.y1 - 80 })
      // a town with its own unlit campfire, and trees on top of services and elsewhere
      stock.addUnit(TOWN_FIRE, area.x0 + 64, area.y1 - 16)
      for (const p of townSpots(t.layout)) stock.addUnit('doodads/terrain/tree_fir.unit', p.x, p.y + 60)
      for (let i = 0; i < 20; i++) stock.addUnit('doodads/terrain/tree_fir.unit', area.x0 + 30 * i, area.y0 + 90)
      stock.prefabs.push({ path: 'prefabs/misc/tree_oak_apple.pfb', x: area.x0 + 32, y: area.y0 + 32 }, { path: 'prefabs/houses/tavern_1.pfb', x: area.x0, y: area.y0 })
      const text = renderLevel(stock)
      const town = (burningTown: boolean) => gen({ burningTown, town: t.id }).patches.find((p): p is TownImport => p.kind === 'town')!
      const plain = importTown(town(false), text)
      const lit = importTown(town(true), text)
      if (!plain.ok || !lit.ok) throw new Error('no town')
      const units = readLevel(lit.content).level.units
      const camps = units.filter((u) => u.path === TOWN_FIRE)
      const flames = units.filter((u) => u.path === fireUnit('hw2cg_42'))
      expect(plain.content).not.toContain('/fire.unit')
      expect(readLevel(plain.content).level.units.filter((u) => u.path === TOWN_FIRE).map(startOf)).toEqual([undefined])
      for (const u of camps) expect(startOf(u)).toBe('on')
      expect(plain.content).toContain('tree_oak_apple')
      expect(lit.content).not.toContain('tree_oak_apple')
      for (const scene of ['wall', 'heart', 'tree']) expect(flames.filter((u) => startOf(u) === scene).length, `${t.id} ${scene}`).toBeGreaterThan(0)
      // where the flames are drawn: on a wall's top, or up a tree
      const drawn = flames.flatMap((u) => (startOf(u) === 'tree' ? [0, -40, -80] : [0, -40]).map((dy) => ({ x: u.x, y: u.y - (startOf(u) === 'tree' ? 1 : 0) + dy })))
      for (const f of [...drawn, ...camps.slice(1)]) for (const s of townSpots(t.layout)) expect(Math.hypot(f.x - s.x, f.y - s.y)).toBeGreaterThanOrEqual(FIRE_CLEARANCE)
      const all = readLevel(lit.content).level
      const ids = [...all.units.map((u) => u.id), ...all.scripts.map((s) => s.id)]
      expect(new Set(ids).size).toBe(ids.length)
    }
    expect(houseFires('prefabs/houses/house_stone_3_288x96.pfb')).toHaveLength(12)
    expect(houseFires('prefabs/houses/tavern_1.pfb')).toHaveLength(13)
    expect(houseFires('prefabs/houses/church.pfb')).toBeNull()
  })
})

const assets = join(HW2_ROOT ?? '', 'unpacked_assets_137')
describe.skipIf(HW2_ROOT === null)('the burning town, against the game files', () => {
  it('burns every house and tavern of the game on its walls', () => {
    const shapes = new UnitShapes(assets)
    const houses = readdirSync(join(assets, 'prefabs/houses')).filter((f) => /^(house|tavern)_/.test(f))
    expect(houses.length).toBeGreaterThan(30)
    for (const f of houses) {
      const tiles = houseFires(`prefabs/houses/${f}`)
      expect(tiles, f).not.toBeNull()
      const { level } = readLevel(readFileSync(join(assets, 'prefabs/houses', f), 'utf-8'))
      const walls = [...level.units, ...level.statics].filter((u) => u.path.startsWith('doodads/walls/')).flatMap((u) => shapes.shapes(u.path, startOf(u) as string | undefined).flatMap((s) => (s.kind === 'circle' ? [] : [s.pts.map((p) => [p[0] + u.x, p[1] + u.y])])))
      for (const [x, y] of tiles!) {
        const [px, py] = [(x + 0.5) * 16, (y + 0.5) * 16]
        expect(walls.some((w) => px >= Math.min(...w.map((p) => p[0])) && px <= Math.max(...w.map((p) => p[0])) && py >= Math.min(...w.map((p) => p[1])) && py <= Math.max(...w.map((p) => p[1]))), `${f}: no wall at ${x},${y}`).toBe(true)
      }
    }
  })

  it('lights campfires the way the game does, and draws with effects it has', () => {
    expect(/<scenes([^>]*)>/.exec(readFileSync(join(assets, TOWN_FIRE), 'utf-8'))![1]).toMatch(/\son="on"/)
    for (const f of gen({ burningTown: true }).files.filter((f) => f.path.startsWith('doodads/'))) {
      for (const m of f.content.matchAll(/(?:src|texture)="([^"?]+)/g)) if (!m[1].startsWith('doodads/hw2cg_')) expect(existsSync(join(assets, m[1])), m[1]).toBe(true)
    }
  })
})

describe('the ready-made campaigns (demos/)', () => {
  const dir = join(__dirname, '..', 'demos')
  const files = readdirSync(dir).filter((f) => f.endsWith('.txt'))
  it('has some, each with a seed of its own', () => {
    const seeds = files.map((f) => {
      const p = parseParameters(readFileSync(join(dir, f), 'utf-8'))
      return p.ok ? p.seed : p.errors.join()
    })
    expect(files.length).toBeGreaterThanOrEqual(3)
    expect(seeds.every((s) => typeof s === 'number')).toBe(true)
    expect(new Set(seeds).size).toBe(files.length)
  })
  it.each(files)('%s generates without a problem, the same every time', (f) => {
    const p = parseParameters(readFileSync(join(dir, f), 'utf-8'))
    if (!p.ok) throw new Error(p.errors.join('\n'))
    const [a, b] = [generateCampaign(p.params, p.seed), generateCampaign(p.params, p.seed)]
    if (!a.ok) throw new Error(a.errors.join('\n'))
    expect(a).toEqual(b)
  })
})
