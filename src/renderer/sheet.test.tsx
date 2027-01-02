import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CHOICES, DEFAULT_PARAMETERS, DEFAULT_PRESET, ENDGAME_START, LIMITS, MULTIPLIER_RANGES, PRESETS, PRESET_GROUPS, generateCampaign } from '../generator'
import type { CampaignParameters } from '../generator'
import type { InitialState } from '../shared/ipc'
import { ActChain } from './ActChain'
import { ParameterSheet } from './ParameterSheet'
import { PresetGuide } from './PresetGuide'

const init: InitialState = {
  settings: { hammerwatchPath: '', keepSource: false },
  defaults: DEFAULT_PARAMETERS,
  choices: CHOICES,
  limits: LIMITS,
  multipliers: MULTIPLIER_RANGES,
  presets: PRESETS,
  presetGroups: PRESET_GROUPS,
  endgame: ENDGAME_START
}
const sheet = (params: Partial<CampaignParameters> = {}): string => renderToStaticMarkup(<ParameterSheet init={init} params={{ ...DEFAULT_PARAMETERS, ...params }} onChange={() => {}} />)

describe('the parameter sheet', () => {
  it('has every option once', () => {
    const shown = [...sheet().matchAll(/data-option="([^"]+)"/g)].map((m) => m[1])
    expect(shown.sort()).toEqual(Object.keys(DEFAULT_PARAMETERS).sort())
  })

  it('starts at 8 players, and with every race, boss and biome ticked, and the looks that were played', () => {
    const html = sheet()
    expect(/data-option="maxPlayers".*?value="(\d+)"/.exec(html)![1]).toBe('8')
    for (const [key, all] of Object.entries(CHOICES)) {
      const field = new RegExp(`<fieldset data-option="${key}">.*?</fieldset>`).exec(html)![0]
      expect(field.match(/checked=""/g), key).toHaveLength(all.filter((c) => c.extra !== true).length)
    }
    const some = /<fieldset data-option="bosses">.*?<\/fieldset>/.exec(sheet({ bosses: ['dace', 'judge'] }))![0]
    expect(some.match(/checked=""/g)).toHaveLength(2)
  })

  it('locks the quest shops without side quests', () => {
    expect(/data-option="questShops"><input[^>]*>/.exec(sheet({ sideQuests: 'none' }))![0]).toContain('disabled')
    expect(/data-option="questShops"><input[^>]*>/.exec(sheet())![0]).not.toContain('disabled')
  })
})

describe('the presets', () => {
  const guide = (params: CampaignParameters): string => renderToStaticMarkup(<PresetGuide init={init} params={params} disabled={false} onLoad={() => {}} />)

  it('are all there to load, with the one in use named beside the button', () => {
    const html = guide(DEFAULT_PRESET.params)
    for (const p of PRESETS) expect(html).toContain(`<dt>${p.label}`)
    expect(html.match(/>Load<\/button>/g)).toHaveLength(PRESETS.length)
    expect(html).toContain('<span class="muted">The Long Road</span>')
    expect(guide({ ...DEFAULT_PRESET.params, acts: 5 })).toContain('Your own settings')
  })

  it('fold by group, with only the HW2 story open at first', () => {
    const groups = [...guide(DEFAULT_PRESET.params).matchAll(/<details class="preset-group"( open="")?><summary>([^<]*)/g)].map((m) => [m[2].trim(), m[1] !== undefined])
    expect(groups).toEqual(PRESET_GROUPS.map((g) => [g.label, g.id === 'hw2']))
    expect(PRESET_GROUPS[0].id).toBe('hw2')
  })
})

describe('the act chain', () => {
  it('shows every stop, in order', () => {
    const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 3, floorsPerAct: 2, hub: 'acts', totalWar: true }, 42)
    if (!r.ok) throw new Error(r.errors.join('\n'))
    const text = renderToStaticMarkup(<ActChain summary={r.summary} />).replace(/&#x27;/g, "'")
    const stops = [r.summary.town, ...r.summary.acts.flatMap((a) => [`${a.number}: ${a.name}`, ...(a.town === null ? [] : [a.town]), a.zone!, ...a.floors.map((f) => `Depth ${f.depth}<`), a.boss, ...a.companions]), 'Victory']
    let at = 0
    for (const s of stops) {
      const next = text.indexOf(s, at)
      expect(next, s).toBeGreaterThanOrEqual(at)
      at = next
    }
  })
})
