import { P, TILE } from '../hw2/model'
import type { Hw2Level, Hw2Script, StateValue } from '../hw2/model'
import type { FireScene } from '../hw2/fireFiles'
import { houseFires } from '../catalog/houseFires'
import type { Tier } from '../catalog/themes'
import { HW2_ENEMY_RACES } from '../catalog/hw2Assets.generated'
import { RACE_INFO } from '../catalog/enemies'
import { FLAG_RUN, FLOAT_HINT, addLight } from './common'
import type { Point } from './common'
import { soldier } from './war'

/**
 * The burning town (option `burningTown`, DESIGN.md): the war has reached the
 * town. Its houses burn under a fixed dusk, and raiders climb out of the hole.
 *
 * - **Fires** burn on the walls of the houses (`catalog/houseFires.ts`), in
 *   the middle of them, and in some trees. The flames are a unit of our own
 *   without collision (`hw2/fireFiles.ts`), so they never narrow a way. A
 *   stock town's houses are only known at install time (`hw2/townImport.ts`
 *   calls `addTownFires`).
 * - **Raids:** one per act, when the party first comes to town with that act
 *   open. A Run flag remembers it, so dying or coming home never repeats one.
 *   The fight is the party's: each wave is bigger, an elite leads the last,
 *   and the kingdom's soldiers come only after that one. They are of master
 *   tier (1,300 HP and more; a green beetle has 20), so earlier they would win
 *   act 1's raid alone [IN-GAME 2026-12-31, row F32].
 *
 * Nothing waits for a raid's end: the hole, the waystone and the stall work
 * all along, and entering act 1 finishes "Find the town" without the giver.
 * So the town can't be lost, whatever happens to its people.
 */

export interface Raid {
  /** the act's enemies */
  race: string
  /** the Run flag that opens the act; null = from the start */
  openFlag: string | null
  /** Run flag: this raid has been */
  doneFlag: string
  /** kingdom soldiers who come after the last wave */
  allies: number
}

/** light of a burning town: dusk, whatever the hour (day-night.md: any env but `outside.env` is fixed) */
export const SIEGE_ENV = 'effects/env/_evening.env'
/** raiders per wave; an elite leads the last */
export const RAID_WAVES = [4, 5, 6] as const
export const RAID_GAP_MS = 8000
/** the soldiers, after the last wave */
export const RAID_HELP_MS = 6000
/** how many of them: they end a raid that goes badly, they don't win it */
export const RAID_ALLIES: Readonly<Record<Tier, number>> = { apprentice: 1, adept: 1, expert: 2, master: 3 }
/** after the arrival, so everyone has loaded and read where they are */
const RAID_DELAY = 4000

/** a stock fire; it lies unlit unless told otherwise, as `prefabs/misc/sild_makeshift.pfb` does [VERIFIED] */
export const TOWN_FIRE = 'doodads/generic/campfire.unit'
export const LIT: Record<string, StateValue> = { start: { kind: 'string', value: 'on' } }
const FIRELIGHT: [number, number, number, number] = [0.95, 0.42, 0.12, 0]
/** fires cost light: at most this many houses burn, nearest to the middle of town first */
export const MAX_BURNING_HOUSES = 14
/** houses and trees together, where there are few houses; and the trees there are at least */
const BURNING_PLACES = 12
const MIN_TREES = 4
/** no fire this near to a service or somebody */
export const FIRE_CLEARANCE = 40
const TREE_GAP = 72

type Placed = { path: string } & Point
const isTree = (path: string): boolean => /^(doodads\/terrain\/tree_(fir|pine|oak)\.unit|prefabs\/misc\/tree_oak_burned\.pfb)$/.test(path)

/** Set the houses and some of the trees of a town on fire. `clear` are the spots that stay free, `fire` is our fire unit. */
export function addTownFires(lvl: Hw2Level, things: readonly Placed[], clear: readonly Point[], middle: Point, fire: string): void {
  const far = (p: Point): number => Math.hypot(p.x - middle.x, p.y - middle.y)
  const nearest = (list: Placed[]): Placed[] => list.sort((a, b) => far(a) - far(b) || a.x - b.x || a.y - b.y)
  const free = (p: Point, room: number): boolean => clear.every((c) => Math.hypot(c.x - p.x, c.y - p.y) >= room)
  const burn = (p: Point, scene: FireScene): unknown => lvl.addUnit(fire, p.x, p.y, { start: { kind: 'string', value: scene } })

  const houses = nearest(things.filter((t) => houseFires(t.path) !== null)).slice(0, MAX_BURNING_HOUSES)
  for (const house of houses) {
    const tiles = houseFires(house.path)!
    // the foot of each wall tile: the flames stand on the wall's top, above it
    const spots = tiles.map(([x, y]) => ({ x: house.x + (x + 0.5) * TILE, y: house.y + (y + 1) * TILE }))
    const mid = { x: (Math.min(...spots.map((s) => s.x)) + Math.max(...spots.map((s) => s.x))) / 2, y: (Math.min(...spots.map((s) => s.y)) + Math.max(...spots.map((s) => s.y))) / 2 - TILE / 2 }
    const ok = spots.filter((s) => free(s, FIRE_CLEARANCE) && free({ x: s.x, y: s.y - 40 }, FIRE_CLEARANCE))
    const front = ok.reduce<Point | null>((a, b) => (a === null || b.y > a.y ? b : a), null)
    for (const s of ok) burn(s, s === front ? 'heart' : 'wall')
    if (free(mid, FIRE_CLEARANCE)) lvl.addUnit(TOWN_FIRE, mid.x, mid.y, LIT)
    // a glow over the whole house, from inside its walls
    addLight(lvl, mid.x, mid.y, FIRELIGHT, 2 * Math.max(...spots.map((s) => Math.max(Math.abs(s.x - mid.x), Math.abs(s.y - mid.y)))) + 160)
  }

  const trees: Point[] = []
  for (const t of nearest(things.filter((p) => isTree(p.path)))) {
    if (trees.length >= Math.max(MIN_TREES, BURNING_PLACES - houses.length)) break
    // the flames climb the tree, over whatever is behind it
    if (![0, -40, -80].every((dy) => free({ x: t.x, y: t.y + dy }, FIRE_CLEARANCE)) || trees.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < TREE_GAP)) continue
    trees.push(t)
    // just in front of the trunk, so it is drawn over the tree
    burn({ x: t.x, y: t.y + 1 }, 'tree')
  }
}

