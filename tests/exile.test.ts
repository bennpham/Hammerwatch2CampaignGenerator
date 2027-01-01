import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { hw2AssetExists } from '../src/generator/catalog/assets'
import { HW2_ENEMY_RACES } from '../src/generator/catalog/hw2Assets.generated'
import { racesForTier } from '../src/generator/catalog/themes'
import { exileTier, gearCaches } from '../src/generator/exile'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Script } from '../src/generator/hw2/model'

const ROBBED: Partial<CampaignParameters> = { exile: true, startLevel: 50, startTier: 'master', startGold: 5000, startGear: 'epic' }

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 2, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
type Built = ReturnType<typeof gen>
const level = (r: Built, end: string) => readLevel(r.files.find((f) => f.path.endsWith(end))!.content).level
const param = (s: Hw2Script, name: string): unknown => s.params.find((p) => p.name === name)?.value
const questOf = (r: Built, questId: string): string => {
  const all = r.files.map((f) => f.content).find((c) => c.includes(`CreateQuest("${questId}"`))!
  return all.slice(all.indexOf(`CreateQuest("${questId}"`)).split('\n\n')[0]
}

/** run what a trigger starts, with these Run flags set; the scripts it reached */
function fire(scripts: readonly Hw2Script[], from: Hw2Script, flags: Set<string>, spent: Set<number> = new Set()): Hw2Script[] {
  const byId = new Map(scripts.map((s) => [s.id, s]))
  const reached: Hw2Script[] = []
  const run = (s: Hw2Script): void => {
    if (spent.has(s.id)) return
    if (s.triggerTimes === 1) spent.add(s.id)
    reached.push(s)
    if (s.cls === 'SetFlag') flags.add(param(s, 'Flag') as string)
    if (s.cls === 'CheckFlag') for (const t of (param(s, flags.has(param(s, 'Flag') as string) ? 'OnTrue' : 'OnFalse') as number[] | undefined) ?? []) run(byId.get(t)!)
    for (const [t] of s.connections) run(byId.get(t)!)
  }
  run(from)
  return reached
}
const labels = (s: readonly Hw2Script[]): string[] => s.map((x) => x.label ?? '')

describe('the exile', () => {
  it('is off by default, and does nothing when there is nothing to hide', () => {
    expect(DEFAULT_PARAMETERS.exile).toBe(false)
    const files = (r: Built) => r.files.filter((f) => !f.path.endsWith('parameters.txt')).map((f) => f.content)
    expect(files(gen({ exile: true, startLevel: 20 }))).toEqual(files(gen({ startLevel: 20 })))
  })

  it('hides the gear and gold, and leaves the level and tier to the start kit', () => {
    const r = gen(ROBBED)
    const kit = questOf(r, 'hw2cg_42_start_kit')
    expect(kit).toContain('AddRewardTierUpgrade("master")')
    expect(kit).not.toMatch(/AddRewardEquipment|AddRewardGold/)
    const caches = gearCaches('hw2cg_42', { ...DEFAULT_PARAMETERS, ...ROBBED })
    expect(caches).toHaveLength(3)
    for (const c of caches) {
      const q = questOf(r, c.questId)
      expect(q.match(/AddRewardEquipment/g) ?? [], c.name).toHaveLength(c.slots.length)
      expect(q.includes('AddRewardGold'), c.name).toBe(c.gold > 0)
      // the rewards come before the line that makes them once per character
      expect(q.indexOf(`SetRepeatRewardFlag("${c.givenFlag}")`), c.name).toBeGreaterThan(q.lastIndexOf('AddReward'))
      expect(hw2AssetExists(c.unit), c.unit).toBe(true)
      expect(`${c.name}!`.length).toBeLessThanOrEqual(30)
    }
    expect(r.summary.progression.startKit).toMatchObject({ level: 50, tier: 'master', hidden: true })
  })

  it('makes only the caches there is something for', () => {
    const of = (p: Partial<CampaignParameters>) => gearCaches('x', { ...DEFAULT_PARAMETERS, exile: true, ...p }).map((c) => [c.slots.length, c.gold])
    expect(of({ startGear: 'rare' })).toEqual([[2, 0], [4, 0], [2, 0]])
    expect(of({ startGold: 100 })).toEqual([[0, 100]])
    expect(of({})).toEqual([])
    gen({ exile: true, startGold: 100 })
  })

  it.each(['haarts', 'scalem', 'aventurine', 'camp', 'square'] as const)('in %s every cache is found once, in any order, and the last one brings the first raid', (town) => {
    const r = gen({ ...ROBBED, town, burningTown: true })
    const { scripts } = level(r, '/town.lvl')
    const caches = gearCaches('hw2cg_42', { ...DEFAULT_PARAMETERS, ...ROBBED })
    const flags = new Set<string>()
    const spent = new Set<number>()
    const entered = scripts.find((s) => s.label === 'guidance')!
    const arrive = labels(fire(scripts, entered, flags, spent))
    expect(arrive).not.toContain('raid 1')
    for (const c of caches) expect(arrive).toContain(`${c.name}: still here`)
    for (const [i, c] of [...caches].reverse().entries()) {
      const use = scripts.find((s) => s.cls === 'UseTrigger' && s.label === c.name)!
      const got = labels(fire(scripts, use, flags, spent))
      expect(got).toContain(`${c.name}: finish`)
      expect(got.includes('raid 1'), c.name).toBe(i === caches.length - 1)
      // coming back: what was found is gone, the rest is still marked
      const back = labels(fire(scripts, entered, flags, spent))
      for (const other of caches) expect(back.includes(`${other.name}: still here`)).toBe(!flags.has(other.foundFlag))
      expect(back).not.toContain('raid 1')
    }
  })

  it('pays a late joiner, in every level, only for what was found', () => {
    const r = gen({ ...ROBBED, hub: 'acts' })
    const [found, ...rest] = gearCaches('hw2cg_42', { ...DEFAULT_PARAMETERS, ...ROBBED })
    for (const f of r.files.filter((x) => x.path.endsWith('.lvl'))) {
      const { scripts } = readLevel(f.content).level
      const created = scripts.filter((s) => s.label === 'gear for a late joiner')
      expect(created, f.path).toHaveLength(1)
      const got = labels(fire(scripts, created[0], new Set([found.foundFlag])))
      expect(got, f.path).toContain(`${found.name}: finish`)
      for (const c of rest) expect(got, f.path).not.toContain(`${c.name}: finish`)
    }
  })

  it('has adept enemies at most before the town, and the act\'s own after it', () => {
    expect(['apprentice', 'adept', 'expert', 'master'].map((t) => exileTier(t as 'adept'))).toEqual(['apprentice', 'adept', 'adept', 'adept'])
    for (const start of ['road', 'beach', 'escape', 'desert'] as const)
      for (const totalWar of [false, true]) {
        const r = gen({ ...ROBBED, start, totalWar })
        const weak = new Set(racesForTier('adept'))
        const masters = new Set(Object.keys(HW2_ENEMY_RACES).filter((race) => !weak.has(race)))
        const before = r.files.filter((f) => f.path.endsWith('.lvl') && /\/start[^/]*\.lvl$/.test(f.path))
        expect(before.length, start).toBeGreaterThan(0)
        for (const f of before)
          for (const s of readLevel(f.content).level.scripts) {
            const race = param(s, 'Race')
            if (typeof race === 'string') expect(masters.has(race), `${f.path}: ${race}`).toBe(false)
          }
        expect(r.summary.acts[0].tier).toBe('master')
      }
  })
})
