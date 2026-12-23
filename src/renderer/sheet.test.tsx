import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CHOICES, DEFAULT_PARAMETERS, ENDGAME_START, LIMITS, XP_MULTIPLIER_RANGE, generateCampaign } from '../generator'
import type { CampaignParameters } from '../generator'
import type { InitialState } from '../shared/ipc'
import { ActChain } from './ActChain'
import { ParameterSheet } from './ParameterSheet'

const init: InitialState = {
  settings: { hammerwatchPath: '', keepSource: false },
  defaults: DEFAULT_PARAMETERS,
  choices: CHOICES,
  limits: LIMITS,
  xpRange: XP_MULTIPLIER_RANGE,
  endgame: ENDGAME_START
}
const sheet = (params: Partial<CampaignParameters> = {}): string => renderToStaticMarkup(<ParameterSheet init={init} params={{ ...DEFAULT_PARAMETERS, ...params }} onChange={() => {}} />)

describe('the parameter sheet', () => {
  it('has every option once', () => {
    const shown = [...sheet().matchAll(/data-option="([^"]+)"/g)].map((m) => m[1])
    expect(shown.sort()).toEqual(Object.keys(DEFAULT_PARAMETERS).sort())
  })

  it('starts at 8 players, and with every race, boss, look and biome ticked', () => {
    const html = sheet()
    expect(/data-option="maxPlayers".*?value="(\d+)"/.exec(html)![1]).toBe('8')
    for (const [key, all] of Object.entries(CHOICES)) {
      const field = new RegExp(`<fieldset data-option="${key}">.*?</fieldset>`).exec(html)![0]
      expect(field.match(/checked=""/g), key).toHaveLength(all.length)
    }
    const some = /<fieldset data-option="bosses">.*?<\/fieldset>/.exec(sheet({ bosses: ['dace', 'judge'] }))![0]
    expect(some.match(/checked=""/g)).toHaveLength(2)
  })

  it('locks the quest shops without side quests', () => {
    expect(/data-option="questShops"><input[^>]*>/.exec(sheet({ sideQuests: 'none' }))![0]).toContain('disabled')
    expect(/data-option="questShops"><input[^>]*>/.exec(sheet())![0]).not.toContain('disabled')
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
