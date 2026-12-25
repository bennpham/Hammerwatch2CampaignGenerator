import { existsSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../../src/generator'
import { readLevel } from '../../src/generator/hw2/levelReader'
import { actTownLayout } from '../../src/generator/levels/actTown'
import { buildTown } from '../../src/generator/levels/town'
import { BIOMES, BIOME_IDS } from '../../src/generator/outdoor/biomes'
import { HW2_ROOT } from '../hw2Install'
import { UnitShapes, walkMap } from '../walkability'

const ASSETS = join(HW2_ROOT ?? '', 'unpacked_assets_137')

/** The act town, walked on the install's own collision shapes, on every biome's ground. */
describe.skipIf(HW2_ROOT === null || !existsSync(ASSETS))('act towns, walked', () => {
  const shapes = new UnitShapes(ASSETS)
  it.each([...BIOME_IDS])('%s: every service is free and in walking reach, and the wall is closed', (biome) => {
    const layout = actTownLayout(BIOMES[biome])
    const { width, height } = layout.built!
    const lvl = buildTown(
      { title: 'T', text: 'T', respawnName: '.t', reachedFlag: 't', questGiver: { unit: 'actors/npcs/x.unit', label: 'x', markWhileInactive: null }, shop: { title: 's', description: 's', keeper: 'actors/npcs/k.unit', tiers: [{ shopId: 'donnie_shop', flag: null }] }, waystoneAgency: 'w', folk: [], entrances: [] },
      layout
    )
    const M = 64
    const services = /generic\/(counter_wood|well|obelisk|exit_hole)\.unit$|^actors\//
    const area = { x0: -M, y0: -M, x1: width * 16 + M, y1: height * 16 + M }
    const map = walkMap(ASSETS, area, lvl.units.filter((u) => !services.test(u.path)), lvl.prefabs, shapes)
    const reach = map.reach(layout.fromStart.x, layout.fromStart.y)
    const spots: Array<[string, { x: number; y: number }, number]> = [
      ['townReturn', layout.townReturn, 16], ['fromAct', layout.fromAct, 16], ['entrance', layout.entrance, 24], ['waystone', layout.waystone, 24], ['well', layout.well, 24],
      ['shop', layout.shop, 24], ['shop front', { x: layout.shop.x, y: layout.shop.y + 28 }, 16], ['giver', layout.giver, 16], ['trainer', layout.trainer, 16],
      ...layout.folk.map((p, i): [string, { x: number; y: number }, number] => [`folk ${i + 1}`, p, 16])
    ]
    const bad: string[] = []
    for (const [name, p, r] of spots) for (let dy = -r; dy <= r; dy += 8) for (let dx = -r; dx <= r; dx += 8) if (Math.hypot(dx, dy) <= r && reach[map.index(p.x + dx, p.y + dy)] !== 1) bad.push(`${name}: blocked by ${dx},${dy}`)
    const people = [['fromStart', layout.fromStart, 16] as [string, { x: number; y: number }, number], ...spots].filter(([n]) => n !== 'shop front')
    people.forEach(([a, p], i) => people.slice(i + 1).forEach(([b, q]) => { if (Math.hypot(p.x - q.x, p.y - q.y) < 48) bad.push(`${a} and ${b} are too close`) }))
    expect(bad).toEqual([])
    for (let i = 0; i < map.w; i++) expect(reach[i] + reach[(map.h - 1) * map.w + i], 'the wall leaks').toBe(0)
    for (let j = 0; j < map.h; j++) expect(reach[j * map.w] + reach[j * map.w + map.w - 1], 'the wall leaks').toBe(0)
  })

  it('writes and reads back the houses', () => {
    const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 2, floorsPerAct: 1, hub: 'acts' }, 5)
    if (!r.ok) throw new Error(r.errors.join('\n'))
    const { level, unknownParams } = readLevel(r.files.find((f) => f.path.endsWith('/act2_town.lvl'))!.content)
    expect(unknownParams).toEqual([])
    expect(level.prefabs.map((p) => p.path)).toHaveLength(2)
  })
})
