import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters, GeneratedFile } from '../src/generator'
import { BOSSES, COMPANIONS } from '../src/generator/catalog/bosses'
import { RACE_TEAM, atWar } from '../src/generator/catalog/enemies'
import { HW2_ENEMY_RACES } from '../src/generator/catalog/hw2Assets.generated'
import { TIERS } from '../src/generator/catalog/themes'
import { validateParameters } from '../src/generator/config/parameters'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Script } from '../src/generator/hw2/model'
import { ARENA_HELP, FRONT_ALLIES, spreadFronts } from '../src/generator/levels/war'
import { HW2_ROOT, teamOf } from './hw2Install'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 8, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
type Built = ReturnType<typeof gen>
const text = (r: Built, end: string): string => r.files.find((f) => f.path.endsWith(end))!.content
const scripts = (f: GeneratedFile | string): Hw2Script[] => readLevel(typeof f === 'string' ? f : f.content).level.scripts
const param = (s: Hw2Script, name: string): unknown => s.params.find((p) => p.name === name)?.value
const spawns = (all: readonly Hw2Script[], unit: string): Hw2Script[] => all.filter((s) => s.cls === 'SpawnUnit' && param(s, 'UnitType') === unit)
const defOf = (name: string) => BOSSES.find((b) => b.name === name)!
const arena = (r: Built, act: number): Hw2Script[] => scripts(text(r, `act${act}_boss.lvl`))

/** Plays an arena's victory chain: `reports` fire in order; returns how often `won` ran. */
function play(all: readonly Hw2Script[], reports: readonly Hw2Script[]): number {
  const byId = new Map(all.map((s) => [s.id, s]))
  const ran = new Map<number, number>()
  const vars = new Map(all.filter((s) => s.cls === 'Variable').map((s) => [s.id, param(s, 'Value') as number]))
  const run = (s: Hw2Script, depth = 0): void => {
    if (depth > 20 || (s.triggerTimes >= 0 && (ran.get(s.id) ?? 0) >= s.triggerTimes)) return
    ran.set(s.id, (ran.get(s.id) ?? 0) + 1)
    if (s.cls === 'ChangeVariables') for (const v of param(s, 'Variables') as number[]) vars.set(v, param(s, 'Function') === 3 ? vars.get(v)! - (param(s, 'Value') as number) : (param(s, 'Value') as number))
    if (s.cls === 'CheckVariables' && (param(s, 'Variable') as number[]).every((v) => vars.get(v) === param(s, 'Value'))) for (const t of param(s, 'OnTrue') as number[]) run(byId.get(t)!, depth + 1)
    for (const [t] of s.connections) run(byId.get(t)!, depth + 1)
  }
  for (const r of reports) run(r)
  return ran.get(all.find((s) => s.label === 'won')!.id) ?? 0
}
/** what reports each boss's end, one entry per boss */
const endsOf = (all: readonly Hw2Script[]): Hw2Script[] => all.filter((s) => s.cls === 'UnitDestroyedTrigger' && (s.label === 'boss dead' || BOSSES.some((b) => s.label === `${b.name} dead`)))

