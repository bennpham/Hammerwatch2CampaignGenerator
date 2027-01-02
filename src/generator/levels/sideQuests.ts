import { P } from '../hw2/model'
import type { Hw2Level, Hw2Script } from '../hw2/model'
import { CHANGE_SET, COMPARE_EQUAL, EVENT_ACTOR_DESTROYED, FLAG_RUN, ICON_GENERIC, QUEST_ACTIVE, TOGGLE_ENABLE, WAYPOINT_NPC } from './common'
import type { Point } from './common'

/**
 * A side quest's target on a floor, at one of the room's own quest spots
 * (`prefabs/loot/quest.pfb`, where the game puts its quest items).
 *
 * Nothing is there until the quest is active: on entry the target is spawned
 * once, and a waypoint points at it on every entry (waypoints aren't saved).
 * Killing or picking it up sets a Run flag, the quest's only mission, so the
 * quest finishes and pays for the whole party right there.
 */
export interface FloorSideQuest {
  kind: 'hunt' | 'find'
  questId: string
  /** Run flag its mission waits for */
  flag: string
  at: Point
  /** the leader to kill, or the lost thing to pick up */
  unit: string
  /** "the pirate captain", "the lucky helmet" */
  target: string
}

/** after the room's pieces (25 ms on) and its enemies (500 ms) have spawned */
const SPAWN_DELAY = 900
/** after the level's own announcement */
const TELL_DELAY = 5000
/** after the check that asks whether the leader was out before this entry */
const SEEN_DELAY = 500

export function addFloorSideQuest(lvl: Hw2Level, q: FloorSideQuest, entered: Hw2Script): void {
  const { x, y } = q.at
  const go = lvl.addScript('ScriptLink', x + 64, y, [], { label: `${q.kind}: under way` })
  const check = lvl.addScript('CheckQuest', x + 32, y, [P.str('QuestID', q.questId), P.int('State', QUEST_ACTIVE), P.ids('OnTrue', [go.id])], { label: q.questId })
  lvl.link(entered, check, SPAWN_DELAY)

  const spawn = lvl.addScript('SpawnUnit', x, y, [P.str('UnitType', q.unit)], { triggerTimes: 1, label: q.target })
  const mark = lvl.addScript('WaypointAdd', x, y, [P.str('Sprite', WAYPOINT_NPC), P.bool('ShowDistance', true)], { label: q.target })
  const tell = lvl.addScript('AnnounceText', x + 96, y, [P.str('Title', q.kind === 'hunt' ? 'Your quarry is here' : 'Something lies here'), P.str('Text', `Follow the marker to ${q.target}.`)])
  lvl.link(go, spawn)
  lvl.link(go, mark)
  lvl.link(go, tell, TELL_DELAY)

  const done = lvl.addScript('ScriptLink', x + 64, y + 48, [], { triggerTimes: 1, label: `${q.kind}: done` })
  lvl.link(done, lvl.addScript('SetFlag', x + 96, y + 48, [P.str('Flag', q.flag), P.int('State', FLAG_RUN)], { label: q.flag }))
  lvl.link(done, lvl.addScript('WaypointRemove', x + 128, y + 48, [P.ids('AddScripts', [mark.id])]))
  if (q.kind === 'hunt') {
    // guards, quest or no quest: the floor's own PlaceEnemies fills them in
    lvl.addScript('EnemyPlacement', x, y, [P.int('Spread', 24), P.str('Type', 'few')], { label: 'guards' })
    const dead = lvl.addScript('UnitDestroyedTrigger', x + 32, y + 48, [P.sources('#Units', [[spawn.id, 'LastSpawned']])], { triggerTimes: 1, label: `${q.target} dead` })
    lvl.link(dead, done)
    // That trigger hangs on the spawned unit itself. Nothing in the scripts saves the link (SpawnUnit
    // has no Save), so after Continue it may be deaf (Z24). A saved Variable remembers that the leader
    // is already out: entering again then, by Continue or on foot, also listens for ANY death of its
    // kind. Not on the first visit, when a pack of the race could hold another one of them.
    const out = lvl.addScript('Variable', x + 64, y + 80, [P.int('Value', 0)], { label: 'leader is out' })
    const setOut = lvl.addScript('ChangeVariables', x + 96, y + 80, [P.int('Function', CHANGE_SET), P.int('Value', 1), P.ids('Variables', [out.id])])
    lvl.link(spawn, setOut, SEEN_DELAY)
    const anyDeath = lvl.addScript('GameEventTrigger', x + 32, y + 112, [P.int('Event', EVENT_ACTOR_DESTROYED), P.str('ID', q.unit)], { enabled: false, triggerTimes: 1, label: `${q.target} dead, after a load` })
    lvl.link(anyDeath, done)
    const listen = lvl.addScript('ToggleScripts', x + 64, y + 112, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [anyDeath.id])])
    lvl.link(go, lvl.addScript('CheckVariables', x + 96, y + 112, [P.int('Function', COMPARE_EQUAL), P.int('Value', 1), P.ids('Variable', [out.id]), P.ids('OnTrue', [listen.id])], { label: 'entered again?' }))
    return
  }
  const sensor = lvl.addCircleSensor(x, y, 24)
  const use = lvl.addScript('UseTrigger', x + 32, y + 48, [P.ids('Areas', [sensor.id]), P.int('Icon', ICON_GENERIC)], { enabled: false, triggerTimes: 1, label: q.target })
  lvl.link(go, lvl.addScript('ToggleScripts', x + 128, y, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [use.id])]))
  lvl.link(use, done)
  lvl.link(use, lvl.addScript('DestroyUnits', x + 160, y + 48, [P.sources('#Units', [[spawn.id, 'AllSpawned']])]))
}
