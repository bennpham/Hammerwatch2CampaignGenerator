import { Hw2Level, P } from '../hw2/model'
import type { Hw2Script } from '../hw2/model'
import type { BossEventSpawn } from '../catalog/bosses'
import type { FloorTheme } from '../catalog/themes'
import type { ExitTarget } from './caveFloor'
import { EVENT_CREATED_CHARACTER, FLAG_RUN, QUEST_FINISHED, TOGGLE_ENABLE, WAYPOINT_FORWARD, addGuidance, addLight, paintWalledArea, px } from './common'

/** total XP for level 50 (PlayerRecord.as: 1000 · L², cumulative), as the P2 probe gave */
const LEVEL_50_XP = 2401000

/**
 * A boss arena, built around the engine's lost-boss-bar-on-reload bug (E2):
 *
 * - it is only ever entered through an exit with `ResetLevel` (the floor
 *   above sets it), and `AllowSave f` like the official boss levels;
 * - there is no respawn point inside, so a wipe sends the party to town and
 *   the next attempt is a fresh fight;
 * - the stock boss is spawned by script when the party steps in (E1), so it
 *   never survives a reload. Unit events its official arena answers with
 *   spawns (Sinkage's reinforcements) are answered here the same way.
 *
 * When the boss dies (E3): a victory announcement, the act's boss quest
 * finished, a Run flag, and holes that open: home to town, and on an act
 * boss, onward into the next act. On the final boss, the end popup with
 * Continue / Exit game (E4). Pure, no RNG.
 */

export const FROM_ACT_FLOOR = 'from_floor'

export interface BossArenaSpec {
  theme: FloorTheme
  boss: { unit: string; name: string; events?: readonly BossEventSpawn[] }
  /** quest the kill finishes (it also has a kill mission; this makes sure); none in probes */
  quest?: string
  victoryFlag: string
  /** where the hole that opens after the fight leads home */
  home: ExitTarget
  /** an act boss: the hole into the next act, entered fresh (going down) */
  onward?: ExitTarget & { resetLevel: boolean }
  /** the campaign's last boss: open the end popup */
  final: boolean
  announce: { title: string; text: string }
  fight: { title: string; text: string }
  victory: { title: string; text: string }
  /** a default LevelStart too, so the arena can be a start level (probes) */
  defaultStart?: boolean
  /** testing aid: a statue by the arrival point that kills the boss outright (the E6 probe's DamageUnits) */
  debugKill?: boolean
  /**
   * testing aid for start-level arenas (the boss probe): level 50 when a
   * character is created (GiveExperience, P2), and a statue that makes its
   * user immortal and refills their potions (ToggleImmortality, PotionRefill)
   */
  testKit?: boolean
}

const W = 40
const H = 44
const BOSS_AT = { x: px(W / 2), y: px(13) }
const HOME_AT = { x: px(W / 2 - 4), y: px(24) }
const ONWARD_AT = { x: px(W / 2 + 4), y: px(24) }
const ARRIVE_AT = { x: px(W / 2), y: px(H - 5) }
/** the party crosses this line to start the fight */
const FIGHT_LINE_Y = px(H - 14)
const END_POPUP_DELAY_MS = 4000
const HOLES_DELAY_MS = 1500

export function arenaSize(): { width: number; height: number } {
  return { width: W, height: H }
}

