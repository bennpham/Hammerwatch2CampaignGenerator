import { Hw2Level, P } from '../hw2/model'
import type { FloorTheme } from '../catalog/themes'
import type { ExitTarget } from './caveFloor'
import { FLAG_RUN, QUEST_FINISHED, TOGGLE_ENABLE, WAYPOINT_FORWARD, addGuidance, addLight, paintWalledArea, px } from './common'

/**
 * A boss arena, built around the engine's lost-boss-bar-on-reload bug (E2):
 *
 * - it is only ever entered through an exit with `ResetLevel` (the floor
 *   above sets it), and `AllowSave f` like the official boss levels;
 * - there is no respawn point inside, so a wipe sends the party to town and
 *   the next attempt is a fresh fight;
 * - the stock boss is spawned by script when the party steps in (E1), so it
 *   never survives a reload.
 *
 * When the boss dies (E3): a victory announcement, the main quest finished,
 * a Run flag, a portal home, and on the final boss the end popup with
 * Continue / Exit game (E4). Pure, no RNG.
 */

export const FROM_ACT_FLOOR = 'from_floor'

export interface BossArenaSpec {
  theme: FloorTheme
  boss: { unit: string; name: string }
  /** quest the kill finishes (it also has a kill mission; this makes sure) */
  quest: string
  victoryFlag: string
  /** where the portal that opens after the fight leads */
  home: ExitTarget
  /** the campaign's last boss: open the end popup */
  final: boolean
  announce: { title: string; text: string }
  fight: { title: string; text: string }
  victory: { title: string; text: string }
  /** testing aid: a statue by the arrival point that kills the boss outright (the E6 probe's DamageUnits) */
  debugKill?: boolean
}

const W = 40
const H = 44
const BOSS_AT = { x: px(W / 2), y: px(13) }
const PORTAL_AT = { x: px(W / 2), y: px(24) }
const ARRIVE_AT = { x: px(W / 2), y: px(H - 5) }
/** the party crosses this line to start the fight */
const FIGHT_LINE_Y = px(H - 14)
const END_POPUP_DELAY_MS = 4000

export function arenaSize(): { width: number; height: number } {
  return { width: W, height: H }
}

export function buildBossArena(spec: BossArenaSpec): Hw2Level {
  const lvl = new Hw2Level('effects/env/boss_challange.env')
  lvl.gameMode = { cls: 'DungeonGameMode', defaultRegion: spec.theme.region, allowSave: false }
  // a clipped-corner hall, so the room reads as an arena rather than a box
  const corner = (x: number, y: number): boolean => Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < 5
  paintWalledArea(lvl, W, H, { floor: spec.theme.arenaTileset, walls: spec.theme.arenaWalls, solid: corner })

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

  // --- victory --------------------------------------------------------------------------
  const dead = lvl.addScript('UnitDestroyedTrigger', BOSS_AT.x + 64, BOSS_AT.y, [P.sources('#Units', [[spawn.id, 'LastSpawned']])], {
    triggerTimes: 1,
    label: 'boss dead'
  })
  const win = lvl.addScript('AnnounceText', BOSS_AT.x + 96, BOSS_AT.y, [P.str('Title', spec.victory.title), P.str('Text', spec.victory.text)])
  const finish = lvl.addScript('SetQuest', BOSS_AT.x + 128, BOSS_AT.y, [P.str('QuestID', spec.quest), P.int('State', QUEST_FINISHED), P.bool('ForceSet', true)])
  const flag = lvl.addScript('SetFlag', BOSS_AT.x + 160, BOSS_AT.y, [P.str('Flag', spec.victoryFlag), P.int('State', FLAG_RUN)], { label: spec.victoryFlag })
  lvl.link(dead, win)
  lvl.link(dead, finish)
  lvl.link(dead, flag)

  // the portal home: spawned and enabled only once the boss is dead
  const portalSensor = lvl.addCircleSensor(PORTAL_AT.x, PORTAL_AT.y, 20)
  const portalExit = lvl.addScript(
    'AllPlayersLevelExit',
    PORTAL_AT.x + 48,
    PORTAL_AT.y + 48,
    [P.ids('Areas', [portalSensor.id]), P.str('Level', spec.home.level), P.str('StartID', spec.home.startId), P.float('TimeTravelHours', 0)],
    { enabled: false, label: 'portal home' }
  )
  const portal = lvl.addScript('SpawnUnit', PORTAL_AT.x, PORTAL_AT.y, [P.str('UnitType', 'doodads/generic/exit_hole.unit'), P.str('SceneName', 'hole_rope')], {
    label: 'portal home'
  })
  const openPortal = lvl.addScript('ToggleScripts', PORTAL_AT.x + 96, PORTAL_AT.y + 48, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [portalExit.id])])
  const portalMark = lvl.addScript('WaypointAdd', PORTAL_AT.x, PORTAL_AT.y, [P.str('Sprite', WAYPOINT_FORWARD), P.bool('ShowDistance', true)], {
    label: 'way home'
  })
  lvl.link(dead, portal, 1500)
  lvl.link(dead, openPortal, 1500)
  lvl.link(dead, portalMark, 1500)
  if (spec.final) {
    const popup = lvl.addScript('OpenPopupWindow', BOSS_AT.x + 192, BOSS_AT.y, [P.str('Filename', 'gui/slideshow/popup_end.gui'), P.str('Class', 'EndPopupWindow')], {
      label: 'end popup'
    })
    lvl.link(dead, popup, END_POPUP_DELAY_MS)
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
