import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { planCampaign } from '../src/generator/campaign'
import { exitTargets } from '../src/generator/check'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level } from '../src/generator/hw2/model'

const SEED = 42
const DIR = `levels/hw2cg_${SEED}`
const gen = (params: Partial<CampaignParameters> = {}) => {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', acts: 3, floorsPerAct: 2, hub: 'acts', ...params }, SEED)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
type Result = ReturnType<typeof gen>
const text = (r: Result, path: string): string => r.files.find((f) => f.path === path)!.content
const level = (r: Result, name: string): Hw2Level => readLevel(text(r, `${DIR}/${name}.lvl`)).level
const param = (l: Hw2Level, cls: string, name: string): unknown[] => l.scripts.filter((s) => s.cls === cls).map((s) => s.params.find((p) => p.name === name)?.value)
const exits = (l: Hw2Level): string[] => exitTargets(l).map((e) => `${e.level.replace(`${DIR}/`, '')}:${e.startId}`)

describe('hub model B: a town per act', () => {
  it('is off by default, and moves nothing else in the plan', () => {
    expect(DEFAULT_PARAMETERS.hub).toBe('single')
    for (let seed = 0; seed < 25; seed++) {
      const a = planCampaign({ ...DEFAULT_PARAMETERS, hub: 'acts', acts: 8 }, seed)
      const b = planCampaign({ ...DEFAULT_PARAMETERS, acts: 8 }, seed)
      const names = a.acts.map((x) => x.town?.name)
      expect(names[0]).toBeUndefined()
      expect(new Set([a.townName, ...names.slice(1)]).size).toBe(8)
      expect({ ...a, acts: a.acts.map((x) => ({ ...x, town: null })) }).toEqual(b)
      expect(b.acts.every((x) => x.town === null)).toBe(true)
    }
    const files = gen({ hub: 'single' }).files.map((f) => f.path)
    expect(files.filter((p) => /act\d_town/.test(p))).toEqual([])
    expect(generateCampaign({ ...DEFAULT_PARAMETERS, hub: 'three' as never }, 1).ok).toBe(false)
  })

  it('puts each town between the arena before it and its act', () => {
    const r = gen()
    expect(exits(level(r, 'act1_boss')).sort()).toEqual(['act2_town.lvl:from_start', 'town.lvl:town-return'])
    expect(exits(level(r, 'act2_boss')).sort()).toEqual(['act2_town.lvl:town-return', 'act3_town.lvl:from_start'])
    expect(exits(level(r, 'act3_boss'))).toEqual(['act3_town.lvl:town-return'])
    // down into its own act; once later acts are open, on to the furthest one's town
    expect(exits(level(r, 'town')).map((e) => e.split(':')[0])).toEqual(['act1_outside.lvl', 'act2_town.lvl', 'act3_town.lvl'])
    expect(exits(level(r, 'act2_town')).map((e) => e.split(':')[0])).toEqual(['act2_outside.lvl', 'act3_town.lvl'])
    expect(exits(level(r, 'act3_town')).map((e) => e.split(':')[0])).toEqual(['act3_outside.lvl'])
    // back up from an act lands in its own town
    expect(exits(level(r, 'act2_outside'))).toContain('act2_town.lvl:from_act')
    expect(exits(level(gen({ actZones: false }), 'act3_floor1'))).toContain('act3_town.lvl:from_act')
  })

  it('gives each town its own respawn point, shop tier and services', () => {
    const r = gen()
    const lang = r.files.find((f) => f.path.endsWith('.lang'))!.content
    for (const a of r.summary.acts.slice(1)) {
      const l = level(r, `act${a.number}_town`)
      expect(param(l, 'SetRespawnPoint', 'SpawnpointType')).toEqual([1])
      const [name] = param(l, 'SetRespawnPoint', 'Name') as string[]
      expect(lang).toContain(`<string name="${name.slice(1)}">${a.town}</string>`)
      expect(param(l, 'ShopArea', 'Shop')).toHaveLength(1)
      expect(l.scripts.filter((s) => s.cls === 'PotionRefill')).toHaveLength(1)
      expect(l.units.filter((u) => u.path.startsWith('actors/npcs/'))).toHaveLength(5)
      expect(l.prefabs).toHaveLength(2)
      // the keeper opens the very shop the stall does
      const inc = r.files.find((f) => f.path.endsWith('.inc'))!.content
      const dialog = inc.slice(inc.indexOf(`hw2cg_${SEED}_keeper_act${a.number}`))
      expect(dialog.slice(0, 400)).toContain(param(l, 'ShopArea', 'Shop')[0] as string)
    }
    const shops = [1, 2, 3].map((n) => param(level(r, n === 1 ? 'town' : `act${n}_town`), 'ShopArea', 'Shop'))
    expect(shops[0]).toHaveLength(1)
    expect(new Set(shops.flat()).size).toBe(3)
  })

  it('lists the other towns and every checkpoint on each waystone', () => {
    const r = gen({ checkpointEvery: 2, acts: 3 })
    const travel = r.files.find((f) => f.path.endsWith('_travel.sval'))!.content
    const agencies = travel.split('<string name="id">').slice(1)
    expect(agencies).toHaveLength(3)
    const towns = ['town.lvl', 'act2_town.lvl', 'act3_town.lvl']
    agencies.forEach((a, i) => {
      for (const [j, t] of towns.entries()) expect(a.includes(`${DIR}/${t}`), `waystone ${i + 1}, ${t}`).toBe(i !== j)
      expect(a).not.toContain('_outside.lvl')
    })
    const checkpoints = r.summary.acts.flatMap((a) => a.floors.filter((f) => f.checkpoint)).length
    expect(checkpoints).toBeGreaterThan(0)
    for (const a of agencies) expect([...a.matchAll(/_floor\d\.lvl/g)].length).toBeGreaterThan(0)
    // every waystone node opens an agency of its own
    expect(new Set(towns.flatMap((t) => param(level(r, t.replace('.lvl', '')), 'AllPlayersTravel', 'TravelAgencyID'))).size).toBe(3)
  })

  it('passes the scenario checks for every size, start and town', () => {
    for (const [i, params] of ([{ acts: 1 }, { acts: 8, floorsPerAct: 1 }, { actZones: false, checkpointEvery: 1 }, { town: 'scalem', sideQuests: 'some' }, { startTier: 'master', start: 'escape' }] as const).entries()) {
      for (const seed of [i, i + 50]) {
        const r = generateCampaign({ ...DEFAULT_PARAMETERS, hub: 'acts', ...params }, seed)
        expect(r.ok ? [] : r.errors, JSON.stringify(params)).toEqual([])
      }
    }
  })
})
