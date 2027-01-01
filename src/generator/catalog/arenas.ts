import type { Rand } from '../core/rand'

/**
 * How each boss's arena looks: one look per boss, built from the pieces its
 * official arena uses (tilesets, wall set, props), in a layout of our own.
 * The room's size and every spot the fight needs stay the same for all of
 * them (`levels/bossArena.ts`); a look only fills what `clearOfFight` leaves.
 *
 * Coordinates are 16-px tiles of the 40 x 44 arena; props may sit between them.
 * Props are plain scenery: no actors, no pickups, no scripts. A solid one
 * (it has a collision) goes only where `clearOfFight` allows, a test checks it
 * against the game's own collision shapes.
 */

export const ARENA_W = 40
export const ARENA_H = 44

/** A smooth random field, 0 to 1, for ragged cave walls and patches of ground. */
export type Noise = (x: number, y: number) => number

/** `scene`: the unit's start scene */
export interface ArenaProp {
  unit: string
  x: number
  y: number
  scene?: string
  /** hangs on the wall above: `y` counts from the foot of the first wall over the hall at `x` */
  hang?: boolean
}

export interface ArenaScatter {
  units: readonly string[]
  count: number
  /** `edge`: against the walls, clear of the fight (may be solid). `floor`: anywhere (walk-through only) */
  where: 'edge' | 'floor'
  scene?: string
}

export interface ArenaLook {
  /** what it is, for the docs and the test names */
  label: string
  floor: string
  walls: string
  /** colour of the light grid */
  light: [number, number, number]
  /** wall cells inside the rectangle; cells the fight needs are never walled, whatever this says */
  solid: (x: number, y: number, n: Noise) => boolean
  /**
   * ground over the floor, lowest first. `under`: its layer is below the
   * floor's, so the floor is left out there (cobbles in a lawn).
   */
  ground: ReadonlyArray<{ tileset: string; under?: boolean; at: (x: number, y: number, n: Noise) => boolean }>
  props: readonly ArenaProp[]
  scatter: readonly ArenaScatter[]
}

/** A collision in pixels from the unit's position: a box `[x0, y0, x1, y1]`, or a circle `[x, y, r]`. */
export type SolidShape = readonly [number, number, number, number] | readonly [number, number, number]

/**
 * What the solid props block, copied from their unit files (a test compares
 * them), by `folder/unit` or `folder/unit#scene`. A prop that is not here can
 * be walked through. The builder needs them to leave no closed pocket.
 */
