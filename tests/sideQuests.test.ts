import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters, GeneratedFile } from '../src/generator'
import { hw2AssetExists } from '../src/generator/catalog/assets'
import { RACE_INFO } from '../src/generator/catalog/enemies'
import { HW2_ENEMY_RACES } from '../src/generator/catalog/hw2Assets.generated'
import { roomQuestSpots, roomsWithExits } from '../src/generator/catalog/randomCave'
import { ALLIED_RACES } from '../src/generator/catalog/themes'
import { FOLK_ROLES, LOST_THINGS, fillLine } from '../src/generator/catalog/townsfolk'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Script } from '../src/generator/hw2/model'
import { HW2_ROOT, assetFile } from './hw2Install'

const SEEDS = [0, 1, 2, 3, 5, 8, 13, 21, 34, 42]

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false, acts: 3, floorsPerAct: 2, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}

const value = (s: Hw2Script, name: string): unknown => (s.params.find((p) => p.name === name) as { value?: unknown } | undefined)?.value
const questFile = (files: readonly GeneratedFile[]): string => files.find((f) => f.path.endsWith('.inc'))!.content
const floorsOf = (files: readonly GeneratedFile[]) => files.filter((f) => /_floor\d+\.lvl$/.test(f.path)).map((f) => ({ path: f.path, level: readLevel(f.content).level }))
const jobIds = (inc: string): string[] => [...inc.matchAll(/CreateQuest\("([^"]*_side_[^"]*)"/g)].map((m) => m[1])
/** One entry per dialog, split into its prompts. */
const dialogs = (inc: string) =>
  inc
    .split('\tCreateDialog(')
    .slice(1)
    .map((d) => ({ id: /"([^"]+)"/.exec(d)![1], prompts: d.split(/\tAdd(?=(?:Timed|Quest)Prompt\()/).slice(1) }))

describe('side quests', () => {
  it('gives each act one job on few, all kinds on some, none on none', () => {
    for (const seed of SEEDS) {
      const none = gen({ sideQuests: 'none' }, seed)
      expect(jobIds(questFile(none.files))).toEqual([])
      const few = gen({ sideQuests: 'few' }, seed)
      const kinds = few.summary.acts.map((a) => a.sideQuests.length)
      expect(kinds).toEqual([1, 1, 1])
      const order = jobIds(questFile(few.files)).map((q) => /_act(\d+)_(\w+)$/.exec(q)!).sort((a, b) => Number(a[1]) - Number(b[1])).map((m) => m[2])
      order.forEach((k, i) => expect(k).not.toBe(order[i - 1]))
      const some = gen({ sideQuests: 'some' }, seed)
      for (const a of some.summary.acts) expect(a.sideQuests).toHaveLength(3)
    }
  })

  it('changes nothing else in the plan', () => {
    for (const seed of SEEDS) {
      const bare = (d: CampaignParameters['sideQuests']) => gen({ sideQuests: d }, seed).summary.acts.map((a) => ({ ...a, sideQuests: [] }))
      expect(bare('some')).toEqual(bare('none'))
    }
  })

  it('puts each target on a quest spot of its own, there only while the quest is active', () => {
    for (const seed of SEEDS) {
      const r = gen({ sideQuests: 'some' }, seed)
      const inc = questFile(r.files)
      const seen = new Map<string, string>()
      for (const { path, level } of floorsOf(r.files)) {
        for (const check of level.scripts.filter((s) => s.cls === 'CheckQuest' && String(value(s, 'QuestID')).includes('_side_'))) {
          const id = String(value(check, 'QuestID'))
          expect(seen.has(id), `${id} placed twice`).toBe(false)
          const flag = level.scripts.find((s) => s.cls === 'SetFlag' && value(s, 'Flag') === `${id}_done`)
          expect(flag, `${id} has no way to finish`).toBeDefined()
          expect(inc).toContain(`AddMissionFlag("${id}_done"`)
          const spawns = level.scripts.filter((s) => s.cls === 'SpawnUnit' && s.triggerTimes === 1)
          const spawn = spawns.find((s) => s.x === check.x - 32 && s.y === check.y)!
          expect(hw2AssetExists(String(value(spawn, 'UnitType')))).toBe(true)
          const spot = `${path}:${spawn.x},${spawn.y}`
          expect([...seen.values()]).not.toContain(spot)
          seen.set(id, spot)
        }
      }
      expect([...seen.keys()].sort()).toEqual(jobIds(inc).filter((q) => !q.endsWith('_kill')).sort())
    }
  })

  it('pays on the spot and is offered once its act is open, never again after', () => {
    const inc = questFile(gen({ sideQuests: 'some' }).files)
    for (const id of jobIds(inc)) {
      const quest = inc.slice(inc.indexOf(`CreateQuest("${id}"`)).split('\n\n')[0]
      expect(quest).toContain('SetTurnIn(false)')
      expect(quest).toMatch(/AddRewardGold\(\d+\)/)
      const act = Number(/_act(\d+)_/.exec(id)![1])
      const prompt = dialogs(inc).flatMap((d) => d.prompts).find((p) => p.startsWith(`QuestPrompt("${id}")`))!
      expect(prompt).toContain(`<s>not finished</s><s>${id}</s>`)
      expect(prompt.includes(`_act${act - 1}_cleared</s>`)).toBe(act > 1)
    }
  })

  it('scales its XP with the XP option, and fits its texts to the screen', () => {
    const xp = (n: number) => [...questFile(gen({ sideQuests: 'some', xpMultiplier: n }).files).split('_side_')[1].matchAll(/AddRewardExperience\((\d+)\)/g)].map((m) => Number(m[1]))[0]
    expect(xp(4)).toBe(4 * xp(1))
    for (const info of Object.values(RACE_INFO)) expect(`Follow the marker to ${info.leaderName}.`.length, info.leaderName).toBeLessThanOrEqual(50)
    for (const t of LOST_THINGS) expect(`Follow the marker to the ${t.name}.`.length, t.name).toBeLessThanOrEqual(50)
  })

  it('rejects an unknown density', () => {
    const r = generateCampaign({ ...DEFAULT_PARAMETERS, sideQuests: 'lots' as never }, 1)
    expect(r.ok).toBe(false)
  })
})

describe('townsfolk', () => {
  it('always have a line: each roll adds up to 1000, and the last prompt has no condition', () => {
    for (const seed of SEEDS) {
      for (const density of ['none', 'some'] as const) {
        const folk = dialogs(questFile(gen({ sideQuests: density }, seed).files)).filter((d) => /_folk\d$/.test(d.id))
        expect(folk).toHaveLength(FOLK_ROLES.length)
        for (const d of folk) {
          const chatter = d.prompts.filter((p) => p.startsWith('TimedPrompt'))
          expect(chatter.length).toBeGreaterThanOrEqual(4)
          for (const p of chatter) expect([...p.matchAll(/AddText\((\d+),/g)].reduce((n, m) => n + Number(m[1]), 0)).toBe(1000)
          expect(d.prompts[d.prompts.length - 1]).not.toContain('AddConditional')
        }
      }
    }
  })

  it('are three different people with different faces, standing in town', () => {
    for (const seed of SEEDS) {
      const r = gen({}, seed)
      const units = r.files.filter((f) => /_(folk\d|giver|keeper)\.unit$/.test(f.path))
      expect(units).toHaveLength(5)
      const faces = units.map((f) => /TEXTUREIDLE (\S+)/.exec(f.content)![1])
      expect(new Set(faces).size).toBe(5)
      const town = readLevel(r.files.find((f) => f.path.endsWith('town.lvl'))!.content).level
      for (const u of units) expect(town.units.filter((x) => x.path === u.path)).toHaveLength(1)
    }
  })

  it('leaves no placeholder in any text', () => {
    for (const seed of SEEDS) {
      const lang = gen({ sideQuests: 'some' }, seed).files.find((f) => f.path.endsWith('.lang'))!.content
      expect(lang).not.toMatch(/\{\w+\}|undefined/)
    }
    expect(fillLine('Gone. {boss} fell to {boss}.', { boss: 'the Warden' })).toBe('Gone. The Warden fell to the Warden.')
    expect(() => fillLine('{nobody}', {})).toThrow()
  })
})

describe.skipIf(HW2_ROOT === null)('the quest script (the game install)', () => {
  /** The helper's `%replace` lines, applied in order to plain text as the game does; then every call must be a method that exists. */
  const badCalls = (inc: string): string[] => {
    const rules = [...assetFile('scripts/Quests/GenerationHelper.inc').matchAll(/^%replace (\S+) "(.*)"/gm)].map((m) => [m[1], m[2]])
    expect(rules.length).toBeGreaterThan(60)
    const library = assetFile('scripts/Quests/QuestDialogGeneration.inc')
    const lines = inc.split('\n').filter((l) => /^\t[A-Za-z]/.test(l))
    return lines.filter((line) => {
      const code = line.replace(/"[^"]*"/g, '""')
      const out = rules.reduce((t, [from, to]) => t.replaceAll(from, to), code)
      const method = /([A-Za-z]+)\(["{\dtf)]/.exec(out)?.[1]
      return !/\bgen\./.test(out) || /\.gen\b/.test(out) || method === undefined || !new RegExp(`\\b${method}\\(`).test(library)
    })
  }

  it('still makes sense after the helper has replaced its names (hw2cg_95: one bad call loses every quest and dialog)', () => {
    for (const params of [{ sideQuests: 'some' }, { sideQuests: 'none' }, { sideQuests: 'some', startGear: 'legendary', startLevel: 50, startGold: 1000, startTier: 'master' }] as const) {
      expect(badCalls(questFile(gen(params).files))).toEqual([])
    }
    // the call that broke hw2cg_95
    expect(badCalls('\tAddMissionKillEnemyUnits({"a"}, 3, "b");')).toHaveLength(1)
    expect(badCalls('\tAddMissionKillEnemyUnit("a", 3);')).toEqual([])
  })
})

describe('side quest catalog', () => {
  it('knows every race an act can draw, and a quest spot in every room', () => {
    expect(Object.keys(RACE_INFO).sort()).toEqual(Object.keys(HW2_ENEMY_RACES).filter((r) => !ALLIED_RACES.includes(r)).sort())
    for (const [race, info] of Object.entries(RACE_INFO)) expect(hw2AssetExists(info.leader), race).toBe(true)
    for (const set of ['cave_light', 'cave_dark', 'cave_silt', 'prison']) {
      for (const size of ['small', 'medium', 'large'] as const) {
        for (const room of roomsWithExits(set, size)) expect(roomQuestSpots(room).length, room).toBeGreaterThan(0)
      }
    }
  })

  it.skipIf(HW2_ROOT === null)('the leaders are the elites of races that have one, and the lost things only lie there', () => {
    const strong = (unit: string) => /<string>(superior|elite)<\/string>/.test(assetFile(unit))
    // a race without such a kind (the wasps) gives its toughest
    const plain = Object.keys(RACE_INFO).filter((r) => !strong(RACE_INFO[r].leader))
    for (const race of plain) expect(HW2_ENEMY_RACES[race].units.filter(strong), race).toEqual([])
    expect(plain.length).toBeLessThan(5)
    for (const t of LOST_THINGS) expect(assetFile(t.unit), t.name).not.toMatch(/name="behavior"|<collision/)
  })
})