export function buildBossArena(spec: BossArenaSpec): Hw2Level {
  const lvl = new Hw2Level('effects/env/boss_challange.env')
  lvl.gameMode = { cls: 'DungeonGameMode', defaultRegion: spec.theme.region, allowSave: false }
  // a clipped-corner hall, so the room reads as an arena rather than a box
  const corner = (x: number, y: number): boolean => Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < 5
  paintWalledArea(lvl, W, H, { floor: spec.theme.arenaTileset, walls: spec.theme.arenaWalls, solid: corner })

  if (spec.defaultStart === true) lvl.addScript('LevelStart', ARRIVE_AT.x, ARRIVE_AT.y, [], { label: 'new game' })
  lvl.addScript('LevelStart', ARRIVE_AT.x, ARRIVE_AT.y, [P.str('StartID', FROM_ACT_FLOOR)], { label: FROM_ACT_FLOOR })

  const { waypoint } = addGuidance(
    lvl,
    {
      title: spec.announce.title,
      text: spec.announce.text,
      reveal: { x: px(W / 2), y: px(H / 2), radius: 1200 },
      forward: { x: px(W / 2), y: FIGHT_LINE_Y - px(4) }
    },
    { x: ARRIVE_AT.x - 160, y: ARRIVE_AT.y }
  )

  // --- the fight starts when the party steps in ---------------------------------------
  const line = lvl.addRectSensor(px(W / 2), FIGHT_LINE_Y, px(W - 8), px(2))
  const stepIn = lvl.addScript('AreaTrigger', px(W / 2) + 160, FIGHT_LINE_Y, [P.int('Event', 1), P.ids('Areas', [line.id])], {
    triggerTimes: 1,
    label: 'fight starts'
  })
  const spawn = lvl.addScript('SpawnUnit', BOSS_AT.x, BOSS_AT.y, [P.str('UnitType', spec.boss.unit)], { label: spec.boss.name })
  const fightText = lvl.addScript('AnnounceText', BOSS_AT.x + 32, BOSS_AT.y, [P.str('Title', spec.fight.title), P.str('Text', spec.fight.text)])
  lvl.link(stepIn, spawn)
  lvl.link(stepIn, fightText)
  if (waypoint !== null) {
    const drop = lvl.addScript('WaypointRemove', px(W / 2) + 192, FIGHT_LINE_Y, [P.ids('AddScripts', [waypoint.id])])
    lvl.link(stepIn, drop)
  }

  // the boss's own calls for help, answered as its official arena does
  let ey = BOSS_AT.y - 96
  for (const ev of spec.boss.events ?? []) {
    const heard = lvl.addScript('UnitEventTrigger', BOSS_AT.x - 160, ey, [P.str('EventName', ev.event), P.sources('#Units', [[spawn.id, 'LastSpawned']])], {
      label: ev.event
    })
    for (let i = 0; i < ev.count; i++) {
      // in a ring around the boss's start, as the stock arena scatters its raiders
      const a = (2 * Math.PI * i) / ev.count
      const s = lvl.addScript('SpawnUnit', Math.round(BOSS_AT.x + 160 * Math.cos(a)), Math.round(BOSS_AT.y + 112 + 96 * Math.sin(a)), [P.str('UnitType', ev.unit)])
      lvl.link(heard, s, 30 * i)
    }
    ey -= 48
  }

  // --- victory --------------------------------------------------------------------------
  const dead = lvl.addScript('UnitDestroyedTrigger', BOSS_AT.x + 64, BOSS_AT.y, [P.sources('#Units', [[spawn.id, 'LastSpawned']])], {
    triggerTimes: 1,
    label: 'boss dead'
  })
  const win = lvl.addScript('AnnounceText', BOSS_AT.x + 96, BOSS_AT.y, [P.str('Title', spec.victory.title), P.str('Text', spec.victory.text)])
  lvl.link(dead, win)
  if (spec.quest !== undefined) {
    const finish = lvl.addScript('SetQuest', BOSS_AT.x + 128, BOSS_AT.y, [P.str('QuestID', spec.quest), P.int('State', QUEST_FINISHED), P.bool('ForceSet', true)])
    lvl.link(dead, finish)
  }
  const flag = lvl.addScript('SetFlag', BOSS_AT.x + 160, BOSS_AT.y, [P.str('Flag', spec.victoryFlag), P.int('State', FLAG_RUN)], { label: spec.victoryFlag })
  lvl.link(dead, flag)

  // the holes: spawned and enabled only once the boss is dead
  const openHole = (at: { x: number; y: number }, target: ExitTarget, resetLevel: boolean, label: string): Hw2Script => {
    const sensor = lvl.addCircleSensor(at.x, at.y, 20)
    const params = [P.ids('Areas', [sensor.id]), P.str('Level', target.level), P.str('StartID', target.startId), P.float('TimeTravelHours', 0)]
    if (resetLevel) params.push(P.bool('ResetLevel', true))
    const exit = lvl.addScript('AllPlayersLevelExit', at.x + 48, at.y + 48, params, { enabled: false, label })
    const hole = lvl.addScript('SpawnUnit', at.x, at.y, [P.str('UnitType', 'doodads/generic/exit_hole.unit'), P.str('SceneName', 'hole_rope')], { label })
    const enable = lvl.addScript('ToggleScripts', at.x + 96, at.y + 48, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [exit.id])])
    const hint = lvl.addScript('ShowFloatingText', at.x, at.y - 24, [P.str('Text', label), P.int('FloatingType', 10)])
    lvl.link(dead, hole, HOLES_DELAY_MS)
    lvl.link(dead, enable, HOLES_DELAY_MS)
    lvl.link(dead, hint, HOLES_DELAY_MS + 500)
    return exit
  }
  const homeAt = spec.onward === undefined ? { x: px(W / 2), y: HOME_AT.y } : HOME_AT
  openHole(homeAt, spec.home, false, 'To town')
  const markAt = spec.onward === undefined ? homeAt : ONWARD_AT
  if (spec.onward !== undefined) openHole(ONWARD_AT, spec.onward, spec.onward.resetLevel, 'Onward')
  const mark = lvl.addScript('WaypointAdd', markAt.x, markAt.y, [P.str('Sprite', WAYPOINT_FORWARD), P.bool('ShowDistance', true)], {
    label: 'way on'
  })
  lvl.link(dead, mark, HOLES_DELAY_MS)
  if (spec.final) {
    const popup = lvl.addScript('OpenPopupWindow', BOSS_AT.x + 192, BOSS_AT.y, [P.str('Filename', 'gui/slideshow/popup_end.gui'), P.str('Class', 'EndPopupWindow')], {
      label: 'end popup'
    })
    lvl.link(dead, popup, END_POPUP_DELAY_MS)
  }

  if (spec.testKit === true) {
    const created = lvl.addScript('GameEventTrigger', ARRIVE_AT.x - 192, ARRIVE_AT.y + 48, [P.int('Event', EVENT_CREATED_CHARACTER)], { label: 'test kit: level 50' })
    const xp = lvl.addScript('GiveExperience', ARRIVE_AT.x - 160, ARRIVE_AT.y + 48, [P.int('Amount', LEVEL_50_XP)])
    lvl.link(created, xp)
    const at = { x: ARRIVE_AT.x - px(8), y: ARRIVE_AT.y - px(2) }
    lvl.addUnit('doodads/generic/statue_armor.unit', at.x, at.y)
    const sensor = lvl.addCircleSensor(at.x, at.y + 16, 32)
    const use = lvl.addScript('UseTrigger', at.x + 32, at.y + 48, [P.ids('Areas', [sensor.id]), P.int('Icon', 1)], { label: 'test kit: immortal' })
    const immortal = lvl.addScript('ToggleImmortality', at.x + 64, at.y + 48, [P.int('State', TOGGLE_ENABLE), P.target('#Units', use.id, 'User')])
    const refill = lvl.addScript('PotionRefill', at.x + 96, at.y + 48, [P.int('State', 1), P.target('#PlayerTarget', use.id, 'User')])
    const told = lvl.addScript('AnnounceText', at.x + 128, at.y + 48, [P.str('Title', 'Blessed'), P.str('Text', 'Immortal, potions full.')])
    lvl.link(use, immortal)
    lvl.link(use, refill)
    lvl.link(use, told)
  }

  if (spec.debugKill === true) {
    const at = { x: ARRIVE_AT.x + px(8), y: ARRIVE_AT.y - px(2) }
    lvl.addUnit('doodads/generic/statue_angel.unit', at.x, at.y)
    const sensor = lvl.addCircleSensor(at.x, at.y + 16, 32)
    const use = lvl.addScript('UseTrigger', at.x + 32, at.y + 48, [P.ids('Areas', [sensor.id]), P.int('Icon', 1)], { label: 'debug: kill the boss' })
    const kill = lvl.addScript('DamageUnits', at.x + 64, at.y + 48, [
      P.sources('#Units', [[spawn.id, 'AllSpawned']]),
      P.int('Damage', 1000000),
      P.int('PureDamage', 1000000),
      P.bool('CanKill', true),
      P.bool('TrueStrike', true)
    ])
    lvl.link(use, kill)
  }

  for (const [x, y] of [
    [8, 8],
    [W - 8, 8],
    [8, H - 8],
    [W - 8, H - 8]
  ] as const) {
    addLight(lvl, px(x), px(y), [0.6, 0.35, 0.25, 0], 260)
  }
  return lvl
}