export const SOLIDS: Readonly<Record<string, readonly SolidShape[]>> = {
  'superbia/throne_room/throne': [[-8, -5, 8, 5]],
  'superbia/throne_room/throne_platform': [[25, 17, 9], [135, 17, 9], [0, 0, 16, 16], [144, 0, 160, 16], [16, 0, 144, 8]],
  'superbia/throne_room/entrance_pillars': [[16, 8, 8], [88, 8, 8], [200, 8, 8], [272, 8, 8]],
  'lamps/brazier': [[0, 0, 9]],
  'lamps/brazier_big': [[0, 0, 18]],
  'lamps/candleabra': [[0, 0, 6]],
  'lamps/pedestal': [[-7, -8, 7, 6]],
  'lamps/snake_pedestal_purple': [[-1, -1, 6]],
  'generic/boat_small#s': [[-16, -26, 18, 43]],
  'generic/boat_small_wreck#bow': [[-7, -9, 26, 19], [-10, -19, 14, -4], [-25, 10, -4, 19]],
  'generic/boat_small_wreck#stern': [[5, -15, 24, 15], [-25, -4, 6, 15], [-23, -16, -6, -3]],
  'generic/crypt_altar': [[-20, -9, 20, 7]],
  'generic/fence_palisade_large_single': [[0, 0, 8]],
  'generic/gravestone': [[-7, -3, 8, 4]],
  'generic/gravestone#medium': [[-11, -2, 11, 3]],
  'generic/gravestone#large': [[-8, -2, 7, 3]],
  'generic/obelisk': [[-18, -18, 18, 18]],
  'generic/statue_angel': [[0, 0, 18]],
  'generic/statue_armor#s': [[-8, 0, 7, 8]],
  'generic/statue_armor#e': [[0, -7, 10, 8]],
  'generic/statue_armor#w': [[-10, -7, 0, 8]],
  'generic/weapon_rack#rack_e': [[-16, -11, -1, 16]],
  'generic/weapon_rack#rack_w': [[-16, -11, -1, 16]],
  'generic/containers/barrel_wood': [[0, 0, 7]],
  'generic/containers/box_wood_stack': [[-11, -4, 11, 8]],
  'generic/containers/crate_wood_16x16': [[-8, -8, 8, 8]],
  'generic/containers/sack_big': [[0, 0, 7]],
  'generic/containers/urn_big': [[0, 0, 4]],
  'generic/containers/vase_big_gold': [[0, 0, 4]],
  'furniture/chair_common#s': [[-5, -4, 5, 4]],
  'furniture/couch_rich#e': [[-7, -18, 6, 24]],
  'furniture/couch_rich#w': [[-7, -18, 6, 24]],
  'furniture/shelf_1_h': [[-16, -4, 16, 4]],
  'furniture/table_wood_common_h': [[-23, -13, 23, 10]],
  'terrain/mining_gold_cave_dark': [[0, 0, 13]],
  'terrain/obsidian_debris_pile_small': [[0, 0, 12]],
  'terrain/rock_cave': [[0, -2, 17]],
  'terrain/rock_cave_small': [[0, 0, 13]],
  'terrain/rock_cave_dark': [[0, -2, 17]],
  'terrain/rock_cave_dark_small': [[0, 0, 13]],
  'terrain/spider_egg_open#open': [[0, -1, 7]],
  'terrain/stalagmite_big': [[0, 0, 8]],
  'terrain/stalagmite_small': [[0, 0, 4]],
  'terrain/stalagmite_cave_dark_big': [[0, 0, 8]],
  'terrain/stump': [[0, 0, 8]],
  'terrain/tree_ash_red': [[0, 0, 6]],
  'terrain/tree_oak_stump': [[0, 0, 14]],
  // the props of the built floors (floorLooks.ts)
  'crypt/coffin_stone_h': [[-28, -16, 28, 10]],
  'crypt/coffin_stone_v': [[-12, -32, 12, 26]],
  'furniture/bed_common_v': [[-10, -20, 10, 18]],
  'furniture/bed_poor_h': [[-19, -8, 19, 12]],
  'furniture/bed_poor_v': [[-10, -20, 10, 20]],
  'furniture/bed_rich_v': [[-10, -20, 10, 18]],
  'furniture/chair_common#e': [[-5, -1, 4, 7]],
  'furniture/chair_common#w': [[-4, -1, 5, 7]],
  'furniture/chair_poor#e': [[-5, -1, 4, 7]],
  'furniture/chair_poor#w': [[-4, -1, 5, 7]],
  'furniture/chair_poor#s': [[-5, -4, 5, 4]],
  'furniture/chair_rich#s': [[-5, -4, 5, 4]],
  'furniture/chair_rich#e': [[-4, -1, 5, 7]],
  'furniture/chair_rich#w': [[-5, -1, 4, 7]],
  'furniture/chair_rich#n': [[-5, -5, 5, 3]],
  'furniture/stool_common': [[0, 0, 4]],
  'furniture/stool_poor': [[0, 0, 4]],
  'furniture/stove': [[-16, -7, 16, 8]],
  'furniture/table_stone_common_h': [[-23, -13, 23, 10]],
  'furniture/table_wood_common_round': [[0, -2, 12]],
  'furniture/table_wood_poor_h': [[-23, -13, 23, 10]],
  'furniture/table_wood_rich_h': [[-23, -13, 23, 10]],
  'furniture/table_wood_rich_round': [[0, -2, 12]],
  'furniture/table_wood_rich_square': [[-12, -11, 12, 12]],
  'furniture/troll_rock_table': [[1, 5, 37], [20, 27, 13], [-23, -3, 19], [-22, 24, 13], [15, -21, 11]],
  'furniture/wardrobe': [[-16, -4, 16, 4]],
  'generic/boat_small#e': [[-30, -21, 41, 18]],
  'generic/campfire': [[-1, -1, 11]],
  'generic/containers/barrel_wood_poor': [[0, 0, 7]],
  'generic/containers/crate_wood_12x12': [[-6, -6, 6, 6]],
  'generic/containers/crate_wood_12x12_poor': [[-6, -6, 6, 6]],
  'generic/containers/crate_wood_16x16_poor': [[-8, -8, 8, 8]],
  'generic/containers/vase_big': [[0, 0, 4]],
  'generic/containers/vase_flowers': [[0, 0, 5]],
  'generic/containers/vase_small': [[0, 0, 4]],
  'generic/fire_wood': [[-7, -5, 7, 5]],
  'generic/library_book_pile': [[0, 0, 4], [0, -2, 4]],
  'generic/smith_anvil': [[-6, -6, 6, 6]],
  'generic/smith_grindstone': [[-9, -4, 9, 4]],
  'generic/troll_bonfire': [[4, 3, 26], [-5, 0, 27]],
  'generic/troll_kettle': [[0, 3, 18]],
  'lamps/lantern': [[0, 0, 4]],
  'pirate_hideout/cannon': [[-10, -7, 11, 7], [11, -3, 21, 3]],
  'pirate_hideout/cannonball_stack': [[0, 0, 10]],
  'pirate_hideout/hammock': [[-21, -3, 21, 3], [21, 0, 3], [-21, 0, 3]],
  'pirate_hideout/steeringwheel': [[0, -6, 8]],
  'terrain/castle_debris_pile_rock': [[0, 0, 18]],
  'terrain/stalagmite_cave_dark_small': [[0, 0, 4]],
  'terrain/troll_cave_boulder': [[0, -2, 12]],
  'troll/troll_drum': [[0, -1, 11]],
  'troll/troll_throne': [[-33, -14, 31, 42]]
}

