import { execFileSync } from 'child_process'
import { describe, expect, it } from 'vitest'
import { hw2AssetExists, regionExists, shopExists, tilesetSize } from '../src/generator/catalog/assets'
import { roomExits, roomsWithExits, secondExitSpots } from '../src/generator/catalog/randomCave'
import { HW2_SECOND_EXIT_OFFSETS } from '../src/generator/catalog/hw2Assets.generated'
import { HW2_ROOT } from './hw2Install'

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
