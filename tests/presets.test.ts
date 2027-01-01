import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, DEFAULT_PRESET, PRESETS, PRESET_GROUPS, generateCampaign, parseParameters, presetById } from '../src/generator'
import type { CampaignParameters } from '../src/generator'

const demo = (file: string): CampaignParameters => {
  const r = parseParameters(readFileSync(`demos/${file}.txt`, 'utf-8'))
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.params
}

describe('the presets', () => {
  it('each make a campaign, on different seeds', () => {
    for (const p of PRESETS) {
      for (const seed of [3, 194]) {
        const r = generateCampaign(p.params, seed)
        expect(r.ok ? [] : r.errors, `${p.id} #${seed}`).toEqual([])
      }
    }
  }, 60_000)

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
      if (p.group === 'clean') expect([startLevel, startTier], p.id).toEqual([1, 'apprentice'])
      if (p.group === 'midgame') expect(startLevel, p.id).toBeGreaterThan(1)
      if (p.group === 'endgame') expect([startLevel, startTier, firstActTier], p.id).toEqual([50, 'master', 'start'])
      // the kingdom's soldiers are end-game units (levels/war.ts)
      if (p.params.totalWar) expect(p.group, p.id).toBe('endgame')
    }
  })

  it('are the ready-made campaigns of the same name', () => {
    expect(presetById('town-on-fire')!.params).toEqual(demo('2-town-on-fire'))
    expect(presetById('lords-of-the-sands')!.params).toEqual(demo('3-lords-of-the-sands'))
  })
})
