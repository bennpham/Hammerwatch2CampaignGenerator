import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { readLevel } from '../src/generator/hw2/levelReader'
import { HW2_ROOT, assetFile } from './hw2Install'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 2, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
/** the level the lobby starts a new game in */
const startPath = (r: ReturnType<typeof gen>): string => / lvl="([^"]+)"/.exec(r.files.find((f) => f.path === 'info.xml')!.content)![1]
const param = (s: { params: Array<{ name: string; value: unknown }> }, name: string): unknown => s.params.find((p) => p.name === name)?.value

describe('the victory slides', () => {
  it('are off by default, and touch only the start level and the last arena', () => {
    expect(DEFAULT_PARAMETERS.victorySlides).toBe(false)
    const plain = gen()
    expect(plain.files.some((f) => /_victory_\d|_opening/.test(f.path))).toBe(false)
    const levels = (r: typeof plain) => r.files.filter((f) => f.path.endsWith('.lvl') && !/act2_boss\.lvl$/.test(f.path) && f.path !== startPath(r)).map((f) => f.content)
    expect(levels(gen({ victorySlides: true }))).toEqual(levels(plain))
  })

  it('lie on top of the victory window, first slide uppermost, and open before the hole home', () => {
    const r = gen({ victorySlides: true })
    const all = readLevel(r.files.find((f) => f.path.endsWith('act2_boss.lvl'))!.content).level.scripts
    const won = all.find((s) => s.label === 'won')!
    const delayTo = (id: number): number => won.connections.find(([to]) => to === id)![1]
    const opened = all
      .filter((s) => s.cls === 'OpenPopupWindow')
      .sort((a, b) => delayTo(a.id) - delayTo(b.id))
    expect(opened.map((s) => param(s, 'Filename'))).toEqual(['gui/hw2cg_42_victory.gui', 'gui/hw2cg_42_victory_2.gui', 'gui/hw2cg_42_victory_1.gui'])
    expect(new Set(opened.map((s) => delayTo(s.id))).size).toBe(3)
    // the plain PopupWindow: no class of its own, no slideshow (which unlocks achievements)
    expect(opened.every((s) => param(s, 'Class') === undefined)).toBe(true)
    expect(all.some((s) => s.cls === 'OpenSlideShow')).toBe(false)
    const hole = all.find((s) => s.cls === 'ToggleScripts' && won.connections.some(([to]) => to === s.id))!
    expect(delayTo(opened[2].id)).toBeLessThan(delayTo(hole.id))
  })

  it('tell how it begins in the start level, once, when the whole party is there', () => {
    for (const start of ['road', 'beach', 'escape', 'desert'] as const) {
      const r = gen({ victorySlides: true, start })
      const withOpening = r.files.filter((f) => f.path.endsWith('.lvl') && f.content.includes('hw2cg_42_opening.gui')).map((f) => f.path)
      expect(withOpening, start).toEqual([startPath(r)])
      const { level } = readLevel(r.files.find((f) => f.path === startPath(r))!.content)
      const popup = level.scripts.filter((s) => s.cls === 'OpenPopupWindow')
      expect(popup.map((s) => param(s, 'Filename'))).toEqual(['gui/hw2cg_42_opening.gui'])
      // everyone here -> not shown yet? -> mark it shown -> the popup, and nothing else opens it
      const into = level.scripts.filter((s) => s.connections.some(([to]) => to === popup[0].id))
      expect(into.map((s) => [s.cls, param(s, 'Flag')])).toEqual([['SetFlag', 'hw2cg_42_opening']])
      const check = level.scripts.find((s) => s.cls === 'CheckFlag' && param(s, 'Flag') === 'hw2cg_42_opening')!
      expect([param(check, 'OnFalse'), param(check, 'OnTrue')]).toEqual([[into[0].id], undefined])
      const all = level.scripts.find((s) => s.cls === 'AllPlayersAreaTrigger')!
      expect(param(all, 'OnAllEntered')).toEqual([check.id])
      // the area lies on the spot a new game starts on
      const sensor = level.units.find((u) => u.id === (param(all, 'Areas') as number[])[0])!
      const spawn = level.scripts.find((s) => s.cls === 'LevelStart' && param(s, 'StartID') === undefined)!
      expect([sensor.x, sensor.y]).toEqual([spawn.x, spawn.y])
    }
  })

  it.skipIf(HW2_ROOT === null)('the scripts behind it have the fields we write', () => {
    for (const [file, fields] of [
      ['Triggers/AllPlayersAreaTrigger', ['Areas', 'OnAllEntered']],
      ['Conditionals/CheckFlag', ['Flag', 'OnFalse']]
    ] as const) {
      const src = assetFile(`scripts/WorldScript/${file}.as`)
      for (const f of fields) expect(src).toMatch(new RegExp(`\\b${f};`))
    }
  })

  it('can always be closed, and have their words in the shipped .lang file', () => {
    for (const start of ['road', 'beach', 'escape', 'desert'] as const) {
      const r = gen({ victorySlides: true, start, sideQuests: 'none', totalWar: true, acts: 8 })
      const lang = r.files.find((f) => f.path.endsWith('.lang'))!.content
      const guis = r.files.filter((f) => /_(victory_\d|opening)\.gui$/.test(f.path))
      expect(guis).toHaveLength(3)
      for (const g of guis) {
        expect([...g.content.matchAll(/func="([^"]+)"/g)].map((m) => m[1])).toEqual(['close'])
        const texts = [...g.content.matchAll(/ text="\.([^"]+)"/g)].map((m) => m[1])
        expect(texts).toHaveLength(3)
        for (const t of texts) expect(lang).toContain(`<string name="${t}">`)
      }
      const words = [...lang.matchAll(/(?:victory\.slide\d|opening)\.text">([^<]*)</g)].map((m) => m[1])
      expect(words).toHaveLength(3)
      // about four lines of the 440 px column at the most crowded
      for (const w of words) expect(w.length, w).toBeLessThan(520)
    }
  })
})
