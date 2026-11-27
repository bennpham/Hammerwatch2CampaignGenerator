import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, FLOOR_THEMES, generateCampaign } from '../src/generator'
import type { CampaignParameters, GeneratedFile } from '../src/generator'
import { checkScenario, exitTargets, levelStarts } from '../src/generator/check'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level, Hw2Script } from '../src/generator/hw2/model'
import { roomExits } from '../src/generator/catalog/randomCave'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}

function file(files: GeneratedFile[], path: string): string {
  const f = files.find((x) => x.path === path)
  if (f === undefined) throw new Error(`no ${path}`)
  return f.content
}

function lvl(files: GeneratedFile[], name: string): Hw2Level {
  return readLevel(file(files, `levels/hw2cg_42/${name}.lvl`)).level
}

function scripts(l: Hw2Level, cls: string): Hw2Script[] {
  return l.scripts.filter((s) => s.cls === cls)
}

function str(s: Hw2Script, name: string): string | undefined {
  const p = s.params.find((x) => x.name === name)
  return p?.kind === 'string' ? p.value : undefined
}

function num(s: Hw2Script, name: string): number | undefined {
  const p = s.params.find((x) => x.name === name)
  return p?.kind === 'int' || p?.kind === 'float' ? p.value : undefined
}

describe('generateCampaign', () => {
  it('is deterministic per seed', () => {
    expect(gen({}, 7).files).toEqual(gen({}, 7).files)
    expect(gen({}, 7).files).not.toEqual(gen({}, 8).files)
  })

  it('writes the M1 files, all namespaced, and never info.sval', () => {
    const paths = gen().files.map((f) => f.path)
    expect(paths).toEqual([
      'info.xml',
      'logos.png',
      'hw2cg_42.lang',
      'tweak/quests/hw2cg_42.mas',
      'tweak/quests/hw2cg_42.inc',
      'tweak/hw2cg_42_travel.sval',
      'actors/npcs/hw2cg_42_giver.unit',
      'actors/npcs/hw2cg_42_keeper.unit',
      'levels/hw2cg_42/start.lvl',
      'levels/hw2cg_42/town.lvl',
      'levels/hw2cg_42/act1_floor1.lvl',
      'levels/hw2cg_42/act1_floor2.lvl',
      'levels/hw2cg_42/act1_boss.lvl'
    ])
    expect(paths).not.toContain('info.sval')
  })

  it('passes the scenario checks for many seeds, themes and floor counts', () => {
    for (const theme of ['random', ...FLOOR_THEMES.map((t) => t.id)]) {
      for (const floorsPerAct of [1, 2, 5]) {
        for (const seed of [0, 1, 99, 123456, 2 ** 31 - 1]) {
          const r = generateCampaign({ ...DEFAULT_PARAMETERS, theme, floorsPerAct }, seed)
          expect(r.ok, `${theme}/${floorsPerAct} seed ${seed}: ${r.ok ? '' : r.errors.join('\n')}`).toBe(true)
          if (!r.ok) continue
          const levels = r.files.filter((f) => f.path.endsWith('.lvl')).map((f) => ({ path: f.path, level: readLevel(f.content).level }))
          // the re-read files pass too (no problem hides in the writer)
          expect(checkScenario(levels, { ownFiles: r.files.map((f) => f.path) })).toEqual([])
        }
      }
    }
  })

  it('defaults to 8 players and forced persistent characters', () => {
    const info = file(gen().files, 'info.xml')
    expect(info).toContain('<players min="1" max="8" />')
    expect(info).toContain('<modifier forced="true" id="PERSISTENT_CHARS" />')
    expect(info).not.toContain('Rogue-like')
    expect(file(gen({ persistentCharacters: false }).files, 'info.xml')).not.toContain('PERSISTENT_CHARS')
    expect(file(gen({ maxPlayers: 16 }).files, 'info.xml')).toContain('max="16"')
  })

  it('chains start → town → floors → arena, and the waystone to the act', () => {
    const r = gen()
    const start = lvl(r.files, 'start')
    const town = lvl(r.files, 'town')
    const f1 = lvl(r.files, 'act1_floor1')
    const f2 = lvl(r.files, 'act1_floor2')
    const arena = lvl(r.files, 'act1_boss')
    expect(exitTargets(start).map((t) => [t.level, t.startId])).toEqual([['levels/hw2cg_42/town.lvl', 'from_start']])
    expect(exitTargets(town).map((t) => [t.level, t.startId])).toEqual([['levels/hw2cg_42/act1_floor1.lvl', 'random-instance']])
    expect(exitTargets(f1).map((t) => [t.level, t.startId])).toEqual([
      ['levels/hw2cg_42/town.lvl', 'from_act'],
      ['levels/hw2cg_42/act1_floor2.lvl', 'random-instance']
    ])
    expect(exitTargets(f2).map((t) => [t.level, t.startId])).toEqual([
      ['levels/hw2cg_42/act1_floor1.lvl', 'random_secondary-instance'],
      ['levels/hw2cg_42/act1_boss.lvl', 'from_floor']
    ])
    expect(exitTargets(arena).map((t) => [t.level, t.startId])).toEqual([['levels/hw2cg_42/town.lvl', 'town-return']])
    const travel = file(r.files, 'tweak/hw2cg_42_travel.sval')
    expect(travel).toContain('<loader>TravelAgency::LoadMultiple</loader>')
    expect(travel.match(/<string name="level">/g)).toHaveLength(1)
    expect(travel).toContain('<s>flag</s><s>is</s><s>hw2cg_42_act1_reached</s>')
    expect(scripts(town, 'AllPlayersTravel').map((s) => str(s, 'TravelAgencyID'))).toEqual(['hw2cg_42_waystone'])
  })

  it('gives every level an announcement that fits, a minimap reveal and a ping waypoint', () => {
    const r = gen()
    for (const name of ['start', 'town', 'act1_floor1', 'act1_floor2', 'act1_boss']) {
      const l = lvl(r.files, name)
      const ann = scripts(l, 'AnnounceText')[0]
      expect(str(ann, 'Title')!.length, name).toBeLessThanOrEqual(30)
      expect(str(ann, 'Text')!.length, name).toBeLessThanOrEqual(50)
      expect(scripts(l, 'ExploreMinimap'), name).toHaveLength(1)
      expect(scripts(l, 'WaypointAdd').some((w) => str(w, 'Sprite') === 'waypoint-player-ping'), name).toBe(true)
    }
  })

  it('puts the floor waypoint on the exit it reveals', () => {
    const r = gen()
    const f1 = lvl(r.files, 'act1_floor1')
    const room = str(scripts(f1, 'SpawnPrefab')[0], 'Prefab')!
    const reveal = scripts(f1, 'ExecuteScriptsRanged')[0]
    const way = scripts(f1, 'WaypointAdd')[0]
    const exits = roomExits(room)
    // the reveal sits on the exit's link (offset from its origin), the waypoint by its door
    expect(exits.some((e) => Math.abs(e.x - way.x) <= 16 && Math.abs(e.y - way.y) <= 16)).toBe(true)
    expect(Math.hypot(reveal.x - way.x, reveal.y - way.y)).toBeLessThan(220)
    expect(str(reveal, 'ScriptComment')).toBe('show_secondary_exit')
  })

  it('has a Town respawn point named by a .lang key, and none outside town', () => {
    const r = gen()
    const respawns = r.files
      .filter((f) => f.path.endsWith('.lvl'))
      .flatMap((f) => scripts(readLevel(f.content).level, 'SetRespawnPoint').map((s) => ({ path: f.path, s })))
    expect(respawns).toHaveLength(1)
    expect(respawns[0].path).toBe('levels/hw2cg_42/town.lvl')
    expect(num(respawns[0].s, 'SpawnpointType')).toBe(1)
    const name = str(respawns[0].s, 'Name')!
    expect(name).toBe('.hw2cg_42.location.town')
    expect(file(r.files, 'hw2cg_42.lang')).toContain('<string name="hw2cg_42.location.town">')
  })

  it('builds the boss arena to survive the boss-bar bug: reset entry, no save, spawn on step-in', () => {
    const r = gen()
    const arena = lvl(r.files, 'act1_boss')
    expect(arena.gameMode?.allowSave).toBe(false)
    expect(levelStarts(arena)).toEqual(new Set(['from_floor']))
    const f2 = lvl(r.files, 'act1_floor2')
    const reset = scripts(f2, 'SetScriptParamBool')
    expect(reset.map((s) => str(s, 'Param'))).toEqual(['ResetLevel'])
    expect(scripts(lvl(r.files, 'act1_floor1'), 'SetScriptParamBool')).toEqual([])
    const step = scripts(arena, 'AreaTrigger')[0]
    const spawn = scripts(arena, 'SpawnUnit').find((s) => str(s, 'UnitType')!.startsWith('actors/bosses/'))!
    expect(spawn.executeOnStart).toBe(false)
    expect(step.connections.map(([id]) => id)).toContain(spawn.id)
    const popup = scripts(arena, 'OpenPopupWindow')[0]
    expect(str(popup, 'Filename')).toBe('gui/slideshow/popup_end.gui')
    expect(str(popup, 'Class')).toBe('EndPopupWindow')
  })

  it('starts the main quest on a new character and on entry, and chains the giver prompts', () => {
    const r = gen()
    const start = lvl(r.files, 'start')
    const created = scripts(start, 'GameEventTrigger').find((s) => num(s, 'Event') === 10)!
    const check = scripts(start, 'CheckQuest')[0]
    expect(created.connections.map(([id]) => id)).toEqual([check.id])
    expect(str(check, 'QuestID')).toBe('hw2cg_42_mq_town')
    expect(num(check, 'State')).toBe(0)
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    // one prompt per quest, in chain order, then a plain talk line
    const prompts = [...inc.matchAll(/^\t(AddQuestPrompt|AddTimedPrompt)\("([^"]*)"\);/gm)]
    expect(prompts.map((m) => `${m[1]}:${m[2]}`)).toEqual(['AddQuestPrompt:hw2cg_42_mq_town', 'AddQuestPrompt:hw2cg_42_mq_act1', 'AddTimedPrompt:'])
    expect(inc).toContain('AddConditional("<s>quest</s><s>not finished</s><s>hw2cg_42_mq_town</s>");')
    expect(inc).toContain('AddRewardQuest("hw2cg_42_mq_act1_boss");')
    expect(inc).not.toContain('<s>time</s>')
    const mas = file(r.files, 'tweak/quests/hw2cg_42.mas')
    expect(mas).toContain('%include "tweak/quests/hw2cg_42.inc"')
    expect(mas).toContain('GenerateFiles("temp/hw2cg_42_quests.sval", "temp/hw2cg_42_dialog.sval");')
    const npc = file(r.files, 'actors/npcs/hw2cg_42_giver.unit')
    expect(npc).toContain('<f>0</f><s>temp/hw2cg_42_dialog.sval:hw2cg_42_giver</s>')
    expect(npc.match(/<f>/g)).toHaveLength(2)
  })

  it('places the road enemies from an on-start link, not from _autostart (no level_setup.pfb there)', () => {
    const start = lvl(gen().files, 'start')
    const place = scripts(start, 'PlaceEnemies')[0]
    const link = start.scripts.find((s) => s.connections.some(([id]) => id === place.id))!
    expect(link.cls).toBe('ScriptLink')
    expect(link.executeOnStart).toBe(true)
    expect(scripts(start, 'EnemyPlacement')).toHaveLength(2)
    expect(start.prefabs).toEqual([])
  })

  it('puts a shopkeeper behind the stall whose dialog opens the same shop', () => {
    const r = gen()
    const town = lvl(r.files, 'town')
    expect(town.units.some((u) => u.path === 'actors/npcs/hw2cg_42_keeper.unit')).toBe(true)
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    expect(inc).toContain('CreateDialog("hw2cg_42_keeper", ".hw2cg_42.npc.keeper.name");\n\tAddShopPrompt("tweak/shop/shops.sval:donnie_shop");')
    expect(file(r.files, 'actors/npcs/hw2cg_42_keeper.unit')).toContain('temp/hw2cg_42_dialog.sval:hw2cg_42_keeper')
    expect(scripts(town, 'ShopArea').map((s) => str(s, 'Shop'))).toEqual(['tweak/shop/shops.sval:donnie_shop'])
  })

  it('adds the debug kill statue only when asked, without changing the campaign', () => {
    const plain = gen()
    const debug = gen({ debugTools: true })
    expect(scripts(lvl(plain.files, 'act1_boss'), 'DamageUnits')).toEqual([])
    const kill = scripts(lvl(debug.files, 'act1_boss'), 'DamageUnits')
    expect(kill).toHaveLength(1)
    expect(file(debug.files, 'info.xml')).toContain('#42 (debug)')
    expect(debug.summary).toEqual(plain.summary)
    expect(file(debug.files, 'levels/hw2cg_42/act1_floor1.lvl')).toBe(file(plain.files, 'levels/hw2cg_42/act1_floor1.lvl'))
  })

  it('rejects bad parameters instead of crashing', () => {
    for (const bad of [{ maxPlayers: 0 }, { maxPlayers: 17 }, { floorsPerAct: 0 }, { floorsPerAct: 1.5 }, { theme: 'lava' }, { name: ' ' }, { lootChance: 2 }]) {
      const r = generateCampaign({ ...DEFAULT_PARAMETERS, ...bad }, 1)
      expect(r.ok, JSON.stringify(bad)).toBe(false)
    }
    expect(generateCampaign(DEFAULT_PARAMETERS, -1).ok).toBe(false)
    expect(generateCampaign(DEFAULT_PARAMETERS, 1.5).ok).toBe(false)
  })
})
