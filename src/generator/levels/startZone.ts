import { Hw2Level, P } from '../hw2/model'
import type { ExitTarget } from './caveFloor'
import { EVENT_CREATED_CHARACTER, QUEST_ACTIVE, QUEST_INACTIVE, addGuidance, addLight, paintWalledArea, px, rect } from './common'

/**
 * The "town" start (DESIGN.md start zones): a short walled road outside the
 * town. A new game spawns at its south end; a gap in the hedge at the north
 * end leads into town. A few easy enemies stand on the road.
 *
 * It starts the first main quest: on `PlayerCreatedCharacter` (event 10, P1),
 * and on entry as well, because with persistent characters an existing
 * character never fires event 10. Both go through `CheckQuest{Inactive}`, so
 * a quest already under way is never restarted. Pure, no RNG.
 */

export interface StartZoneSpec {
  title: string
  text: string
  /** quest started on a new game */
  firstQuest: string
  exit: ExitTarget
  /** apprentice race for the road's enemies (`actors/enemies.sval` scheme) */
  race: string
}

const W = 32
const H = 56
const GAP = 2 // the hedge gap is 2*GAP+1 tiles wide
const ROAD = 'tilesets/stone_cobble.tileset'
const GROUND = 'tilesets/grass_1_default.tileset'
const WALLS = 'hedge_trimmed'

export function startZoneSize(): { width: number; height: number } {
  return { width: W, height: H }
}

export function buildStartZone(spec: StartZoneSpec): Hw2Level {
  const lvl = new Hw2Level('effects/env/outside.env')
  lvl.gameMode = { cls: 'WorldGameMode', defaultRegion: 'his_region_w' }
  const cx = W / 2
  // the top two rows are hedge except for the gap
  const solid = (x: number, y: number): boolean => y < 2 && Math.abs(x - cx) > GAP
  paintWalledArea(lvl, W, H, { floor: GROUND, walls: WALLS, inner: { tileset: ROAD, tiles: rect(cx - 2, 0, cx + 2, H - 4) }, solid })

  const spawn = { x: px(cx), y: px(H - 6) }
  lvl.addScript('LevelStart', spawn.x, spawn.y, [], { label: 'new game' })

  // --- the way into town -------------------------------------------------------------
  const gate = { x: px(cx) + 8, y: px(1) }
  const gateSensor = lvl.addRectSensor(gate.x, gate.y, px(2 * GAP + 1), px(2))
  lvl.addScript(
    'AllPlayersLevelExit',
    gate.x + 64,
    gate.y + 32,
    [P.ids('Areas', [gateSensor.id]), P.str('Level', spec.exit.level), P.str('StartID', spec.exit.startId), P.float('TimeTravelHours', 0)],
    { label: 'into town' }
  )
  for (const dx of [-GAP - 1, GAP + 2]) addLight(lvl, px(cx + dx), px(3), [0.55, 0.42, 0.25, 0], 180)

  const { entered } = addGuidance(
    lvl,
    { title: spec.title, text: spec.text, reveal: { x: px(cx), y: px(H / 2), radius: 1200 }, forward: { x: gate.x, y: gate.y + 16 } },
    { x: spawn.x - 160, y: spawn.y }
  )

  // --- the first main quest ---------------------------------------------------------------
  const start = lvl.addScript('SetQuest', spawn.x - 96, spawn.y + 64, [P.str('QuestID', spec.firstQuest), P.int('State', QUEST_ACTIVE), P.bool('ForceSet', true)])
  const ifNew = lvl.addScript('CheckQuest', spawn.x - 128, spawn.y + 64, [
    P.str('QuestID', spec.firstQuest),
    P.int('State', QUEST_INACTIVE),
    P.ids('OnTrue', [start.id])
  ])
  const created = lvl.addScript('GameEventTrigger', spawn.x - 160, spawn.y + 64, [P.int('Event', EVENT_CREATED_CHARACTER)], { label: 'created character' })
  lvl.link(created, ifNew)
  lvl.link(entered, ifNew, 250)

  // --- a few easy fights on the road ----------------------------------------------------------
  for (const [tx, ty] of [
    [cx - 5, 34],
    [cx + 5, 22]
  ] as const) {
    lvl.addScript('EnemyPlacement', px(tx), px(ty), [P.int('Spread', 24), P.str('Type', 'few')], { label: 'few' })
  }
  // `_autostart` comes from level_setup.pfb, which this level doesn't place (M2,
  // IN-GAME 2026-11-26: the road stayed empty), so start it the way that prefab does
  const place = lvl.addScript('PlaceEnemies', px(cx), px(28), [P.int('Radius', 9999), P.str('Race', spec.race)])
  const onStart = lvl.addScript('ScriptLink', px(cx) + 32, px(28), [], { executeOnStart: true, triggerTimes: 1, label: 'place enemies' })
  lvl.link(onStart, place, 500)

  for (const ty of [12, 24, 36, 48]) addLight(lvl, px(cx + (ty % 24 === 0 ? 4 : -4)), px(ty), [0.5, 0.45, 0.35, 0], 160)
  return lvl
}
