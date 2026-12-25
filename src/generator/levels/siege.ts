import { P, TILE } from '../hw2/model'
import type { Hw2Level, Hw2Script } from '../hw2/model'
import { HW2_ENEMY_RACES } from '../catalog/hw2Assets.generated'
import { RACE_INFO } from '../catalog/enemies'
import { FLAG_RUN, addLight } from './common'
import type { Point } from './common'
import { soldier } from './war'

/**
 * The burning town (option `burningTown`, DESIGN.md): the war has reached the
 * town. Its houses burn under a fixed dusk, and raiders climb out of the hole.
 *
 * - **Fires** stand on the outer corners of each house's front, half inside
 *   its wall, so they never narrow a way through. A stock town's houses are
 *   only known at install time (`hw2/townImport.ts` calls `addHouseFires`).
 * - **Raids:** one per act, when the party first comes to town with that act
 *   open. A Run flag remembers it, so dying or coming home never repeats one.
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
  /** kingdom soldiers who hold the hole */
  allies: number
}

/** light of a burning town: dusk, whatever the hour (day-night.md: any env but `outside.env` is fixed) */
export const SIEGE_ENV = 'effects/env/_evening.env'
export const RAID_WAVES = 3
export const RAID_WAVE_SIZE = 4
export const RAID_GAP_MS = 8000
/** after the arrival, so everyone has loaded and read where they are */
const RAID_DELAY = 4000

export const TOWN_FIRE = 'doodads/generic/campfire.unit'
const FIRELIGHT: [number, number, number, number] = [0.95, 0.42, 0.12, 0]
/** fires cost light: at most this many houses burn, nearest to the middle of town first */
export const MAX_BURNING_HOUSES = 14
/** no fire this near to a service or somebody */
export const FIRE_CLEARANCE = 40

/** `house_stone_1_128x96_s.pfb`: its footprint in px, round its origin; null for prefabs that don't say (the taverns) */
export function houseSize(path: string): { w: number; h: number } | null {
  const m = /\/house_[a-z0-9_]*?_(\d+)x(\d+)/.exec(path)
  return m === null ? null : { w: Number(m[1]), h: Number(m[2]) }
}

/** Set the town's houses on fire. `clear` are the spots that stay free. */
export function addHouseFires(lvl: Hw2Level, houses: ReadonlyArray<{ path: string } & Point>, clear: readonly Point[], middle: Point): void {
  const far = (p: Point): number => Math.hypot(p.x - middle.x, p.y - middle.y)
  const burning = houses.filter((h) => houseSize(h.path) !== null).sort((a, b) => far(a) - far(b) || a.x - b.x || a.y - b.y)
  for (const house of burning.slice(0, MAX_BURNING_HOUSES)) {
    const { w, h } = houseSize(house.path)!
    // a glow over the whole house, from inside its walls
    addLight(lvl, house.x, house.y, FIRELIGHT, Math.max(w, h) * 2)
    for (const side of [-1, 1]) {
      const at = { x: house.x + side * (w / 2 - 8), y: house.y + h / 2 }
      if (clear.some((c) => Math.hypot(c.x - at.x, c.y - at.y) < FIRE_CLEARANCE)) continue
      lvl.addUnit(TOWN_FIRE, at.x, at.y)
    }
  }
}

/** Fires in the open, for a town of our own: in the corners of the ground, off every path. */
export function addCornerFires(lvl: Hw2Level, width: number, height: number): void {
  for (const [x, y] of [[4, 4], [width - 4, 4], [4, height - 4], [width - 4, height - 4]]) {
    lvl.addUnit(TOWN_FIRE, x * TILE, y * TILE)
    addLight(lvl, x * TILE, y * TILE, FIRELIGHT, 260)
  }
}

/** The rank and file of a race: a raid is no place for its leader or its elites. */
export function raiders(race: string): string[] {
  const { units } = HW2_ENEMY_RACES[race]
  const plain = units.filter((u) => !/_(elite|massive|drop_spawn)\.unit$/.test(u) && u !== RACE_INFO[race]?.leader)
  return plain.length > 0 ? plain : [...units]
}

/** The raids, acts in order. `hole` is where they climb out, `guard` where the soldiers stand. */
export function addRaids(lvl: Hw2Level, raids: readonly Raid[], hole: Point, guard: Point, entered: Hw2Script): void {
  let next: Hw2Script | null = null
  raids.forEach((raid, i) => {
    const y = hole.y - 160 - 64 * i
    const go = lvl.addScript('ScriptLink', hole.x + 64, y, [], { triggerTimes: 1, label: `raid ${i + 1}` })
    lvl.link(go, lvl.addScript('SetFlag', hole.x + 96, y, [P.str('Flag', raid.doneFlag), P.int('State', FLAG_RUN)], { label: raid.doneFlag }))
    lvl.link(go, lvl.addScript('AnnounceText', hole.x + 128, y, [P.str('Title', 'The town is under attack!'), P.str('Text', 'They climb out of the hole. Hold the town!')]), RAID_DELAY)
    for (let s = 0; s < raid.allies; s++) lvl.link(go, soldier(lvl, s, guard, 14, true), 100 * (s + 1))
    const units = raiders(raid.race)
    for (let w = 0; w < RAID_WAVES; w++) {
      const wave = lvl.addScript('ScriptLink', hole.x + 160 + 32 * w, y, [], { triggerTimes: 1, label: `raid ${i + 1}, wave ${w + 1}` })
      lvl.link(go, wave, RAID_DELAY + w * RAID_GAP_MS)
      for (let n = 0; n < RAID_WAVE_SIZE; n++) {
        const unit = units[(w + n) % units.length]
        lvl.link(wave, lvl.addScript('SpawnUnit', hole.x, hole.y, [P.str('UnitType', unit), P.float('JitterX', 16), P.float('JitterY', 16), P.bool('AggroEnemy', true)], { label: 'raider' }), 200 * n)
      }
    }
    // only the furthest open act's raid: each check falls back (OnFalse) to the act before it
    const fresh = lvl.addScript('CheckFlag', hole.x + 32, y, [P.str('Flag', raid.doneFlag), P.ids('OnFalse', [go.id])], { label: raid.doneFlag })
    next =
      raid.openFlag === null
        ? fresh
        : lvl.addScript('CheckFlag', hole.x, y, [P.str('Flag', raid.openFlag), P.ids('OnTrue', [fresh.id]), ...(next !== null ? [P.ids('OnFalse', [(next as Hw2Script).id])] : [])], { label: raid.openFlag })
  })
  if (next !== null) lvl.link(entered, next)
}
