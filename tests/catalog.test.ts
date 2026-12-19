import { execFileSync } from 'child_process'
import { describe, expect, it } from 'vitest'
import { HOOKSHOT_ITEM } from '../src/generator/levels/common'
import { hw2AssetExists, regionExists, shopExists, tilesetSize } from '../src/generator/catalog/assets'
import { roomExits, roomsWithExits, secondExitSpots } from '../src/generator/catalog/randomCave'
import { HW2_ENEMY_RACES, HW2_SECOND_EXIT_OFFSETS } from '../src/generator/catalog/hw2Assets.generated'
import { ALLIED_RACES, TIERS, racesForTier } from '../src/generator/catalog/themes'
import { HW2_ROOT, assetFile } from './hw2Install'

describe('asset snapshot', () => {
  it('knows the stock pieces the generator uses', () => {
    expect(hw2AssetExists('prefabs/system/level_setup.pfb')).toBe(true)
    expect(hw2AssetExists('prefabs/system/randomcave_exit_setup.pfb')).toBe(true)
    expect(hw2AssetExists('effects/env/grotto.env')).toBe(true)
    expect(hw2AssetExists('effects/env/boss_challange.env')).toBe(true)
    expect(hw2AssetExists('effects/lights/light_L.png')).toBe(true)
    expect(hw2AssetExists(':Physics_Rectangle')).toBe(true)
    expect(hw2AssetExists('doodads/walls/stone_4/h_32.unit')).toBe(true)
    expect(hw2AssetExists('doodads/walls/stone_4/nope.unit')).toBe(false)
    expect(hw2AssetExists('actors/bosses/shock_widow/boss_shock_widow.unit')).toBe(true)
    expect(hw2AssetExists('actors/npcs/_npc_base2.inc')).toBe(true)
    expect(hw2AssetExists('actors/npcs/_farmer_man_1_idle.png')).toBe(true)
    expect(hw2AssetExists('gui/slideshow/popup_end.gui')).toBe(true)
    expect(hw2AssetExists('scripts/Quests/GenerationHelper.inc')).toBe(true)
    expect(tilesetSize('tilesets/wood_3_32_worn.tileset')).toBe(32)
    expect(shopExists('donnie_shop')).toBe(true)
    expect(regionExists('his_town_haart')).toBe(true)
  })

  it('records the deeper exits of the random rooms', () => {
    const rooms = roomsWithExits('cave_light', 'medium')
    expect(rooms.length).toBeGreaterThan(5)
    for (const r of rooms) {
      expect(hw2AssetExists(r)).toBe(true)
      for (const e of roomExits(r)) expect(Object.keys(HW2_SECOND_EXIT_OFFSETS)).toContain(e.dir)
    }
    // __cave_light_random_medium_a places one east exit at (384, 928)
    const a = 'levels/_random/cave_light/medium/__cave_light_random_medium_a.pfb'
    expect(roomExits(a)).toEqual([{ dir: 'e', x: 384, y: 928 }])
    expect(secondExitSpots(roomExits(a)[0])).toEqual({ reveal: [352, 736], door: [400, 928] })
  })
})

describe.skipIf(HW2_ROOT === null)('scanner', () => {
  it('snapshot matches the installed game', () => {
    expect(() => execFileSync(process.execPath, ['scripts/scan-hw2-assets.mjs', '--check'], { stdio: 'pipe' })).not.toThrow()
  })
})

describe('enemy races', () => {
  it('has hostile races for every tier, and never picks an allied one', () => {
    for (const tier of TIERS) {
      expect(racesForTier(tier).length, tier).toBeGreaterThan(0)
      for (const r of ALLIED_RACES) expect(racesForTier(tier)).not.toContain(r)
    }
  })

  it.skipIf(HW2_ROOT === null)('the Hookshot is a stock quest item with the hook skill, which the flooded prison pieces need', () => {
    const items = assetFile('tweak/items/items_quest.sval')
    const at = items.indexOf(`<string name="id">${HOOKSHOT_ITEM}</string>`)
    expect(at).toBeGreaterThan(0)
    const item = items.slice(at, items.indexOf('</dict>', at))
    // quest quality puts it in the inventory the party shares
    expect(item).toContain('<string name="quality">quest</string>')
    expect(item).toContain('<string name="skill">hook_shot</string>')
    expect(assetFile('prefabs/__levels/theme_prison/x_512_2e.pfb')).toContain('doodads/generic/hookpoint.unit')
  })

  it.skipIf(HW2_ROOT === null)('only the allied races are on a team that leaves the party alone', () => {
    // a unit's own team, or its first include's that names one
    const teamOf = (unit: string): string | undefined => {
      const text = assetFile(unit)
      const own = /name="team">([^<]+)</.exec(text)
      if (own) return own[1]
      for (const m of text.matchAll(/%include "([^"]+)"/g)) {
        const t = /name="team">([^<]+)</.exec(assetFile(m[1]))
        if (t) return t[1]
      }
      return undefined
    }
    const peaceful = (team: string | undefined) => team === undefined || team === 'player' || team === 'neutral' || team === 'critter' || team.endsWith('_friendly')
    const allied = Object.keys(HW2_ENEMY_RACES).filter((r) => HW2_ENEMY_RACES[r].units.some((u) => peaceful(teamOf(u))))
    expect(allied).toEqual([...ALLIED_RACES])
  })
})