export function solidShapes(unit: string, scene?: string): readonly SolidShape[] {
  const key = unit.slice('doodads/'.length, -'.unit'.length)
  return SOLIDS[`${key}#${scene ?? ''}`] ?? SOLIDS[key] ?? []
}

/**
 * Tiles where nothing solid may stand: the middle of the hall (every boss,
 * companion, patrol node, soldier and hole), Doombringer's perch by the west
 * wall, and the way in with its waves of reinforcements.
 */
export function clearOfFight(x: number, y: number, margin = 0): boolean {
  const inside = (x0: number, y0: number, x1: number, y1: number): boolean => x > x0 - margin && x < x1 + margin && y > y0 - margin && y < y1 + margin
  return !(inside(6, 8, 34, 29) || inside(2, 13, 7, 23) || inside(11, 28, 29, 42) || inside(15, 6, 25, 9))
}

const MID = ARENA_W / 2
const ts = (name: string): string => `tilesets/${name}.tileset`
const from = (x: number, y: number): number => Math.hypot(x + 0.5 - MID, y + 0.5 - 17.5)
/** distance from the middle column, in whole tiles: 0 for the two middle ones */
const off = (x: number): number => (x < MID ? MID - 1 - x : x - MID)

const prop = (unit: string, x: number, y: number, scene?: string): ArenaProp => ({ unit: `doodads/${unit}.unit`, x, y, ...(scene === undefined ? {} : { scene }) })
/** the same prop on both sides of the middle, at each height; side pieces face the middle */
const pair = (unit: string, x: number, ys: readonly number[], scenes?: readonly [west: string, east: string]): ArenaProp[] =>
  ys.flatMap((y) => [prop(unit, x, y, scenes?.[0]), prop(unit, ARENA_W - x, y, scenes?.[1])])
const hang = (props: ArenaProp[]): ArenaProp[] => props.map((p) => ({ ...p, hang: true }))
const units = (dir: string, ...names: string[]): string[] => names.map((n) => `doodads/${dir}/${n}.unit`)

