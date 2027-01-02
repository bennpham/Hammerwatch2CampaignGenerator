import { describe, expect, it } from 'vitest'
import { FLAGS, applyFlags } from '../src/cli/flags'
import { CHOICES, DEFAULT_PARAMETERS, ENDGAME_START, generateCampaign, parseParameters, renderParameters, validateParameters } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { bossLadder } from '../src/generator/campaign'
import { racesForTier } from '../src/generator/catalog/themes'
import type { Tier } from '../src/generator/catalog/themes'
import { readLevel } from '../src/generator/hw2/levelReader'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
/** every option away from its default */
const CHANGED: CampaignParameters = {
  name: 'A # name = with, signs',
  maxPlayers: 5,
  persistentCharacters: false,
  acts: 6,
  floorsPerAct: 2,
  checkpointEvery: 1,
  checkpointBeforeBoss: true,
  freshFloors: false,
  themes: ['prison', 'cave_dark'],
  biomes: ['snow'],
  races: ['troll', 'pirate'],
  bosses: ['dace', 'judge'],
  lootAmount: 'high',
  dayNight: 'off',
  debugTools: true,
  tierUps: false,
  xpMultiplier: 2.5,
  enemyHealth: 1.5,
  enemyCount: 1.25,
  startLevel: 20,
  startTier: 'expert',
  startGold: 1234,
  startGear: 'rare',
  exile: true,
  firstActTier: 'adept',
  start: 'beach',
  actZones: false,
  sideQuests: 'some',
  zoneSize: 'large',
  openWorld: true,
  town: 'camp',
  route: 'hw2',
  hub: 'acts',
  trainer: true,
  questShops: true,
  bossesPerArena: 2,
  totalWar: true,
  mixedEnemies: true,
  burningTown: true,
  victorySlides: true
}

describe('parameters.txt', () => {
  it('brings every option back', () => {
    for (const key of Object.keys(DEFAULT_PARAMETERS) as Array<keyof CampaignParameters>) expect(CHANGED[key], key).not.toEqual(DEFAULT_PARAMETERS[key])
    expect(parseParameters(renderParameters(CHANGED, 77))).toEqual({ ok: true, params: CHANGED, seed: 77 })
    expect(parseParameters(renderParameters(DEFAULT_PARAMETERS))).toEqual({ ok: true, params: DEFAULT_PARAMETERS, seed: undefined })
  })

  it('reads what a hand and Windows leave behind, with defaults for the rest', () => {
    expect(parseParameters('\uFEFF# mine\r\n\r\n  acts=2\r\nbosses = \r\nraces = all\r\n')).toEqual({ ok: true, params: { ...DEFAULT_PARAMETERS, acts: 2 }, seed: undefined })
    expect(parseParameters('')).toEqual({ ok: true, params: DEFAULT_PARAMETERS, seed: undefined })
  })

  it('names the line of every mistake', () => {
    const r = parseParameters('acts = many\nfloors = 2\ntrainer = yes\nhello\nacts = 3\nseed = -1\n__proto__ = 1')
    expect(r.ok ? [] : r.errors.map((e) => e.split(':')[0])).toEqual(['line 1', 'line 2', 'line 3', 'line 4', 'line 5', 'line 6', 'line 7'])
    const range = parseParameters('acts = 10\nraces = dragon')
    expect(range.ok ? [] : range.errors).toHaveLength(2)
  })
})

describe('the command-line flags', () => {
  it('reach every option', () => {
    expect(new Set(Object.values(FLAGS)).size).toBe(Object.keys(DEFAULT_PARAMETERS).length)
    const args = (Object.keys(FLAGS) as Array<keyof CampaignParameters>).flatMap((key) => {
      const v = CHANGED[key]
      return typeof v === 'boolean' ? [`--${v ? '' : 'no-'}${FLAGS[key]}`] : [`--${FLAGS[key]}`, String(v)]
    })
    expect(applyFlags(args, DEFAULT_PARAMETERS)).toEqual({ params: CHANGED, errors: [] })
  })

  it('keep the preset under the start flags, wherever they stand', () => {
    const { params } = applyFlags(['--start-gear', 'legendary', '--endgame'], DEFAULT_PARAMETERS)
    expect(params).toEqual({ ...DEFAULT_PARAMETERS, ...ENDGAME_START, startGear: 'legendary' })
  })

  it('refuse a typo or a missing value, and leave the caller its own', () => {
    expect(applyFlags(['--act', '3'], DEFAULT_PARAMETERS).errors).not.toHaveLength(0)
    expect(applyFlags(['--acts'], DEFAULT_PARAMETERS).errors).toHaveLength(1)
    expect(applyFlags(['--acts', '--debug'], DEFAULT_PARAMETERS).errors).toHaveLength(1)
    expect(applyFlags(['--seed', '3', '--install', '--theme', 'random'], DEFAULT_PARAMETERS, { seed: true, install: false })).toEqual({ params: DEFAULT_PARAMETERS, errors: [] })
  })
})

