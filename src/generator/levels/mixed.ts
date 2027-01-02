import { P } from '../hw2/model'
import type { Hw2Level, Hw2Script } from '../hw2/model'
import { Rand } from '../core/rand'
import { TOGGLE_DISABLE, TOGGLE_ENABLE } from './common'
import type { Point } from './common'

/**
 * Mixed enemies (option `mixedEnemies`, DESIGN.md): about a third of an act's
 * packs are of one or two other races of its tier.
 *
 * The official levels mix by area: `hideout.lvl` has a `PlaceEnemies` of
 * beetles here and of pirates there, each with its own radius. The stock cave
 * rooms build themselves at run time, so where exactly their packs stand isn't
 * known; a `PlaceEnemies` for the rest would reach the same spots again. So the
 * areas are filled first and their spots switched off, as `crypt_1.lvl` does
 * with a range query, and then the act's own race fills what is left
 * (`PlaceEnemies.as` skips a spot that can't execute).
 *
 * Races of different teams fight when they meet. Packs are mixed by area, never
 * within a pack, and a hunt's quarry keeps its distance from them.
 */

export interface MixSpec {
  /** the other races of the act, one or two */
  races: readonly string[]
  /** which packs, drawn apart from everything else */
  seed: number
}

/** Where packs stand or may stand, and how far round the point. */
export interface PackSpot extends Point {
  radius: number
}

export interface MixArea extends PackSpot {
  race: string
}

/** one pack in this many is of another race */
export const MIX_SHARE = 3
export const MAX_MIX_AREAS = 6
/** round a pack whose spot is known, so that two in one room are of one race */
export const MIX_RADIUS = 160
/** between an area and a hunt's quarry: strangers would fight it, and finish the job themselves */
export const QUARRY_CLEAR = 200
const AREA_STEP_MS = 60
/** when the act's own race fills the rest: after every area */
export const MAIN_PACKS_MS = (MAX_MIX_AREAS + 1) * AREA_STEP_MS

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The areas of the other races, among `spots`; none where the act's own race would be left with nothing. */
export function mixAreas(mix: MixSpec, spots: readonly PackSpot[], quarries: readonly Point[]): MixArea[] {
  const rand = new Rand(mix.seed)
  const want = Math.max(1, Math.round(spots.length / MIX_SHARE))
  const free = spots.filter((s) => quarries.every((q) => dist(s, q) >= s.radius + QUARRY_CLEAR))
  const covers = (areas: readonly PackSpot[]): number => spots.filter((s) => areas.some((a) => dist(a, s) < a.radius)).length
  const areas: MixArea[] = []
  const first = rand.nextInt(mix.races.length)
  const take = (s: PackSpot): number => areas.push({ x: s.x, y: s.y, radius: s.radius, race: mix.races[(first + areas.length) % mix.races.length] })
  const left = [...free]
  while (left.length > 0 && areas.length < MAX_MIX_AREAS && covers(areas) < want) {
    const [s] = left.splice(rand.nextInt(left.length), 1)
    if (!areas.some((a) => dist(a, s) < a.radius) && covers([...areas, s]) <= want) take(s)
  }
  if (areas.length === 0) {
    // every area reaches more than its share: the one that reaches least will do
    const least = [...free].sort((a, b) => covers([a]) - covers([b]))[0]
    if (least !== undefined && covers([least]) < spots.length) take(least)
  }
  return areas
}

/** Fills the areas from `start` on, before the act's own race comes at `delay + MAIN_PACKS_MS`. `reopen`: spots that are filled again later (war.ts). */
export function addMixAreas(lvl: Hw2Level, start: Hw2Script, delay: number, areas: readonly MixArea[], reopen: readonly Hw2Script[] = []): void {
  if (areas.length === 0) return
  areas.forEach((a, i) => {
    const radius = P.int('Radius', Math.round(a.radius))
    lvl.link(start, lvl.addScript('PlaceEnemies', a.x, a.y, [radius, P.str('Race', a.race)], { label: 'mixed in' }), delay + i * AREA_STEP_MS)
    const filled = lvl.addScript('QueryWorldScriptsRange', a.x, a.y, [radius, P.str('Type', 'EnemyPlacement')], { label: 'filled' })
    lvl.link(start, lvl.addScript('ToggleScripts', a.x + 32, a.y, [P.int('State', TOGGLE_DISABLE), P.target('#Scripts', filled.id, 'Query')], { label: 'filled' }), delay + i * AREA_STEP_MS + AREA_STEP_MS / 2)
  })
  if (reopen.length > 0) {
    lvl.link(start, lvl.addScript('ToggleScripts', reopen[0].x + 64, reopen[0].y, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', reopen.map((s) => s.id))], { label: 'fronts open' }), delay + MAIN_PACKS_MS + AREA_STEP_MS)
  }
}
