import { readFileSync, readdirSync } from 'fs'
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
import { FIRE_CLEARANCE, MAX_BURNING_HOUSES, RAID_WAVES, RAID_WAVE_SIZE, SIEGE_ENV, TOWN_FIRE, houseSize, raiders } from '../src/generator/levels/siege'
import { townSpots } from '../src/generator/levels/town'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 3, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
type Built = ReturnType<typeof gen>
const level = (r: Built, end: string) => readLevel(r.files.find((f) => f.path.endsWith(end))!.content).level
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
    expect(sent).toHaveLength(3 * RAID_WAVES * RAID_WAVE_SIZE)
    const mine = new Set(r.summary.acts.flatMap((a) => HW2_ENEMY_RACES[a.race].units))
    for (const s of sent) expect(mine.has(param(s, 'UnitType') as string)).toBe(true)
    for (const race of Object.keys(HW2_ENEMY_RACES)) expect(raiders(race).length, race).toBeGreaterThan(0)
  })

  it('raids each act\'s own town with a town per act', () => {
    const r = gen({ burningTown: true, hub: 'acts', town: 'square' })
    for (const f of ['/town.lvl', '/act2_town.lvl', '/act3_town.lvl']) {
      const l = level(r, f)
      expect(l.scripts.filter((s) => /^raid \d+$/.test(s.label ?? ''))).toHaveLength(1)
      expect(l.units.filter((u) => u.path === TOWN_FIRE).length).toBeGreaterThanOrEqual(4)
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
      stock.prefabs.push({ path: 'prefabs/misc/tree_oak_apple.pfb', x: area.x0 + 32, y: area.y0 + 32 }, { path: 'prefabs/houses/tavern_1.pfb', x: area.x0, y: area.y0 })
      const text = renderLevel(stock)
      const town = (burningTown: boolean) => gen({ burningTown, town: t.id }).patches.find((p): p is TownImport => p.kind === 'town')!
      const plain = importTown(town(false), text)
      const lit = importTown(town(true), text)
      if (!plain.ok || !lit.ok) throw new Error('no town')
      const fires = readLevel(lit.content).level.units.filter((u) => u.path === TOWN_FIRE)
      expect(plain.content).not.toContain(TOWN_FIRE)
      expect(plain.content).toContain('tree_oak_apple')
      expect(lit.content).not.toContain('tree_oak_apple')
      expect(fires.length, t.id).toBeGreaterThan(0)
      expect(fires.length).toBeLessThanOrEqual(2 * MAX_BURNING_HOUSES)
      for (const f of fires) for (const s of townSpots(t.layout)) expect(Math.hypot(f.x - s.x, f.y - s.y)).toBeGreaterThanOrEqual(FIRE_CLEARANCE)
      const all = readLevel(lit.content).level
      const ids = [...all.units.map((u) => u.id), ...all.scripts.map((s) => s.id)]
      expect(new Set(ids).size).toBe(ids.length)
    }
    expect(houseSize('prefabs/houses/house_stone_3_288x96.pfb')).toEqual({ w: 288, h: 96 })
    expect(houseSize('prefabs/houses/tavern_1.pfb')).toBeNull()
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
