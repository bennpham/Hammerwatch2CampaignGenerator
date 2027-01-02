import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign, presetById } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { planCampaign } from '../src/generator/campaign'
import { RACE_COMPANY } from '../src/generator/catalog/enemies'
import { HW2_ENEMY_RACES, HW2_RANDOM_ROOMS, HW2_ROOM_PACKS } from '../src/generator/catalog/hw2Assets.generated'
import { ALLIED_RACES, TIERS, racesForTier } from '../src/generator/catalog/themes'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level, Hw2Script, Param } from '../src/generator/hw2/model'
import { QUARRY_CLEAR, mixAreas } from '../src/generator/levels/mixed'

const MIXED: Partial<CampaignParameters> = { mixedEnemies: true, sideQuests: 'some' }
function gen(params: Partial<CampaignParameters>, seed: number) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
const value = (s: Hw2Script, name: string): Param['value'] | undefined => s.params.find((p) => p.name === name)?.value
const near = (a: Hw2Script, b: Hw2Script, r: number) => Math.hypot(a.x - b.x, a.y - b.y) < r

/** Plays what starts a level's enemies, in order of time, as the game's scripts do: the races each pack spot of ours is filled with. */
function fill(level: Hw2Level): Map<Hw2Script, string[]> {
  const byId = new Map(level.scripts.map((s) => [s.id, s]))
  const spots = level.scripts.filter((s) => s.cls === 'EnemyPlacement')
  const main = level.scripts.find((s) => s.cls === 'PlaceEnemies' && value(s, 'Radius') === 9999)!
  const start = level.scripts.find((s) => s.connections.some(([id]) => id === main.id))!
  const on = new Set(spots)
  const got = new Map<Hw2Script, string[]>(spots.map((s) => [s, []]))
  for (const [id] of [...start.connections].sort((a, b) => a[1] - b[1])) {
    const s = byId.get(id)!
    if (s.cls === 'PlaceEnemies') {
      for (const p of on) if (near(p, s, value(s, 'Radius') as number)) got.get(p)!.push(value(s, 'Race') as string)
    } else if (s.cls === 'ToggleScripts') {
      const query = value(s, '#Scripts') as [number, string] | undefined
      if (query !== undefined) {
        const q = byId.get(query[0])!
        expect([q.cls, value(q, 'Type'), value(s, 'State')]).toEqual(['QueryWorldScriptsRange', 'EnemyPlacement', 2])
        for (const p of [...on]) if (near(p, q, value(q, 'Radius') as number)) on.delete(p)
      } else for (const p of value(s, 'Scripts') as number[]) on.add(byId.get(p)!)
    }
  }
  // total war fills its fronts once more, later
  for (const s of level.scripts) if (s.label === 'invaders') for (const p of spots) if (near(p, s, 16)) expect(on.has(p), `front at ${p.x}, ${p.y}`).toBe(true)
  return got
}

describe('mixed enemies', () => {
  it('have company for every race, of its own tier', () => {
    const races = Object.keys(HW2_ENEMY_RACES).filter((r) => !ALLIED_RACES.includes(r))
    expect(Object.keys(RACE_COMPANY).sort()).toEqual(races.sort())
    for (const tier of TIERS)
      for (const r of racesForTier(tier)) {
        expect(RACE_COMPANY[r].length, r).toBeGreaterThan(1)
        for (const c of RACE_COMPANY[r]) expect(racesForTier(tier), `${c} with ${r}`).toContain(c)
        expect(RACE_COMPANY[r]).not.toContain(r)
      }
  })

  it('change nothing else of the plan, and nothing at all when off', () => {
    for (const seed of [1, 42, 194, 352]) {
      const off = planCampaign(presetById('long-road')!.params, seed)
      const on = planCampaign({ ...presetById('long-road')!.params, mixedEnemies: true }, seed)
      expect(off.acts.every((a) => a.mixed.length === 0)).toBe(true)
      for (const a of on.acts) {
        expect([1, 2]).toContain(a.mixed.length)
        expect(new Set([a.race, ...a.mixed]).size).toBe(a.mixed.length + 1)
      }
      const kills = (p: typeof on) => p.folk.map((f) => f.quests.map((q) => ({ ...q, count: 0, offer: '', active: '' })))
      expect({ ...on, folk: kills(on), acts: on.acts.map((a) => ({ ...a, mixed: [] })) }).toEqual({ ...off, folk: kills(off) })
    }
  })

  it.each([
    ['caves', { themes: [] }],
    ['floors of our own, large zones', { themes: ['crypt', 'castle', 'sewer', 'maze'], zoneSize: 'large' }],
    ['total war', { totalWar: true, zoneSize: 'medium' }],
    ['the official route', { route: 'hw2', acts: 5 }]
  ] as Array<[string, Partial<CampaignParameters>]>)('fill every pack once, most of them with the act\'s own: %s', (_, params) => {
    let all = 0
    let others = 0
    for (const seed of [3, 11]) {
      const r = gen({ ...MIXED, acts: 4, floorsPerAct: 2, ...params }, seed)
      for (const a of r.summary.acts)
        for (const f of r.files.filter((x) => new RegExp(`/act${a.number}_(outside|floor\\d+)\\.lvl$`).test(x.path))) {
          const { level } = readLevel(f.content)
          for (const [spot, races] of fill(level)) {
            expect(races, `${f.path} at ${spot.x}, ${spot.y}`).toHaveLength(1)
            expect([a.race, ...a.mixed], f.path).toContain(races[0])
            // strangers would fight a hunt's leader
            if (spot.label === 'guards') expect(races[0], f.path).toBe(a.race)
            all++
            if (races[0] !== a.race) others++
          }
        }
    }
    expect(others / all).toBeGreaterThan(0.1)
    expect(others / all).toBeLessThan(0.45)
  }, 60_000)

  it('leave the act\'s own race most of every cave room, and find a place for the others', () => {
    for (const theme of ['cave_light', 'cave_dark', 'prison'])
      for (const room of Object.values(HW2_RANDOM_ROOMS[theme]).flatMap((s) => s.list)) {
        const spots = HW2_ROOM_PACKS[room].map((s) => ({ x: s.x, y: s.y, radius: Math.max(s.reach + 16, 160) }))
        expect(spots.length, room).toBeGreaterThan(1)
        for (let seed = 1; seed <= 20; seed++) {
          const areas = mixAreas({ races: ['a', 'b'], seed }, spots, [])
          expect(areas.length, room).toBeGreaterThan(0)
          const taken = spots.filter((s) => areas.some((a) => Math.hypot(a.x - s.x, a.y - s.y) < a.radius)).length
          expect(taken, `${room} ${taken} of ${spots.length}`).toBeLessThanOrEqual(Math.max(1, Math.ceil(spots.length * 0.6)))
        }
      }
  })

  it('keep away from a quarry', () => {
    const spots = [0, 100, 600, 1200].map((x) => ({ x, y: 0, radius: 160 }))
    for (let seed = 1; seed <= 50; seed++) for (const a of mixAreas({ races: ['a'], seed }, spots, [{ x: 0, y: 0 }])) expect(a.x).toBeGreaterThanOrEqual(a.radius + QUARRY_CLEAR)
    expect(mixAreas({ races: ['a'], seed: 1 }, spots.slice(0, 2), [{ x: 0, y: 0 }])).toEqual([])
  })
})
