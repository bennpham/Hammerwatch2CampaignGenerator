import { P } from '../hw2/model'
import type { Hw2Level, Hw2Script } from '../hw2/model'
import type { Tier } from '../catalog/themes'
import { FLOAT_HINT, TOGGLE_DISABLE } from './common'
import type { Point } from './common'

/**
 * The total war (option `totalWar`, DESIGN.md): everyone fights everyone.
 *
 * The game already works that way. Every race and boss has a team
 * (`tweak/actor_teams.sval`), an actor looks for targets of every other team
 * (`CompositeActorBehavior.SearchForTarget`), and the `kingdom` race is on the
 * party's. The official levels just keep them apart. So:
 *
 * - a **front** is an enemy pack that a pack of another team drops onto when
 *   the party comes near, late in the campaign with the kingdom's soldiers
 *   between them;
 * - an **arena** holds several bosses, each on its own team, and the kingdom
 *   sends soldiers in waves until the fight is won.
 *
 * Units cost frames, so everything is counted: a front fires once, a level has
 * at most `MAX_FRONTS`, an arena at most the waves of its `ARENA_HELP`.
 */

export interface WarSpec {
  /** a second race of the level's tier, on another team than its own */
  invaders: string
  /** kingdom soldiers per front; may be 0 */
  allies: number
}

export const MAX_FRONTS = 6
/** a floor's rooms are small and full already */
export const MAX_FLOOR_FRONTS = 2
export const REINFORCEMENT_GAP_MS = 20_000

/**
 * The kingdom has soldiers of master tier only (1,300 HP and more, 50 damage a
 * hit and more), and what they kill pays the party nothing. With two of them
 * per front an apprentice act played itself [IN-GAME 2027-01-01, row F20]. So
 * they come in numbers only where the enemies are their match.
 */
export const FRONT_ALLIES: Readonly<Record<Tier, number>> = { apprentice: 0, adept: 0, expert: 1, master: 4 }

export interface ArenaHelp {
  waves: number
  /** soldiers per wave */
  soldiers: number
  /** when the first wave comes */
  after: number
}
export const ARENA_HELP: Readonly<Record<Tier, ArenaHelp>> = {
  apprentice: { waves: 2, soldiers: 1, after: REINFORCEMENT_GAP_MS },
  adept: { waves: 3, soldiers: 1, after: REINFORCEMENT_GAP_MS },
  expert: { waves: 5, soldiers: 2, after: REINFORCEMENT_GAP_MS },
  master: { waves: 6, soldiers: 4, after: 1000 }
}

const SOLDIERS = ['footman', 'defender', 'sentry', 'footman', 'warlock'].map((s) => `actors/humans/kingdom/kingdom_${s}.unit`)

/** how near the party comes before a front fills up: about the edge of the screen */
const FRONT_RADIUS = 260

export function soldier(lvl: Hw2Level, i: number, at: Point, jitter: number, aggro: boolean): Hw2Script {
  // no loot and no XP: a dead ally must not pay
  return lvl.addScript(
    'SpawnUnit',
    at.x,
    at.y,
    [P.str('UnitType', SOLDIERS[i % SOLDIERS.length]), P.float('JitterX', jitter), P.float('JitterY', jitter), P.bool('NoLootEnemy', true), P.bool('NoExperienceEnemy', true), ...(aggro ? [P.bool('AggroEnemy', true)] : [])],
    { label: 'kingdom' }
  )
}

/** `n` of the packs, spread evenly from the first to the last. */
export function spreadFronts<T>(packs: readonly T[], n: number): T[] {
  if (packs.length <= n) return [...packs]
  return Array.from({ length: n }, (_, i) => packs[Math.round((i * (packs.length - 1)) / (n - 1))])
}

/**
 * A front on an `EnemyPlacement` that the level's own `PlaceEnemies` has
 * filled: a second `PlaceEnemies` of the other race, reaching only that one.
 */
export function addFront(lvl: Hw2Level, pack: Point, war: WarSpec): void {
  const near = lvl.addCircleSensor(pack.x, pack.y, FRONT_RADIUS)
  const come = lvl.addScript('AreaTrigger', pack.x + 48, pack.y, [P.int('Event', 1), P.ids('Areas', [near.id])], { triggerTimes: 1, label: 'front' })
  lvl.link(come, lvl.addScript('PlaceEnemies', pack.x, pack.y, [P.int('Radius', 16), P.str('Race', war.invaders)], { label: 'invaders' }))
  lvl.link(come, lvl.addScript('ShowFloatingText', pack.x, pack.y - 24, [P.str('Text', war.allies > 0 ? 'For the kingdom!' : 'They turn on each other!'), P.int('FloatingType', FLOAT_HINT)]))
  for (let i = 0; i < war.allies; i++) lvl.link(come, soldier(lvl, i, pack, 28, false), 100 * (i + 1))
}

/** The kingdom's waves in an arena, from `start` until `won`. */
export function addReinforcements(lvl: Hw2Level, at: Point, help: ArenaHelp, start: Hw2Script, won: Hw2Script): void {
  lvl.link(start, lvl.addScript('ShowFloatingText', at.x, at.y - 24, [P.str('Text', 'The kingdom stands with you!'), P.int('FloatingType', FLOAT_HINT)]), help.after)
  const waves = Array.from({ length: help.waves }, (_, w) => {
    const wave = lvl.addScript('ScriptLink', at.x + 32 * w, at.y + 48, [], { triggerTimes: 1, label: `reinforcements ${w + 1}` })
    for (let i = 0; i < help.soldiers; i++) lvl.link(wave, soldier(lvl, w + i, { x: at.x + 48 * (i % 2 === 0 ? -1 : 1), y: at.y }, 40, true), 100 * i)
    lvl.link(start, wave, help.after + w * REINFORCEMENT_GAP_MS)
    return wave
  })
  // a wave still on its way when the fight is won stays home
  lvl.link(won, lvl.addScript('ToggleScripts', at.x, at.y + 80, [P.int('State', TOGGLE_DISABLE), P.ids('Scripts', waves.map((s) => s.id))], { label: 'war over' }))
}