/** a clipped-corner hall */
const cut = (x: number, y: number, size: number): boolean => Math.min(x, ARENA_W - 1 - x) + Math.min(y, ARENA_H - 1 - y) < size
/** built halls: a narrower head behind the boss and a narrower way in, `foot` tiles off each side */
const hall = (x: number, y: number, head: number, foot: number): boolean => {
  const side = Math.min(x, ARENA_W - 1 - x)
  return (y < 5 && side < head) || (y >= 32 && side < foot)
}
/** 2 x 2 wall pillars at both sides of the way in and of the head */
const pillars = (x: number, y: number, at: ReadonlyArray<[number, number]>): boolean => {
  const side = Math.min(x, ARENA_W - 1 - x)
  return at.some(([px, py]) => (side === px || side === px + 1) && (y === py || y === py + 1))
}
/** a cave: an uneven oval, its walls in and out by a few tiles */
const cave = (x: number, y: number, n: Noise, ragged: number): boolean => {
  const u = Math.abs(x + 0.5 - MID) / (MID + 1)
  const v = Math.abs(y + 0.5 - ARENA_H / 2) / (ARENA_H / 2 + 1)
  return u ** 3.2 + v ** 3.2 > 1.02 - ragged * n(x / 4, y / 4)
}

/** A carpet of `_carpet_parts_*`: a filled rectangle with its border. Sizes in tiles. */
function carpet(kind: string, x0: number, y0: number, w: number, h: number): ArenaProp[] {
  const unit = `carpeting/_carpet_parts_${kind}`
  const out: ArenaProp[] = []
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) out.push(prop(unit, x0 + i, y0 + j, '16'))
    out.push(prop(unit, x0 - 0.5, y0 + j, 'w_16'), prop(unit, x0 + w, y0 + j, 'e_16'))
  }
  for (let i = 0; i < w; i++) out.push(prop(unit, x0 + i, y0 - 0.5, 'n_16'), prop(unit, x0 + i, y0 + h, 's_16'))
  out.push(prop(unit, x0 - 0.5, y0 - 0.5, 'nw'), prop(unit, x0 + w, y0 - 0.5, 'ne'), prop(unit, x0 - 0.5, y0 + h, 'sw'), prop(unit, x0 + w, y0 + h, 'se'))
  return out
}