describe('the options that narrow what a campaign draws from', () => {
  it('list only things that exist, and refuse others', () => {
    for (const [key, all] of Object.entries(CHOICES)) {
      expect(validateParameters({ ...DEFAULT_PARAMETERS, [key]: all.map((c) => c.id) })).toEqual({ ok: true })
      expect(validateParameters({ ...DEFAULT_PARAMETERS, [key]: ['nope'] }).ok).toBe(false)
      expect(validateParameters({ ...DEFAULT_PARAMETERS, [key]: [all[0].id, all[0].id] }).ok).toBe(false)
    }
  })

  it('ticking everything that is not extra is the same as ticking nothing', () => {
    const all = Object.fromEntries(Object.entries(CHOICES).map(([k, c]) => [k, c.filter((x) => x.extra !== true).map((x) => x.id)]))
    expect(gen(all).files).toEqual(gen().files)
  })

  it('holds the looks, biomes and races, and falls back where a tier has none', () => {
    for (const seed of [1, 2, 3]) {
      const { acts } = gen({ acts: 8, themes: ['prison', 'cave_light'], biomes: ['snow', 'coast'], races: ['troll'], start: 'road' }, seed).summary
      acts.forEach((a, i) => {
        expect(['prison', 'cave_light']).toContain(a.theme)
        expect(['snow', 'coast']).toContain(a.zone)
        if (i > 0) {
          expect(a.theme).not.toBe(acts[i - 1].theme)
          expect(a.zone).not.toBe(acts[i - 1].zone)
        }
        const tier = racesForTier(a.tier as Tier)
        if (tier.includes('troll')) expect(a.race).toBe('troll')
        else expect(tier).toContain(a.race)
      })
    }
    expect(gen({ acts: 3, themes: ['prison'], biomes: ['snow'] }).summary.acts.every((a) => a.theme === 'prison' && a.zone === 'snow')).toBe(true)
  })

  it('spreads the chosen bosses, strongest last, and takes companions from them first', () => {
    expect(bossLadder(4, ['judge', 'sinkage', 'dace']).map((b) => b.id)).toEqual(['sinkage', 'dace', 'dace', 'judge'])
    expect(bossLadder(1, ['sinkage']).map((b) => b.id)).toEqual(['sinkage'])
    const { acts } = gen({ bosses: ['dace', 'judge', 'barrington'], bossesPerArena: 3 }).summary
    for (const a of acts) expect([a.boss, ...a.companions].sort()).toEqual(['Barrington', 'Dace Arden', 'Judge Supreme'])
    const few = gen({ bosses: ['dace'], bossesPerArena: 4 }).summary.acts
    for (const a of few) expect(new Set([a.boss, ...a.companions]).size).toBe(4)
  })
})

describe('loot and light', () => {
  const chances = (r: ReturnType<typeof gen>, file: string) =>
    readLevel(r.files.find((f) => f.path.endsWith(file))!.content)
      .level.scripts.filter((s) => s.cls === 'RandomChance')
      .flatMap((s) => s.params.filter((p) => p.name === 'ChanceToExecute').map((p) => p.value))

  it('fills more or fewer spots, and always those of an act\'s last floor', () => {
    for (const [lootAmount, chance] of [
      ['low', 0.4],
      ['normal', 0.75],
      ['high', 1]
    ] as const) {
      const r = gen({ lootAmount, floorsPerAct: 2 })
      expect(chances(r, 'act1_floor1.lvl')).toEqual([chance, chance])
      expect(chances(r, 'act1_floor2.lvl')).toEqual([1, 1])
    }
  })

  it('is always day with the day/night light off, and nothing else changes', () => {
    const [on, off] = (['cosmetic', 'off'] as const).map((dayNight) => gen({ dayNight, start: 'road', hub: 'acts' }))
    expect(on.files.some((f) => f.content.includes('effects/env/outside.env'))).toBe(true)
    expect(off.files.some((f) => f.content.includes('effects/env/outside.env'))).toBe(false)
    expect(off.files.map((f) => f.content)).toEqual(on.files.map((f) => f.content.replaceAll('effects/env/outside.env', 'effects/env/_day.env')))
  })
})
