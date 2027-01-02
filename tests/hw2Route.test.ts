import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, PRESETS, generateCampaign } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { planCampaign } from '../src/generator/campaign'
import { BOSSES } from '../src/generator/catalog/bosses'
import { hw2AssetExists } from '../src/generator/catalog/assets'
import { HW2_ENEMY_RACES } from '../src/generator/catalog/hw2Assets.generated'
import { HW2_ROUTE, ROUTE_GIVER, routeStages } from '../src/generator/catalog/hw2Route'
import { BUILT_THEMES, TIERS, racesForTier } from '../src/generator/catalog/themes'
import { npcTextures } from '../src/generator/hw2/textFiles'
import { readLevel } from '../src/generator/hw2/levelReader'

const STORY: CampaignParameters = { ...DEFAULT_PARAMETERS, route: 'hw2', acts: 9, floorsPerAct: 1 }
function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...STORY, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}

describe('the official route', () => {
  it('is off by default', () => {
    expect(DEFAULT_PARAMETERS.route).toBe('random')
  })

  it('has every boss once, and only things that exist', () => {
    expect(HW2_ROUTE.map((s) => s.boss).sort()).toEqual(BOSSES.map((b) => b.id).sort())
    for (const s of HW2_ROUTE) {
      expect(BUILT_THEMES.some((t) => t.id === s.look), s.look).toBe(true)
      // the crypt's dead are a tier above it, and the user wants it left as it was played (2027-01-01)
      const upTo = TIERS.indexOf(s.tier) + (s.boss === 'dace' ? 2 : 1)
      expect(TIERS.slice(0, upTo).some((t) => racesForTier(t).includes(s.race)), `${s.race} at ${s.tier}`).toBe(true)
      expect(HW2_ENEMY_RACES[s.race].types).toContain('few')
      expect(s.name.length, s.name).toBeLessThanOrEqual(30)
      expect(s.found.length, s.found).toBeLessThanOrEqual(50)
    }
    const tiers = HW2_ROUTE.map((s) => TIERS.indexOf(s.tier))
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b))
    for (const t of npcTextures(ROUTE_GIVER.body)) expect(hw2AssetExists(t), t).toBe(true)
  })

  it('keeps its order on every seed; a shorter one leaves stages out, never the first and the last', () => {
    for (const seed of [1, 2, 3]) {
      const plan = planCampaign(STORY, seed)
      expect(plan.acts.map((a) => [a.name, a.boss.id, a.theme.id, a.race, a.tier, a.zone!.biome])).toEqual(HW2_ROUTE.map((s) => [s.name, s.boss, s.look, s.race, s.tier, s.biome]))
      expect([plan.start.kind, plan.town, plan.townName, plan.giverName]).toEqual(['escape', 'haarts', "Haart's Landing", 'King Roland'])
    }
    for (let n = 2; n <= 9; n++) {
      const some = routeStages(n)
      expect(new Set(some).size).toBe(n)
      expect([some[0], some[n - 1]]).toEqual([HW2_ROUTE[0], HW2_ROUTE[8]])
    }
    expect(routeStages(1)).toEqual([HW2_ROUTE[8]])
  })

  it('leaves the rest of the sheet its say', () => {
    const plan = planCampaign({ ...STORY, start: 'beach', town: 'camp', startTier: 'expert' }, 5)
    expect([plan.start.kind, plan.town]).toEqual(['beach', 'camp'])
    // a strong start is not sent back to weaker tiers
    expect(plan.acts.map((a) => a.tier)).toEqual(['expert', 'expert', 'expert', 'expert', 'expert', 'expert', 'master', 'master', 'master'])
  })

  it('tells the story: the king in every brief, and something found at every boss', () => {
    const r = gen({ victorySlides: true })
    const lang = r.files.find((f) => f.path.endsWith('.lang'))!.content
    HW2_ROUTE.forEach((s, i) => {
      // the quest has it, and the king from the second act on
      expect(lang.match(new RegExp(`quest\\.act${i + 1}\\.detail`, 'g')), s.name).toHaveLength(1)
      if (i > 0) expect(lang, s.name).toContain(`giver.act${i + 1}.brief`)
      const arena = readLevel(r.files.find((f) => f.path.endsWith(`/act${i + 1}_boss.lvl`))!.content).level
      const said = arena.scripts.filter((x) => x.cls === 'AnnounceText').map((x) => x.params.find((p) => p.name === 'Text')?.value)
      if (i < 8) expect(said, s.name).toContain(s.found)
    })
    // the latest brief first: a dialog shows its first prompt that fits (G1)
    const inScript = r.files.find((f) => f.content.includes('SetText(') && f.content.includes('giver.act2.brief'))!.content
    expect([...inScript.matchAll(/SetText\("[^"]*giver\.act(\d)\.brief"/g)].map((m) => Number(m[1]))).toEqual([9, 8, 7, 6, 5, 4, 3, 2])
  })

  // one test each: together they take half a minute on a busy PC
  it.each([{ acts: 1 }, { acts: 4, hub: 'acts' }, { actZones: false }, { acts: 5, totalWar: true }, { bossesPerArena: 2, sideQuests: 'some' }] as Array<Partial<CampaignParameters>>)('works with every option that touches the acts: %j', (params) => {
    gen(params, 7)
  })

  it('has presets in a group of their own', () => {
    const mine = PRESETS.filter((p) => p.group === 'hw2')
    expect(mine.map((p) => [p.params.route, p.params.acts, p.params.floorsPerAct, p.params.xpMultiplier])).toEqual([['hw2', 9, 3, 1], ['hw2', 9, 2, 4], ['hw2', 9, 1, 6]])
  })
})