describe('several bosses per arena', () => {
  it('is one by default, and more changes only the arenas and the words', () => {
    expect(DEFAULT_PARAMETERS.bossesPerArena).toBe(1)
    const one = gen()
    const three = gen({ bossesPerArena: 3 })
    expect(one.summary.acts.every((a) => a.companions.length === 0)).toBe(true)
    const others = (r: Built) => r.files.filter((f) => f.path.endsWith('.lvl') && !f.path.endsWith('_boss.lvl')).map((f) => f.content)
    expect(others(three)).toEqual(others(one))
  })

  it('takes 1 to 4', () => {
    for (const n of [0, 5, 2.5]) expect(validateParameters({ ...DEFAULT_PARAMETERS, bossesPerArena: n }).ok).toBe(false)
  })

  for (const seed of [3, 42, 77]) {
    it(`puts four different bosses on one side in every arena, and wins only when all are dead (seed ${seed})`, () => {
      const r = gen({ bossesPerArena: 4, debugTools: true }, seed)
      for (const a of r.summary.acts) {
        const names = [a.boss, ...a.companions]
        expect(new Set(names).size, names.join()).toBe(4)
        const all = arena(r, a.number)
        const at = new Set<string>()
        for (const n of names) {
          const [s] = spawns(all, defOf(n).unit)
          at.add(`${s.x},${s.y}`)
          expect(param(s, 'UnitProperties'), n).toBe(n === a.boss ? undefined : `TeamOverride=${defOf(a.boss).team}`)
        }
        expect(at.size).toBe(4)

        const ends = endsOf(all)
        expect(ends).toHaveLength(4)
        const legion = all.find((s) => s.label === 'legion beaten')
        expect(play(all, ends.slice(0, 3)), a.boss).toBe(0)
        expect(play(all, [ends[0], ...ends.slice(0, 3)]), 'a boss counts once').toBe(0)
        expect(play(all, [...ends].reverse())).toBe(1)
        // Archibald never dies: his legion's end stands for it, and his fade-out must not count again
        if (legion !== undefined) {
          expect(play(all, [legion, ends[0], ends[1], ends[2]])).toBe(0)
          expect(play(all, [legion, ends[1], ends[2], ends[3]])).toBe(1)
        }
        // the debug statue reaches all of them
        const statue = all.find((s) => s.cls === 'DamageUnits')!
        expect(param(statue, '#Units')).toHaveLength(4)
      }
    })
  }

  it('asks for every boss in the quest, and fits the announcement', () => {
    const r = gen({ bossesPerArena: 4 })
    const inc = text(r, '.inc')
    for (const a of r.summary.acts) {
      const quest = inc.slice(inc.indexOf(`CreateQuest("hw2cg_42_mq_act${a.number}_boss"`)).split(/\n\s*CreateQuest\(/)[0]
      for (const n of [a.boss, ...a.companions]) expect(quest, `${a.number}: ${n}`).toContain(defOf(n).unit)
      const fight = arena(r, a.number).find((s) => s.cls === 'AnnounceText' && /more$/.test(String(param(s, 'Title'))))!
      expect(String(param(fight, 'Title')).length).toBeLessThanOrEqual(30)
      expect(String(param(fight, 'Text')).length).toBeLessThanOrEqual(50)
    }
  })

  it('never brings the two bosses who need the arena to themselves', () => {
    expect(COMPANIONS.map((b) => b.id)).not.toEqual(expect.arrayContaining(['doombringer']))
    expect(COMPANIONS.map((b) => b.id)).not.toEqual(expect.arrayContaining(['archibald']))
    expect(COMPANIONS.length).toBeGreaterThanOrEqual(4)
  })
})

describe('total war', () => {
  it('is off by default, and draws after everything else', () => {
    expect(DEFAULT_PARAMETERS.totalWar).toBe(false)
    const plain = gen({ hub: 'acts', town: 'random' }).summary
    const war = gen({ hub: 'acts', town: 'random', totalWar: true }).summary
    const old = (s: typeof plain) => ({ ...s, acts: s.acts.map((a) => ({ ...a, companions: null, invaders: null })) })
    expect(old(war)).toEqual(old(plain))
  })

  it('spreads its fronts from the first pack to the last', () => {
    expect(spreadFronts([1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([1, 5, 9])
    expect(spreadFronts([1, 2], 6)).toEqual([1, 2])
  })

  it('fills every arena with at least three bosses on their own sides, and sends the kingdom in waves', () => {
    const r = gen({ totalWar: true })
    for (const a of r.summary.acts) {
      expect(a.companions.length).toBe(2)
      const all = arena(r, a.number)
      expect(all.some((s) => s.params.some((p) => p.name === 'UnitProperties'))).toBe(false)
      const waves = all.filter((s) => s.label?.startsWith('reinforcements'))
      const help = ARENA_HELP[a.tier as (typeof TIERS)[number]]
      expect(waves).toHaveLength(help.waves)
      const soldiers = all.filter((s) => s.label === 'kingdom')
      expect(soldiers).toHaveLength(help.waves * help.soldiers)
      expect(soldiers.every((s) => param(s, 'AggroEnemy') === true)).toBe(true)
      // victory ends the waves still to come, and is reached
      const over = all.find((s) => s.label === 'war over')!
      expect(param(over, 'Scripts')).toEqual(waves.map((s) => s.id))
      expect(play(all, endsOf(all))).toBe(1)
    }
    expect(gen({ totalWar: true, bossesPerArena: 4 }).summary.acts.every((a) => a.companions.length === 3)).toBe(true)
  })

  it('leaves weak enemies to the party: soldiers in numbers come only where the enemies are their match', () => {
    expect([FRONT_ALLIES.apprentice, FRONT_ALLIES.adept]).toEqual([0, 0])
    for (const [i, t] of TIERS.slice(1).entries()) {
      expect(FRONT_ALLIES[t]).toBeGreaterThanOrEqual(FRONT_ALLIES[TIERS[i]])
      expect(ARENA_HELP[t].waves * ARENA_HELP[t].soldiers).toBeGreaterThan(ARENA_HELP[TIERS[i]].waves * ARENA_HELP[TIERS[i]].soldiers)
    }
  })

  it('knows who fights whom', () => {
    expect(atWar('horde', 'rotten')).toBe(false)
    expect(atWar('corsair', 'pirate')).toBe(false)
    expect(atWar('horde', 'empire')).toBe(true)
  })

  it.skipIf(HW2_ROOT === null)('has the teams the game gives its races and bosses', () => {
    for (const b of BOSSES) expect(teamOf(b.unit), b.id).toBe(b.team)
    // the kingdom stands with the party, and no scheme race is missing from the table
    expect(RACE_TEAM.kingdom).toBe('player')
    expect(teamOf('actors/humans/kingdom/kingdom_footman.unit')).toBe('player')
    for (const [race, def] of Object.entries(HW2_ENEMY_RACES)) {
      for (const u of def.units) if (teamOf(u) !== undefined) expect(teamOf(u), u).toBe(RACE_TEAM[race])
    }
  })
})
