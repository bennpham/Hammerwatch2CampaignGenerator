import { HW2_RANDOM_ROOMS, HW2_ROOM_EXITS, HW2_ROOM_PACKS, HW2_ROOM_QUEST_SPOTS, HW2_SECOND_EXIT_OFFSETS } from './hw2Assets.generated'

/**
 * The game's random-cave system (levels-and-linking.md, "The game's random
 * caves"): room prefabs under `levels/_random/<set>/<size>/`, each with hidden
 * deeper exits (`___randomcave_second_exit_<dir>.pfb`) and the shared exit
 * setup `prefabs/system/randomcave_exit_setup.pfb`.
 */

/** Arrival from above: the LevelStart in `randomcave_exit_setup.pfb`. [VERIFIED] */
export const START_FROM_ABOVE = 'random-instance'
/** Arrival from below: the LevelStart inside a revealed secondary exit. [VERIFIED] */
export const START_FROM_BELOW = 'random_secondary-instance'

export const RANDOM_CAVE_EXIT_SETUP = 'prefabs/system/randomcave_exit_setup.pfb'

/** Starts a stock prefab registers in the level that places it. */
export const PREFAB_STARTS: Readonly<Record<string, readonly string[]>> = {
  [RANDOM_CAVE_EXIT_SETUP]: [START_FROM_ABOVE, START_FROM_BELOW]
}

export type RoomSize = 'small' | 'medium' | 'large'

export interface SecondExit {
  dir: string
  /** origin of the second-exit prefab, room-relative */
  x: number
  y: number
}

/** Rooms of a set and size that have at least one deeper exit, sorted. */
export function roomsWithExits(set: string, size: RoomSize): string[] {
  return (HW2_RANDOM_ROOMS[set]?.[size]?.list ?? []).filter((r) => (HW2_ROOM_EXITS[r]?.length ?? 0) > 0)
}

export function roomExits(room: string): SecondExit[] {
  return HW2_ROOM_EXITS[room] ?? []
}

/** Where the room's packs can stand, and how far round each point. */
export function roomPackSpots(room: string): Array<{ x: number; y: number; reach: number }> {
  return HW2_ROOM_PACKS[room] ?? []
}

/** A quest target this far from the arrival point isn't found by walking in. */
const SPOT_MIN_DISTANCE = 200

/** The room's own quest spots, away from the arrival point where it has any there. */
export function roomQuestSpots(room: string): Array<{ x: number; y: number }> {
  const all = HW2_ROOM_QUEST_SPOTS[room] ?? []
  const away = all.filter((p) => Math.hypot(p.x, p.y) >= SPOT_MIN_DISTANCE)
  return away.length > 0 ? away : all
}

/**
 * Where, relative to the room origin, a second exit's `show_secondary_exit`
 * link sits (what an `ExecuteScriptsRanged` must reach to reveal it) and its
 * door (where the waypoint arrow goes).
 */
export function secondExitSpots(exit: SecondExit): { reveal: [number, number]; door: [number, number] } {
  const o = HW2_SECOND_EXIT_OFFSETS[exit.dir] ?? { reveal: [0, 0], door: [0, 0] }
  return {
    reveal: [exit.x + o.reveal[0], exit.y + o.reveal[1]],
    door: [exit.x + o.door[0], exit.y + o.door[1]]
  }
}