/** Fires in the open, for a town of our own: in the corners of the ground, off every path. */
export function addCornerFires(lvl: Hw2Level, width: number, height: number): void {
  for (const [x, y] of [[4, 4], [width - 4, 4], [4, height - 4], [width - 4, height - 4]]) {
    lvl.addUnit(TOWN_FIRE, x * TILE, y * TILE, LIT)
    addLight(lvl, x * TILE, y * TILE, FIRELIGHT, 260)
  }
}

/** The rank and file of a race: a raid is no place for its leader or its elites. */
export function raiders(race: string): string[] {
  const { units } = HW2_ENEMY_RACES[race]
  const plain = units.filter((u) => !/_(elite|massive|drop_spawn)\.unit$/.test(u) && u !== RACE_INFO[race]?.leader)
  return plain.length > 0 ? plain : [...units]
}

/** Who leads the last wave: an elite or a massive one, where the race has any. */
export function raidLeader(race: string): string {
  const elites = HW2_ENEMY_RACES[race].units.filter((u) => /_(elite|massive)\.unit$/.test(u) && u !== RACE_INFO[race]?.leader)
  return elites[0] ?? raiders(race)[0]
}

/** The raids, acts in order. `hole` is where they climb out, `guard` where the soldiers come in. Returns what starts the first one, unless it has been. */
export function addRaids(lvl: Hw2Level, raids: readonly Raid[], hole: Point, guard: Point, entered: Hw2Script): Hw2Script {
  let next: Hw2Script | null = null
  let first: Hw2Script | null = null
  raids.forEach((raid, i) => {
    const y = hole.y - 160 - 64 * i
    const go = lvl.addScript('ScriptLink', hole.x + 64, y, [], { triggerTimes: 1, label: `raid ${i + 1}` })
    lvl.link(go, lvl.addScript('SetFlag', hole.x + 96, y, [P.str('Flag', raid.doneFlag), P.int('State', FLAG_RUN)], { label: raid.doneFlag }))
    lvl.link(go, lvl.addScript('AnnounceText', hole.x + 128, y, [P.str('Title', 'The town is under attack!'), P.str('Text', 'They climb out of the hole. Hold the town!')]), RAID_DELAY)
    const units = raiders(raid.race)
    RAID_WAVES.forEach((size, w) => {
      const wave = lvl.addScript('ScriptLink', hole.x + 160 + 32 * w, y, [], { triggerTimes: 1, label: `raid ${i + 1}, wave ${w + 1}` })
      lvl.link(go, wave, RAID_DELAY + w * RAID_GAP_MS)
      for (let n = 0; n < size; n++) {
        const unit = n === 0 && w === RAID_WAVES.length - 1 ? raidLeader(raid.race) : units[(w + n) % units.length]
        lvl.link(wave, lvl.addScript('SpawnUnit', hole.x, hole.y, [P.str('UnitType', unit), P.float('JitterX', 16), P.float('JitterY', 16), P.bool('AggroEnemy', true)], { label: 'raider' }), 200 * n)
      }
    })
    const help = lvl.addScript('ScriptLink', hole.x + 160 + 32 * RAID_WAVES.length, y, [], { triggerTimes: 1, label: `raid ${i + 1}, help` })
    lvl.link(go, help, RAID_DELAY + (RAID_WAVES.length - 1) * RAID_GAP_MS + RAID_HELP_MS)
    lvl.link(help, lvl.addScript('ShowFloatingText', guard.x, guard.y - 24, [P.str('Text', 'The kingdom stands with you!'), P.int('FloatingType', FLOAT_HINT)]))
    for (let s = 0; s < raid.allies; s++) lvl.link(help, soldier(lvl, s, guard, 14, true), 100 * (s + 1))
    // only the furthest open act's raid: each check falls back (OnFalse) to the act before it
    const fresh = lvl.addScript('CheckFlag', hole.x + 32, y, [P.str('Flag', raid.doneFlag), P.ids('OnFalse', [go.id])], { label: raid.doneFlag })
    first ??= fresh
    next =
      raid.openFlag === null
        ? fresh
        : lvl.addScript('CheckFlag', hole.x, y, [P.str('Flag', raid.openFlag), P.ids('OnTrue', [fresh.id]), ...(next !== null ? [P.ids('OnFalse', [(next as Hw2Script).id])] : [])], { label: raid.openFlag })
  })
  if (next !== null) lvl.link(entered, next)
  return first!
}
