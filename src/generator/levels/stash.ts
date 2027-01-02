import { P } from '../hw2/model'
import type { Hw2Level, Hw2Script } from '../hw2/model'
import type { GearCache } from '../exile'
import { EVENT_CREATED_CHARACTER, FLAG_RUN, ICON_GENERIC, QUEST_ACTIVE, QUEST_FINISHED, QUEST_INACTIVE, TOGGLE_ENABLE, WAYPOINT_NPC, addLight, alwaysShown } from './common'
import type { Point } from './common'

export interface StashSpec {
  /** the quest with one mission per cache */
  questId: string
  caches: readonly GearCache[]
  /** Run flag: every cache has been found */
  foundFlag: string
}

const GLOW: [number, number, number, number] = [0.6, 0.55, 0.2, 0]
/** after the level's own announcement */
const TELL_DELAY = 5000

/** Put a cache's quest back to Inactive and force-finish it: whoever has not had its rewards gets them (`addStartKit`). */
function pay(lvl: Hw2Level, c: GearCache, at: Point): Hw2Script {
  const reset = lvl.addScript('SetQuest', at.x, at.y, [P.str('QuestID', c.questId), P.int('State', QUEST_INACTIVE), P.bool('ForceSet', true)], { label: `${c.name}: reset` })
  const finish = lvl.addScript('SetQuest', at.x + 32, at.y, [P.str('QuestID', c.questId), P.int('State', QUEST_FINISHED), P.bool('ForceSet', true)], { label: `${c.name}: finish` })
  lvl.link(reset, finish, 100)
  return reset
}

/**
 * The caches, in town. Each lies there, marked from anywhere, until somebody
 * picks it up; that pays everyone. Returns what runs once, when the last one
 * is found.
 */
export function addStash(lvl: Hw2Level, spec: StashSpec, spots: readonly Point[], entered: Hw2Script): Hw2Script {
  const top = spots[0]
  const start = lvl.addScript('SetQuest', top.x + 64, top.y - 96, [P.str('QuestID', spec.questId), P.int('State', QUEST_ACTIVE), P.bool('ForceSet', true)])
  const ifNew = lvl.addScript('CheckQuest', top.x + 32, top.y - 96, [P.str('QuestID', spec.questId), P.int('State', QUEST_INACTIVE), P.ids('OnTrue', [start.id])], { label: spec.questId })
  lvl.link(entered, ifNew, 250)
  const tell = lvl.addScript('AnnounceText', top.x + 96, top.y - 96, [P.str('Title', 'Your gear is hidden here'), P.str('Text', 'Follow the markers and get it back.')])
  lvl.link(entered, lvl.addScript('CheckFlag', top.x + 64, top.y - 128, [P.str('Flag', spec.foundFlag), P.ids('OnFalse', [tell.id])], { label: 'gear: still hidden?' }), TELL_DELAY)

  const all = lvl.addScript('ScriptLink', top.x + 96, top.y - 160, [], { triggerTimes: 1, label: 'gear: all found' })
  lvl.link(all, lvl.addScript('SetFlag', top.x + 128, top.y - 160, [P.str('Flag', spec.foundFlag), P.int('State', FLAG_RUN)], { label: spec.foundFlag }))
  // one check per cache, each only asked when the one before it is found
  let complete: Hw2Script = all
  for (const [i, c] of [...spec.caches.entries()].reverse()) complete = lvl.addScript('CheckFlag', top.x + 32 * i, top.y - 192, [P.str('Flag', c.foundFlag), P.ids('OnTrue', [complete.id])], { label: 'gear: all found?' })

  spec.caches.forEach((c, i) => {
    const { x, y } = spots[i]
    addLight(lvl, x, y, GLOW, 140)
    const here = lvl.addScript('ScriptLink', x + 64, y, [], { label: `${c.name}: still here` })
    lvl.link(entered, lvl.addScript('CheckFlag', x + 32, y, [P.str('Flag', c.foundFlag), P.ids('OnFalse', [here.id])], { label: c.foundFlag }))
    const spawn = lvl.addScript('SpawnUnit', x, y, [P.str('UnitType', c.unit)], { triggerTimes: 1, label: c.name })
    const mark = lvl.addScript('WaypointAdd', x, y, [P.str('Sprite', WAYPOINT_NPC), ...alwaysShown()], { label: c.name })
    const sensor = lvl.addCircleSensor(x, y, 24)
    const use = lvl.addScript('UseTrigger', x + 32, y + 48, [P.ids('Areas', [sensor.id]), P.int('Icon', ICON_GENERIC)], { enabled: false, triggerTimes: 1, label: c.name })
    lvl.link(here, spawn)
    lvl.link(here, mark)
    lvl.link(here, lvl.addScript('ToggleScripts', x + 96, y, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [use.id])]))

    lvl.link(use, lvl.addScript('SetFlag', x + 64, y + 48, [P.str('Flag', c.foundFlag), P.int('State', FLAG_RUN)], { label: c.foundFlag }))
    lvl.link(use, lvl.addScript('WaypointRemove', x + 96, y + 48, [P.ids('AddScripts', [mark.id])]))
    lvl.link(use, lvl.addScript('DestroyUnits', x + 128, y + 48, [P.sources('#Units', [[spawn.id, 'AllSpawned']])]))
    lvl.link(use, pay(lvl, c, { x: x + 64, y: y + 80 }))
    lvl.link(use, lvl.addScript('AnnounceText', x + 160, y + 48, [P.str('Title', `${c.name}!`), P.str('Text', c.slots.length > 0 ? 'Open your inventory and put them on.' : 'Spend it well.')]))
    lvl.link(use, complete, 200)
  })
  return all
}

/** A character created after a cache was found, in any level, gets what was in it. */
export function addLateGear(lvl: Hw2Level, caches: readonly GearCache[], at: Point): void {
  if (caches.length === 0) return
  const created = lvl.addScript('GameEventTrigger', at.x, at.y, [P.int('Event', EVENT_CREATED_CHARACTER)], { label: 'gear for a late joiner' })
  caches.forEach((c, i) => {
    const y = at.y + 32 * i
    lvl.link(created, lvl.addScript('CheckFlag', at.x + 32, y, [P.str('Flag', c.foundFlag), P.ids('OnTrue', [pay(lvl, c, { x: at.x + 64, y }).id])], { label: c.foundFlag }))
  })
}
