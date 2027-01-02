import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, DEFAULT_PRESET, PRESETS, PRESET_GROUPS, generateCampaign, parseParameters, presetById } from '../src/generator'
import { planCampaign } from '../src/generator/campaign'
import { racesForTier } from '../src/generator/catalog/themes'
import type { CampaignParameters } from '../src/generator'

const demo = (file: string): CampaignParameters => {
  const r = parseParameters(readFileSync(`demos/${file}.txt`, 'utf-8'))
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.params
}

describe('the presets', () => {
  it.each(PRESETS.flatMap((p) => [3, 194].map((seed) => [p.id, seed] as const)))('%s makes a campaign on seed %i', (id, seed) => {
    const r = generateCampaign(presetById(id)!.params, seed)
    expect(r.ok ? [] : r.errors).toEqual([])
  }, 120_000)

  it('have an id, a group and a text of their own', () => {
    for (const key of ['id', 'label', 'description'] as const) expect(new Set(PRESETS.map((p) => p[key])).size).toBe(PRESETS.length)
    for (const g of PRESET_GROUPS) expect(PRESETS.some((p) => p.group === g.id), g.id).toBe(true)
    expect(presetById('nope')).toBeUndefined()
  })

  it('start on The Long Road, with the balance that was played (hw2cg_194)', () => {
    expect(DEFAULT_PRESET.id).toBe('long-road')
    // only what is drawn from the seed is free: where it starts, the town and the bosses
    const { start, town, bosses } = DEFAULT_PARAMETERS
    expect(DEFAULT_PRESET.params).toEqual({ ...demo('1-the-long-road'), start, town, bosses })
  })

  it('say where they start: clean runs at level 1, scenarios above it, the end-game ones maxed', () => {
    for (const p of PRESETS) {
      const { startLevel, startTier, firstActTier } = p.params
      if (p.group === 'clean' || p.group === 'hw2') expect([startLevel, startTier], p.id).toEqual([1, 'apprentice'])
      if (p.group === 'midgame') expect(startLevel, p.id).toBeGreaterThan(1)
      if (p.group === 'endgame') expect([startLevel, startTier, firstActTier], p.id).toEqual([50, 'master', 'start'])
      // the kingdom's soldiers are end-game units (levels/war.ts)
      if (p.params.totalWar) expect(p.group, p.id).toBe('endgame')
    }
  })

  it('The Long Road keeps the enemies it was played with (hw2cg_194)', () => {
    const plan = planCampaign(demo('1-the-long-road'), 194)
    expect([plan.roadRace, ...plan.acts.map((a) => a.race)]).toEqual(['beetle', 'beetle', 'boar', 'troll', 'empire'])
  })

  it('Lords of the Sands has thieves on the road and in act 1, and no race above its act (hw2cg_352)', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const plan = planCampaign(presetById('lords-of-the-sands')!.params, seed)
      expect([plan.roadRace, plan.acts[0].race], String(seed)).toEqual(['thief', 'thief'])
    }
    const expert = new Set<string>()
    for (let seed = 1; seed <= 200; seed++)
      for (const a of planCampaign(presetById('long-road')!.params, seed).acts) {
        expect(racesForTier(a.tier), `seed ${seed}, act ${a.number}`).toContain(a.race)
        if (a.tier === 'expert') expert.add(a.race)
      }
    // and the dead still turn up where they belong
    expect([...expert].sort()).toEqual(racesForTier('expert'))
  })

  it('are the ready-made campaigns of the same name', () => {
    expect(presetById('town-on-fire')!.params).toEqual(demo('2-town-on-fire'))
    expect(presetById('lords-of-the-sands')!.params).toEqual(demo('3-lords-of-the-sands'))
  })
})
