import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters, TownImport } from '../src/generator'
import { STOCK_TOWNS, STOCK_TOWN_IDS } from '../src/generator/catalog/stockTowns'
import { regionExists } from '../src/generator/catalog/assets'
import { planCampaign } from '../src/generator/campaign'
import { readLevel } from '../src/generator/hw2/levelReader'
import { renderLevel } from '../src/generator/hw2/levelWriter'
import { applyInstallPatches } from '../src/main/packer'

const gen = (params: Partial<CampaignParameters>, seed = 42) => {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false, acts: 2, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
const townOf = (r: ReturnType<typeof gen>): TownImport => r.patches.find((p): p is TownImport => p.kind === 'town')!
const townFile = (r: ReturnType<typeof gen>): string => r.files.find((f) => f.path.endsWith('/town.lvl'))!.content

describe('stock towns', () => {
  it('are the default, and leave the rest of the campaign alone', () => {
    expect(DEFAULT_PARAMETERS.town).toBe('random')
    expect(townOf(gen({}))).toBeDefined()
    const square = gen({ town: 'square' })
    expect(square.patches).toEqual([])
    const haarts = gen({ town: 'haarts' })
    const rest = (r: ReturnType<typeof gen>) => r.files.filter((f) => !/town\.lvl$|\.lang$/.test(f.path)).map((f) => [f.path, f.content])
    expect(rest(haarts)).toEqual(rest(square))
    expect(haarts.summary.townLook).toBe('haarts')
  })

  it('are all drawn by random, the square never, and move nothing else in the plan', () => {
    const seen = new Set<string>()
    for (let seed = 0; seed < 60; seed++) {
      const a = planCampaign({ ...DEFAULT_PARAMETERS, town: 'random' }, seed)
      seen.add(a.town)
      expect({ ...a, town: 'square' }).toEqual(planCampaign({ ...DEFAULT_PARAMETERS, town: 'square' }, seed))
    }
    expect([...seen].sort()).toEqual([...STOCK_TOWN_IDS].sort())
  })

  it('refuse to install without the official levels, naming the way out', () => {
    const r = applyInstallPatches('G', [townOf(gen({ town: 'scalem' }))], () => null, () => [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toContain('"square"')
    expect(gen({ town: 'camp' }).ok).toBe(true)
    expect(generateCampaign({ ...DEFAULT_PARAMETERS, town: 'atlantis' as never }, 1).ok).toBe(false)
  })

  it('hold the generated level and its hedge until then', () => {
    for (const t of STOCK_TOWNS) {
      expect(regionExists(t.layout.region), t.id).toBe(true)
      const area = t.layout.area!
      for (const v of Object.values(area)) expect(v % 16, t.id).toBeCloseTo(0)
      const text = townFile(gen({ town: t.id }))
      const { level, unknownParams } = readLevel(text)
      expect(unknownParams, t.id).toEqual([])
      expect(renderLevel(level), `${t.id}: reads back as written`).toBe(text)
      expect(level.units.filter((u) => u.path.includes('/hedge_rough/')).length, t.id).toBeGreaterThan(50)
    }
  })
})