export const ARENA_LOOKS: Record<string, ArenaLook> = {
  sinkage: {
    label: "a pirates' cove",
    floor: ts('cave_light'),
    walls: 'cave_light',
    light: [0.72, 0.56, 0.42],
    solid: (x, y, n) => cave(x, y, n, 0.55),
    ground: [
      { tileset: ts('mud_5'), at: (x, y, n) => n(x / 5 + 40, y / 5) > 0.56 },
      { tileset: ts('wood_8_16'), at: (x, y) => off(x) < 2 && y >= 31 },
      { tileset: ts('stones_cave_light'), at: (x, y, n) => n(x / 4, y / 4 + 40) > 0.7 && !(off(x) < 4 && y >= 29) }
    ],
    props: [
      prop('generic/boat_small', 35.5, 10, 's'),
      prop('generic/boat_small_wreck', 8, 5, 'bow'),
      prop('generic/boat_small_wreck', 32.5, 33, 'stern'),
      ...pair('generic/fence_palisade_large_single', 10, [30.5, 33, 35.5, 38]),
      ...pair('lamps/pedestal', 14, [5]),
      prop('generic/ballista', 8, 31),
      prop('generic/containers/crate_wood_16x16', 27, 4),
      prop('generic/containers/crate_wood_16x16', 28.2, 4.4),
      prop('generic/containers/barrel_wood', 29.5, 5),
      prop('generic/containers/vase_big_gold', 26, 4.6),
      prop('generic/containers/vase_big_gold', 25.4, 3.6)
    ],
    scatter: [
      { units: units('generic/containers', 'barrel_wood', 'barrel_wood', 'crate_wood_16x16', 'box_wood_stack', 'sack_big'), count: 16, where: 'edge' },
      { units: units('terrain', 'rock_cave', 'rock_cave_small', 'stalagmite_big', 'stalagmite_small'), count: 14, where: 'edge' },
      { units: units('terrain', 'beach_shells', 'stone_cave_small'), count: 40, where: 'floor' },
      { units: units('terrain', 'grass_1_thin'), count: 24, where: 'floor' }
    ]
  },
  barrington: {
    label: "a thieves' hall",
    floor: ts('stone_1_default'),
    walls: 'stone_6',
    light: [0.76, 0.56, 0.36],
    solid: (x, y) => cut(x, y, 3) || hall(x, y, 8, 5) || pillars(x, y, [[8, 30], [8, 36]]),
    ground: [
      { tileset: ts('stone_1_woodframe_16'), at: (x, y) => off(x) === 13 || (off(x) < 13 && (y === 8 || y === 28)) },
      { tileset: ts('wood_10_16'), at: (x, y) => off(x) < 13 && y > 8 && y < 28 }
    ],
    props: [
      ...carpet('wool_4', 13, 11, 14, 13),
      ...carpet('wool_4', 18, 31, 4, 11),
      ...pair('lamps/torch_default', 10, [0.4], ['n', 'n']),
      ...pair('lamps/torch_default', 17, [0.4], ['n', 'n']),
      ...pair('generic/flag_wall', 13.5, [0], ['herian', 'herian']),
      prop('furniture/shelf_1_h', 15.5, 0.8, 'books_full'),
      prop('furniture/shelf_1_h', 24.5, 0.8, 'books_partial'),
      prop('furniture/table_wood_common_h', 20, 3.6, 'food'),
      prop('furniture/chair_common', 18.7, 2.4, 's'),
      prop('furniture/chair_common', 21.3, 2.4, 's'),
      ...pair('furniture/table_wood_common_h', 3, [10, 26], ['food', 'food_less']),
      ...pair('furniture/chair_common', 3.6, [8.7, 24.7], ['s', 's']),
      ...pair('generic/weapon_rack', 1.4, [28], ['rack_e', 'rack_w']),
      ...pair('lamps/candleabra', 11.5, [4]),
      ...pair('lamps/brazier', 7, [40])
    ],
    scatter: [
      { units: units('generic/containers', 'barrel_wood', 'barrel_wood', 'crate_wood_16x16', 'box_wood_stack', 'sack_big', 'vase_big_gold'), count: 24, where: 'edge' },
      { units: units('generic/containers', 'bottle_small'), count: 10, where: 'edge' },
      { units: units('generic', 'library_paper'), count: 12, where: 'floor' }
    ]
  },
  shock_widow: {
    label: "a spiders' nest",
    floor: ts('cave_light'),
    walls: 'cave_light',
    light: [0.55, 0.52, 0.6],
    solid: (x, y, n) => cave(x, y, n, 0.6),
    ground: [
      { tileset: ts('mud_5'), at: (x, y, n) => n(x / 5, y / 5 + 20) > 0.5 },
      // webs creep in from the walls and leave the middle bare
      { tileset: ts('web_32'), at: (x, y, n) => from(x, y) > 9 + 9 * n(x / 4 + 60, y / 4) }
    ],
    props: [
      ...pair('terrain/spider_egg_open', 15, [3, 5], ['open', 'cracked']),
      prop('terrain/spider_egg_open', 18.5, 2.5, 'open'),
      prop('terrain/spider_egg_open', 21.5, 3, 'open'),
      ...pair('terrain/spider_egg_open', 4, [9, 26], ['open', 'open']),
      ...pair('generic/skeleton', 9, [11, 24], ['ribcage', 'bones']),
      ...hang(pair('lamps/troll_torch', 13, [0.4], ['s', 's']))
    ],
    scatter: [
      { units: units('terrain', 'spider_egg_open'), count: 18, where: 'edge', scene: 'open' },
      { units: units('terrain', 'stalagmite_big', 'stalagmite_small', 'rock_cave_small', 'rock_cave'), count: 22, where: 'edge' },
      { units: units('generic', 'skeleton'), count: 9, where: 'floor', scene: 'bones' },
      { units: units('generic', 'wool_loose_bloody'), count: 14, where: 'floor' },
      { units: units('terrain', 'skulls', 'stone_cave_small'), count: 24, where: 'floor' }
    ]
  },
  dace: {
    label: 'a crypt',
    floor: ts('crypt_default'),
    walls: 'crypt',
    light: [0.6, 0.44, 0.62],
    solid: (x, y) => cut(x, y, 4) || hall(x, y, 9, 6) || pillars(x, y, [[8, 30], [8, 36]]),
    ground: [
      { tileset: ts('crypt_tile_white_16'), at: (x, y) => (off(x) < 3 && y >= 30 && (x + y) % 2 === 0) || (from(x, y) < 6 && (x + y) % 2 === 0) },
      { tileset: ts('crypt_tile_black_16'), at: (x, y) => (off(x) < 3 && y >= 30 && (x + y) % 2 !== 0) || (from(x, y) < 6 && (x + y) % 2 !== 0) },
      { tileset: ts('crypt_mosaik_black_8'), at: (x, y) => (from(x, y) >= 6 && from(x, y) < 7.2) || (from(x, y) >= 10.6 && from(x, y) < 11.6) || (off(x) === 3 && y >= 30) },
      { tileset: ts('crypt_mosaik_white_8'), at: (x, y) => from(x, y) >= 7.2 && from(x, y) < 8.2 },
      { tileset: ts('crypt_skulls_16'), at: (x, y, n) => clearOfFight(x, y) && n(x / 3, y / 3) > 0.42 }
    ],
    props: [
      ...pair('lamps/torch_purple', 11, [0.4], ['n', 'n']),
      ...pair('lamps/torch_purple', 16, [0.4], ['n', 'n']),
      ...pair('lamps/snake_pedestal_purple', 14.5, [5], ['candle_on', 'candle_on']),
      ...pair('lamps/snake_pedestal_purple', 5, [10.5, 25.5], ['candle_on', 'candle_on']),
      ...pair('lamps/snake_pedestal_purple', 10, [34], ['candle_on', 'candle_on']),
      prop('generic/crypt_altar', 20, 3, 'lannern'),
      ...pair('generic/gravestone', 3, [24.5, 27], ['large', 'large']),
      ...pair('generic/gravestone', 3, [9, 12], ['medium', 'medium']),
      ...pair('generic/gravestone', 12.5, [2.5], ['large', 'large'])
    ],
    scatter: [
      { units: units('generic', 'gravestone'), count: 10, where: 'edge' },
      { units: units('generic/containers', 'urn_big'), count: 12, where: 'edge' },
      { units: units('generic', 'skeleton'), count: 7, where: 'floor', scene: 'bones' },
      { units: units('terrain', 'skulls'), count: 14, where: 'floor' },
      { units: units('terrain', 'tiles_crypt'), count: 34, where: 'floor' }
    ]
  },
  malgar: {
    label: 'a corrupted garden',
    floor: ts('grass_1_default'),
    walls: 'hedge_corrupt',
    light: [0.56, 0.6, 0.5],
    solid: (x, y) => cut(x, y, 7) || pillars(x, y, [[8, 32], [8, 38]]),
    ground: [
      // an old round walk and the path in, showing through the lawn
      { tileset: ts('stone_cobble'), under: true, at: (x, y) => (off(x) < 2 && y >= 26) || (off(x) < 2 && y < 9) || (from(x, y) >= 8 && from(x, y) < 11) },
      { tileset: ts('corrupted'), at: (x, y, n) => from(x, y) < 5 + 3 * n(x / 3, y / 3) },
      { tileset: ts('corrupted_16'), at: (x, y, n) => from(x, y) > 12 && n(x / 4 + 30, y / 4) > 0.62 },
      { tileset: ts('moss'), at: (x, y, n) => n(x / 4, y / 4 + 60) > 0.66 && from(x, y) > 9 }
    ],
    props: [
      ...pair('terrain/tree_ash_red', 5, [6.5], ['dead', 'dead']),
      ...pair('terrain/tree_ash_red', 3, [25.5], ['dead', 'dead']),
      ...pair('terrain/tree_ash_red', 6, [35], ['dead', 'dead']),
      ...pair('generic/statue_angel', 13, [4]),
      prop('terrain/corrupted_patch', 20, 17),
      prop('terrain/corrupted_patch', 9, 23),
      prop('terrain/corrupted_patch', 31, 11),
      ...pair('lamps/pedestal', 16.5, [4]),
      ...pair('lamps/pedestal', 10.4, [31])
    ],
    scatter: [
      { units: units('terrain', 'tree_oak_stump'), count: 6, where: 'edge', scene: 'dead' },
      { units: units('terrain', 'stump'), count: 6, where: 'edge' },
      { units: units('generic', 'gravestone'), count: 8, where: 'edge' },
      { units: units('terrain', 'grass_1_thin', 'grass_1_medium', 'fern'), count: 70, where: 'floor' },
      { units: units('generic', 'library_paper'), count: 22, where: 'floor' },
      { units: units('terrain', 'stone_stone_6', 'skulls'), count: 18, where: 'floor' }
    ]
  },
  judge: {
    label: 'an obsidian court',
    floor: ts('obsidian_32'),
    walls: 'obsidian',
    light: [0.54, 0.54, 0.74],
    solid: (x, y) => cut(x, y, 6) || hall(x, y, 9, 6) || pillars(x, y, [[8, 31], [8, 37]]),
    ground: [
      // a gold square with its diamond inside, and a gold-edged aisle leading to it
      { tileset: ts('obsidian_16'), at: (x, y) => Math.abs(x + 0.5 - MID) + Math.abs(y + 0.5 - 17.5) < 9 || (off(x) < 3 && y > 28) },
      {
        tileset: ts('obsidian_gold_16'),
        at: (x, y) => {
          const dy = y < 18 ? 17 - y : y - 18
          const box = Math.max(off(x), dy)
          const diamond = off(x) + dy
          return box === 11 || diamond === 9 || diamond === 3 || (off(x) === 3 && y > 28) || (off(x) === 3 && y < 7)
        }
      }
    ],
    props: [
      ...pair('lamps/brazier_big', 12, [4], ['on', 'on']),
      ...pair('lamps/brazier_big', 3.5, [11, 25.5], ['on', 'on']),
      ...pair('generic/obelisk', 16, [2.2], ['on', 'on']),
      ...pair('lamps/pedestal', 7.5, [34.5, 40.5]),
      ...pair('generic/statue_armor', 10.4, [35], ['e', 'w'])
    ],
    scatter: [
      { units: units('terrain', 'obsidian_debris_pile_small'), count: 12, where: 'edge' },
      { units: units('terrain', 'obsidian_debris'), count: 40, where: 'floor' }
    ]
  },
  blight: {
    label: 'a rotten tower hall',
    floor: ts('superbia_tower_32_a'),
    walls: 'throne_room',
    light: [0.62, 0.56, 0.46],
    solid: (x, y) => cut(x, y, 9) || pillars(x, y, [[8, 32], [8, 37]]),
    ground: [
      { tileset: ts('marble_1'), at: (x, y) => off(x) < 4 && y >= 30 },
      { tileset: ts('corrupted_16'), at: (x, y, n) => clearOfFight(x, y, -2) && n(x / 4, y / 4) > 0.5 }
    ],
    props: [
      prop('superbia/floor_design', 20, 17.5),
      prop('superbia/_deco_corrupt_floor', 9, 10, '4'),
      prop('superbia/_deco_corrupt_floor', 27, 20, '2'),
      prop('superbia/_deco_corrupt_floor', 26, 8, '1'),
      prop('superbia/_deco_corrupt_floor', 11, 24, '5'),
      prop('superbia/_deco_corrupt_floor', 21, 33, '3'),
      ...pair('terrain/corrupted_patch', 5, [12, 27]),
      ...pair('lamps/brazier_big', 12, [4], ['on', 'on']),
      ...pair('lamps/brazier', 4, [10.5, 25], ['on', 'on']),
      ...pair('generic/statue_armor', 15, [2.5], ['s', 's']),
      ...pair('generic/statue_armor', 10.9, [35], ['e', 'w'])
    ],
    scatter: [
      { units: units('terrain', 'glass_debris'), count: 46, where: 'floor' },
      { units: units('terrain', 'castle_debris'), count: 22, where: 'floor' },
      { units: units('generic', 'skeleton'), count: 6, where: 'floor', scene: 'bones' },
      { units: units('generic/containers', 'urn_big'), count: 8, where: 'edge' }
    ]
  },
  doombringer: {
    label: "a dragon's roost",
    floor: ts('cave_dark'),
    walls: 'cave_dark',
    light: [0.74, 0.46, 0.34],
    solid: (x, y, n) => cave(x, y, n, 0.5),
    ground: [
      // the floor of a ruined spire, broken off at its edges
      { tileset: ts('obsidian_32'), at: (x, y, n) => from(x, y) < 10 + 5 * n(x / 5, y / 5) || (off(x) < 3 && y > 28 && n(x / 3, y / 3) > 0.3) },
      { tileset: ts('obsidian_gold_16'), at: (x, y, n) => Math.floor(from(x, y)) === 7 && n(x / 3 + 20, y / 3) > 0.32 }
    ],
    props: [
      // his hoard, behind him and across the hall
      ...pair('terrain/mining_gold_cave_dark', 14.5, [3.6], ['on', 'on']),
      ...[17, 18.2, 19.4, 20.7, 22, 23.1].map((x, i) => prop('generic/containers/vase_big_gold', x, 3 + (i % 3) * 0.8)),
      ...hang(pair('lamps/troll_torch', 12.5, [0.4], ['s', 's'])),
      ...pair('lamps/brazier_big', 9.5, [31.5], ['on', 'on']),
      prop('generic/animals_dead', 10, 25, 'deer'),
      prop('generic/animals_dead', 30, 12, 'deer'),
      prop('generic/doombringer_corpse_parts', 13, 22, 'blood_1'),
      prop('generic/doombringer_corpse_parts', 27, 24, 'blood_2')
    ],
    scatter: [
      { units: units('terrain', 'rock_cave_dark', 'rock_cave_dark_small', 'stalagmite_cave_dark_big'), count: 24, where: 'edge' },
      { units: units('terrain', 'mining_gold_cave_dark'), count: 4, where: 'edge', scene: 'on' },
      { units: units('generic', 'skeleton'), count: 14, where: 'floor', scene: 'bones' },
      { units: units('terrain', 'skulls', 'obsidian_debris', 'stone_cave_basalt_small'), count: 56, where: 'floor' }
    ]
  },
  archibald: {
    label: 'a throne room',
    floor: ts('marble_2'),
    walls: 'throne_room',
    light: [0.74, 0.58, 0.5],
    solid: (x, y) => cut(x, y, 3) || hall(x, y, 7, 5),
    ground: [
      { tileset: ts('marble_3'), at: (x, y) => (off(x) >= 4 && off(x) < 14 && y >= 9 && y < 29) || (off(x) >= 4 && off(x) < 8 && y >= 34 && y < 41) }
    ],
    props: [
      prop('superbia/throne_room/throne_platform', 15, 0.6, 'archibald'),
      prop('superbia/throne_room/throne', 20, 2.6, 'empty'),
      ...carpet('plush_red', 18, 7, 4, 35),
      ...pair('superbia/throne_room/pillar_circle', 9.2, [12, 18, 24]),
      prop('superbia/throne_room/entrance_pillars', 11, 31.5),
      ...pair('generic/statue_armor', 5, [10, 13, 24, 27], ['e', 'w']),
      ...pair('generic/statue_armor', 13, [4], ['s', 's']),
      ...pair('lamps/candleabra', 10.5, [4], ['on', 'on']),
      ...pair('lamps/brazier', 9, [33.5, 40], ['on', 'on']),
      ...pair('furniture/couch_rich', 1.4, [18], ['e', 'w']),
      ...pair('generic/containers/vase_big_gold', 8.5, [2, 3.2]),
      ...pair('generic/containers/vase_big_gold', 1.4, [14, 22, 28]),
      ...pair('generic/curtains', 10, [0.2], ['red_s2', 'red_s2'])
    ],
    scatter: []
  }
}

export function arenaLook(bossId: string): ArenaLook | undefined {
  return ARENA_LOOKS[bossId]
}

/** Value noise over a small lattice drawn from `rand`. */
export function makeNoise(rand: Rand): Noise {
  const SIZE = 64
  const lattice = Array.from({ length: SIZE * SIZE }, () => rand.nextInt(1000) / 999)
  const at = (x: number, y: number): number => lattice[(((y % SIZE) + SIZE) % SIZE) * SIZE + (((x % SIZE) + SIZE) % SIZE)]
  const ease = (t: number): number => t * t * (3 - 2 * t)
  return (x, y) => {
    const [x0, y0] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [ease(x - x0), ease(y - y0)]
    const top = at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u
    const bottom = at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u
    return top * (1 - v) + bottom * v
  }
}
