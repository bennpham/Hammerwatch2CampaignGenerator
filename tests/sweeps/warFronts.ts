import { expect } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../../src/generator'
import type { CampaignParameters } from '../../src/generator'
import { atWar } from '../../src/generator/catalog/enemies'
import type { Tier } from '../../src/generator/catalog/themes'
import { readLevel } from '../../src/generator/hw2/levelReader'
import type { Hw2Script } from '../../src/generator/hw2/model'
import { ALLIES_PER_TIER, MAX_FLOOR_FRONTS, MAX_FRONTS } from '../../src/generator/levels/war'

const param = (s: Hw2Script, name: string): unknown => s.params.find((p) => p.name === name)?.value

/** Every wild level of a total-war campaign is a battlefield, within its unit budget. */
export function warFronts(seed: number, start: CampaignParameters['start'], zoneSize: CampaignParameters['zoneSize']): void {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 8, floorsPerAct: 1, totalWar: true, start, zoneSize }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  let fronts = 0
  for (const f of r.files.filter((x) => x.path.endsWith('.lvl'))) {
    const all = readLevel(f.content).level.scripts
    const mine = all.filter((s) => s.label === 'front')
    if (f.path.endsWith('town.lvl') || f.path.endsWith('_boss.lvl')) {
      expect(mine, f.path).toHaveLength(0)
      continue
    }
    fronts += mine.length
    const act = Number(/act(\d)/.exec(f.path)?.[1] ?? 0)
    const floor = f.content.includes('prefabs/system/level_setup.pfb')
    expect(mine.length, f.path).toBeLessThanOrEqual(floor ? MAX_FLOOR_FRONTS : MAX_FRONTS)
    if (!floor) expect(mine.length, f.path).toBeGreaterThan(0)
    for (const front of mine) {
      expect(front.triggerTimes).toBe(1)
      const fired = front.connections.map(([id]) => all.find((s) => s.id === id)!)
      const invade = fired.find((s) => s.cls === 'PlaceEnemies')!
      // it fills exactly one placement again, with a race that fights the level's own
      const race = String(param(invade, 'Race'))
      const reached = all.filter((s) => s.cls === 'EnemyPlacement' && Math.hypot(s.x - invade.x, s.y - invade.y) <= (param(invade, 'Radius') as number))
      expect(reached, f.path).toHaveLength(1)
      const own = all.filter((s) => s.cls === 'PlaceEnemies' && param(s, 'Radius') === 9999).map((s) => String(param(s, 'Race')))
      expect(own).toHaveLength(1)
      expect(atWar(race, own[0]), `${race} against ${own[0]}`).toBe(true)
      const allies = fired.filter((s) => s.cls === 'SpawnUnit')
      expect(allies.length).toBe(ALLIES_PER_TIER[act > 0 ? (r.summary.acts[act - 1].tier as Tier) : 'apprentice'])
      for (const s of allies) {
        expect(String(param(s, 'UnitType'))).toMatch(/kingdom_/)
        expect([param(s, 'NoLootEnemy'), param(s, 'NoExperienceEnemy')]).toEqual([true, true])
      }
    }
  }
  expect(fronts).toBeGreaterThan(8)
}
