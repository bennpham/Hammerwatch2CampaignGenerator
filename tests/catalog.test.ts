import { execFileSync } from 'child_process'
import { readdirSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { HOOKSHOT_ITEM } from '../src/generator/levels/common'
import { hw2AssetExists, regionExists, shopExists, tilesetSize } from '../src/generator/catalog/assets'
import { roomExits, roomsWithExits, secondExitSpots } from '../src/generator/catalog/randomCave'
import { HW2_ENEMY_RACES, HW2_SECOND_EXIT_OFFSETS } from '../src/generator/catalog/hw2Assets.generated'
import { ALLIED_RACES, FLOOR_THEMES, TIERS, racesForTier, themeRooms, themeSizes } from '../src/generator/catalog/themes'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Script } from '../src/generator/hw2/model'
import { HW2_ROOT, assetFile, teamOf } from './hw2Install'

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
    // 5 s alone, but it reads the whole install while every other file runs beside it
  }, 120_000)
})

describe.skipIf(HW2_ROOT === null)('lever gates (the game install)', () => {
  const value = (s: Hw2Script, name: string): unknown => (s.params.find((p) => p.name === name) as { value?: unknown } | undefined)?.value

  it.each(FLOOR_THEMES.map((t) => [t.id, t] as const))('%s: the gate events open every keyless gate, and nothing else', (_id, theme) => {
    const pieces = `prefabs/__levels/${theme.themeEvent}`
    const files = [
      ...readdirSync(join(HW2_ROOT!, 'unpacked_assets_137', pieces)).filter((f) => f.endsWith('.pfb')).map((f) => `${pieces}/${f}`),
      ...themeSizes(theme).flatMap((size) => themeRooms(theme, size))
    ]
    expect(files.length).toBeGreaterThan(50)
    let opened = 0
    for (const f of files) {
      const text = assetFile(f)
      if (!text.includes('>DoorHelper<') && !theme.gateEvents.some((e) => text.includes(`"EventName">${e}<`))) continue
      const { scripts } = readLevel(text).level
      const byId = new Map(scripts.map((s) => [s.id, s]))
      const reached = new Set<number>()
      const stack = scripts.filter((s) => s.cls === 'GlobalEventTrigger' && theme.gateEvents.includes(s.label ?? '')).map((s) => s.id)
      while (stack.length > 0) {
        const id = stack.pop()!
        if (reached.has(id)) continue
        reached.add(id)
        const s = byId.get(id)!
        expect(['GlobalEventTrigger', 'ScriptLink', 'DoorHelper'], `${f} #${id}`).toContain(s.cls)
        if (s.cls === 'DoorHelper') expect(value(s, 'KeyItemID'), `${f} #${id}`).toBeUndefined()
        stack.push(...s.connections.map(([to]) => to))
      }
      for (const s of scripts) {
        if (s.cls !== 'DoorHelper' || value(s, 'KeyItemID') !== undefined) continue
        expect(reached.has(s.id), `${f}: gate #${s.id} stays shut`).toBe(true)
        opened++
      }
    }
    expect(opened > 0).toBe(theme.gateEvents.length > 0)
  }, 120_000)
})

describe('enemy races', () => {
  it('has hostile races for every tier, and never picks an allied one', () => {
    for (const tier of TIERS) {
      expect(racesForTier(tier).length, tier).toBeGreaterThan(0)
      for (const r of ALLIED_RACES) expect(racesForTier(tier)).not.toContain(r)
    }
  })

  it.skipIf(HW2_ROOT === null)('puts each race at the tier of most of its units: the dead are expert, boars and wasps adept (hw2cg_352)', () => {
    for (const [race, def] of Object.entries(HW2_ENEMY_RACES)) {
      const tiers = def.units.map((u) => /<string name="tier">(\w+)</.exec(assetFile(u))?.[1]).filter((t) => t !== undefined)
      const at = (tier: string) => tiers.filter((t) => t === tier).length
      for (const tier of TIERS) expect(at(def.tier!), `${race}: ${tier}`).toBeGreaterThanOrEqual(at(tier))
    }
    expect(racesForTier('expert')).toContain('horde')
    for (const r of ['boar', 'wasp', 'thief']) expect(racesForTier('adept')).toContain(r)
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
    const peaceful = (team: string | undefined) => team === undefined || team === 'player' || team === 'neutral' || team === 'critter' || team.endsWith('_friendly')
    const allied = Object.keys(HW2_ENEMY_RACES).filter((r) => HW2_ENEMY_RACES[r].units.some((u) => peaceful(teamOf(u))))
    expect(allied).toEqual([...ALLIED_RACES])
  })
})
