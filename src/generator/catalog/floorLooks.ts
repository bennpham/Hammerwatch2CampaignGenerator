import type { LayoutRoom, LayoutShape } from '../levels/floorLayout'
import type { ArenaProp, Noise } from './arenas'

/**
 * The looks of the built floors: whole floors of our own, for the official
 * dungeons the game has no random rooms for. Each takes its walls, ground,
 * props, music and light from its dungeon, and has a layout shape of its own
 * (`levels/floorLayout.ts`). `levels/builtFloor.ts` puts them together.
 *
 * Like the arenas' (`arenas.ts`), props are plain scenery, in 16-px tiles; the
 * solid ones are in `SOLIDS` there, and a test checks every path, start scene,
 * tile layer and collision against the game files.
 */

/** A tile of the floor, as the ground rules see it. */
export interface FloorCell {
  x: number
  y: number
  n: Noise
  /** on a way between two rooms */
  way: boolean
  /** tiles to the nearest wall, up to 4: 1 touches it */
  rim: number
  room: LayoutRoom | null
  /** the room's kind, or '' */
  kind: string
  /** tiles from the room's middle, sideways and up or down */
  dx: number
  dy: number
}

/** What a room is furnished as. `least`: the smallest room it fits in, in tiles. */
export interface RoomKind {
  id: string
  least?: readonly [number, number]
  props: (r: LayoutRoom) => ArenaProp[]
}

export interface FloorScatter {
  units: readonly string[]
  /** per 100 tiles of floor */
  per100: number
  /** `edge`: against the walls (may be solid). `floor`: anywhere (walk-through only) */
  where: 'edge' | 'floor'
  scene?: string
}

export interface FloorLook {
  label: string
  /** act names that fit an announcement title (≤ 30 characters) */
  actNames: string[]
  region: string
  environment: string
  shape: LayoutShape
  floor: string
  /** wall set, under `doodads/walls/` */
  walls: string
  /** the wall set whose `_exit_n` and `_exit_s` are its doors, where its own has none */
  doors?: string
  /** whether the wall set has a breakable piece (`_secret_dst_v`) for hidden closets */
  secrets: boolean
  /** colour of the light in every room */
  light: readonly [number, number, number]
  /** ground over the floor, lowest first. `under`: its layer is below the floor's, so the floor is left out there */
  ground: ReadonlyArray<{ tileset: string; under?: boolean; at: (c: FloorCell) => boolean }>
  /** on the walls over the rooms: `every` tiles or so */
  hung: ReadonlyArray<{ unit: string; scene?: string; every: number }>
  /** prefabs on those walls, a few per floor (the crypt's ghost walls) */
  wallTraps?: { prefab: string; count: number }
  kinds: readonly RoomKind[]
  scatter: readonly FloorScatter[]
}

const ts = (name: string): string => `tilesets/${name}.tileset`
const units = (dir: string, ...names: string[]): string[] => names.map((n) => `doodads/${dir}/${n}.unit`)
const prop = (unit: string, x: number, y: number, scene?: string): ArenaProp => ({ unit: `doodads/${unit}.unit`, x, y, ...(scene === undefined ? {} : { scene }) })

// --- where things go in a room ------------------------------------------------------------
const midX = (r: LayoutRoom): number => (r.x0 + r.x1 + 1) / 2
/** the middle of the floor one sees: the south wall hides the last two rows */
const midY = (r: LayoutRoom): number => (r.y0 + r.y1 - 1) / 2

/** round the middle: offsets in tiles */
const around = (r: LayoutRoom, items: ReadonlyArray<readonly [unit: string, dx: number, dy: number, scene?: string]>): ArenaProp[] => items.map(([u, dx, dy, s]) => prop(u, midX(r) + dx, midY(r) + dy, s))
/** the same in the four corners, `dx`, `dy` tiles in */
const corners = (r: LayoutRoom, unit: string, dx: number, dy: number, scene?: string): ArenaProp[] =>
  [r.x0 + dx, r.x1 + 1 - dx].flatMap((x) => [prop(unit, x, r.y0 + dy, scene), prop(unit, x, r.y1 - 1 - dy, scene)])
/** a row under the north wall, every `gap` tiles, `dy` from the wall's foot */
const northRow = (r: LayoutRoom, unitList: readonly string[], gap: number, dy: number, scene?: string): ArenaProp[] => {
  const n = Math.max(1, Math.floor((r.w - 2) / gap))
  return Array.from({ length: n }, (_, i) => prop(unitList[i % unitList.length], midX(r) + (i - (n - 1) / 2) * gap, r.y0 + dy, scene))
}
/** rows and columns over the whole room, leaving its middle cross free for the ways */
const field = (r: LayoutRoom, unitList: readonly string[], gapX: number, gapY: number, scenes: ReadonlyArray<string | undefined> = [undefined]): ArenaProp[] => {
  const out: ArenaProp[] = []
  let i = 0
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      for (let y = 2.5; y <= r.h / 2 - 2; y += gapY) for (let x = 3; x <= r.w / 2 - 1.5; x += gapX, i++) out.push(prop(unitList[i % unitList.length], midX(r) + sx * x, midY(r) + sy * y, scenes[i % scenes.length]))
    }
  }
  return out
}
/** a table with chairs at both ends and along it */
const table = (r: LayoutRoom, unit: string, chair: string, dx: number, dy: number, scene: string): ArenaProp[] =>
  around(r, [[unit, dx, dy, scene], [chair, dx - 2.1, dy, 'e'], [chair, dx + 2.1, dy, 'w'], [chair, dx - 0.7, dy - 1.5, 's'], [chair, dx + 0.7, dy - 1.5, 's']])
/** a carpet of `_carpet_parts_*`, a filled rectangle with its border, round the room's middle */
const carpet = (r: LayoutRoom, kind: string, w: number, h: number): ArenaProp[] => {
  const unit = `carpeting/_carpet_parts_${kind}`
  const [x0, y0] = [Math.round(midX(r) - w / 2), Math.round(midY(r) - h / 2)]
  const out: ArenaProp[] = []
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) out.push(prop(unit, x0 + i, y0 + j, '16'))
    out.push(prop(unit, x0 - 0.5, y0 + j, 'w_16'), prop(unit, x0 + w, y0 + j, 'e_16'))
  }
  for (let i = 0; i < w; i++) out.push(prop(unit, x0 + i, y0 - 0.5, 'n_16'), prop(unit, x0 + i, y0 + h, 's_16'))
  out.push(prop(unit, x0 - 0.5, y0 - 0.5, 'nw'), prop(unit, x0 + w, y0 - 0.5, 'ne'), prop(unit, x0 - 0.5, y0 + h, 'sw'), prop(unit, x0 + w, y0 + h, 'se'))
  return out
}

// --- what is under foot -------------------------------------------------------------------
/** tiles from the room's middle, as a ring sees it */
const ring = (c: FloorCell): number => Math.hypot(c.dx, c.dy)
const checker = (c: FloorCell): boolean => (c.x + c.y) % 2 === 0
/** patches: `at` picks another part of the noise for each use, `over` how rare they are */
const patch = (c: FloorCell, at: number, size: number, over: number): boolean => c.n(c.x / size + at, c.y / size) > over

// --- shapes of floors ---------------------------------------------------------------------
/** rooms and corridors */
const HALLS: LayoutShape = {
  cell: [24, 22],
  grid: { small: [3, 2, 5], medium: [3, 3, 8], large: [4, 3, 11] },
  room: { min: [13, 11], max: [21, 17] },
  way: [4, 5],
  loops: 0.3,
  open: 0.1,
  cut: 0,
  ragged: 0,
  pillars: 0.5
}
/** uneven caverns and tunnels */
const CAVES: LayoutShape = {
  cell: [25, 23],
  grid: { small: [3, 2, 5], medium: [3, 3, 8], large: [4, 3, 11] },
  room: { min: [14, 12], max: [22, 18] },
  way: [4, 6],
  loops: 0.35,
  open: 0.3,
  cut: 0,
  ragged: 0.6,
  pillars: 0.15
}
/** big rooms wall to wall, with short ways between: a building */
const CHAMBERS: LayoutShape = {
  cell: [22, 21],
  grid: { small: [3, 2, 6], medium: [3, 3, 9], large: [4, 3, 12] },
  room: { min: [17, 14], max: [19, 16] },
  way: [4, 6],
  loops: 0.45,
  open: 0.2,
  cut: 0,
  ragged: 0,
  pillars: 0.45
}

// --- the looks ----------------------------------------------------------------------------
const CHAIR = 'furniture/chair_common'
const POOR_CHAIR = 'furniture/chair_poor'
const RICH_CHAIR = 'furniture/chair_rich'

const CASTLE_KINDS: readonly RoomKind[] = [
  {
    id: 'dining',
    least: [14, 12],
    props: (r) => [
      ...carpet(r, 'plush_red', 10, 6),
      ...table(r, 'furniture/table_wood_rich_h', RICH_CHAIR, -3, 0.3, 'feast'),
      ...table(r, 'furniture/table_wood_rich_h', RICH_CHAIR, 3, 0.3, 'feast_less'),
      ...corners(r, 'lamps/candleabra', 1.5, 2, 'on'),
      ...northRow(r, ['furniture/wardrobe'], 7, 0.9)
    ]
  },
  {
    id: 'library',
    props: (r) => [
      ...carpet(r, 'berber_2', 6, 5),
      ...northRow(r, ['furniture/shelf_1_h'], 2.4, 0.9, 'books_full'),
      ...field(r, ['furniture/shelf_1_h'], 2.6, 3.4, ['books_full', 'books_partial', 'books_full']),
      ...around(r, [['furniture/table_wood_rich_square', 0, -0.3, 'planning'], [RICH_CHAIR, 0, 1.3, 'n'], ['generic/library_book_pile', -1.6, 0.4], ['generic/library_book_open', 1.5, 0.6]])
    ]
  },
  {
    id: 'bedroom',
    props: (r) => [
      ...carpet(r, 'persian_2', 7, 5),
      prop('furniture/bed_rich_v', r.x0 + 2, r.y0 + 2),
      prop('furniture/wardrobe', r.x0 + 4.5, r.y0 + 0.9),
      prop('furniture/bed_rich_v', r.x1 - 1, r.y0 + 2),
      prop('furniture/shelf_1_h', r.x1 - 3.5, r.y0 + 0.9, 'books_partial'),
      prop('furniture/couch_rich', r.x0 + 1, midY(r) + 1, 'e'),
      prop('furniture/couch_rich', r.x1, midY(r) + 1, 'w'),
      ...around(r, [['furniture/table_wood_rich_round', 0, 0, 'feast'], ['generic/containers/vase_flowers', 2.5, -1.5]])
    ]
  },
  {
    id: 'gallery',
    props: (r) => [
      ...carpet(r, 'plush_blue', 4, Math.max(6, r.h - 6)),
      ...[-1, 1].flatMap((s) => [-4, 0, 4].filter((y) => Math.abs(y) < r.h / 2 - 2).map((y) => prop('generic/statue_armor', midX(r) + s * 4.5, midY(r) + y, s < 0 ? 'e' : 'w'))),
      ...northRow(r, ['generic/containers/vase_big_gold'], 5, 1),
      ...corners(r, 'lamps/pedestal', 1.5, 1.5)
    ]
  },
  {
    id: 'barracks',
    props: (r) => [
      ...northRow(r, ['furniture/bed_common_v'], 2.6, 1.8),
      prop('generic/weapon_rack', r.x0 + 1.1, midY(r), 'rack_e'),
      prop('generic/weapon_rack', r.x1 + 1, midY(r), 'rack_w'),
      ...table(r, 'furniture/table_wood_common_h', CHAIR, 0, 1.5, 'food'),
      ...corners(r, 'generic/containers/crate_wood_16x16', 0.8, 0.9)
    ]
  }
]

export const FLOOR_LOOKS = {
  crypt: {
    label: 'Crypt',
    actNames: ['The Whispering Crypt', 'The Bone Galleries', 'The Hall of Silence', 'The Buried Kings'],
    region: 'crypt1',
    environment: 'effects/env/grotto.env',
    shape: HALLS,
    floor: ts('crypt_default'),
    walls: 'crypt',
    secrets: true,
    light: [0.42, 0.38, 0.62],
    ground: [
      { tileset: ts('mud_7'), under: true, at: (c) => c.kind === 'graves' && c.rim > 1 && c.n(c.x / 4, c.y / 4) > 0.25 },
      { tileset: ts('crypt_tile_white_16'), at: (c) => checker(c) && ((c.kind === 'chapel' && ring(c) < 6) || (c.way && c.room === null)) },
      { tileset: ts('crypt_tile_black_16'), at: (c) => !checker(c) && ((c.kind === 'chapel' && ring(c) < 6) || (c.way && c.room === null)) },
      { tileset: ts('crypt_mosaik_black_8'), at: (c) => (c.kind === 'chapel' && ring(c) >= 6 && ring(c) < 7.2) || (c.kind === 'coffins' && c.rim === 2) },
      { tileset: ts('crypt_skulls_16'), at: (c) => (c.kind === 'bones' && patch(c, 0, 4, 0.45)) || (c.rim < 3 && patch(c, 50, 4, 0.72)) }
    ],
    hung: [
      { unit: 'lamps/torch_default', scene: 'n', every: 7 },
      { unit: 'lamps/torch_purple', scene: 'n', every: 15 }
    ],
    wallTraps: { prefab: 'prefabs/traps/ghost_wall_n.pfb', count: 5 },
    kinds: [
      { id: 'graves', props: (r) => field(r, ['generic/gravestone'], 2.6, 3, ['large', 'medium', undefined, 'large', undefined]) },
      { id: 'coffins', props: (r) => [...northRow(r, ['crypt/coffin_stone_v'], 3.4, 2.3), ...field(r, ['crypt/coffin_stone_h'], 4.4, 3.4, ['default', 'default', 'open'])] },
      {
        id: 'chapel',
        props: (r) => [
          ...around(r, [['generic/crypt_altar', 0, -0.5, 'lannern'], ['lamps/candleabra', -3.5, -2.5, 'on'], ['lamps/candleabra', 3.5, -2.5, 'on'], ['lamps/candleabra', -3.5, 2.8, 'on'], ['lamps/candleabra', 3.5, 2.8, 'on']]),
          ...northRow(r, ['generic/statue_angel'], 8, 1.6)
        ]
      },
      { id: 'bones', props: (r) => [...field(r, ['generic/skeleton'], 3, 2.6, ['ribcage', 'bones', 'skulls']), ...corners(r, 'generic/containers/urn_big', 1, 1)] },
      {
        id: 'study',
        props: (r) => [
          ...northRow(r, ['furniture/shelf_1_h'], 2.4, 0.9, 'books_partial'),
          ...around(r, [['furniture/table_stone_common_h', 0, -0.5, 'cult'], ['generic/library_book_pile', 2.4, 0.5], ['lamps/snake_pedestal_purple', -2.6, -0.8, 'candle_on'], ['generic/library_book_open', -1.5, 1.4]]),
          ...corners(r, 'generic/containers/urn_big', 1, 1)
        ]
      }
    ],
    scatter: [
      { units: units('generic/containers', 'urn_big', 'urn_big', 'vase_big', 'crate_wood_12x12'), per100: 1.6, where: 'edge' },
      { units: units('generic', 'gravestone'), per100: 0.3, where: 'edge' },
      { units: units('terrain', 'skulls', 'tiles_crypt', 'tiles_crypt'), per100: 3.5, where: 'floor' },
      { units: units('generic', 'skeleton'), per100: 0.4, where: 'floor', scene: 'bones' }
    ]
  },

  sewer: {
    label: 'Sewer',
    actNames: ['The Drowned Tunnels', 'The Rotting Canals', 'The Undercity', 'The Foul Waterways'],
    region: 'sewers1',
    environment: 'effects/env/sewers.env',
    // wide canals with the rooms as basins along them
    shape: { ...HALLS, room: { min: [11, 10], max: [18, 15] }, way: [6, 7], loops: 0.5, open: 0, cut: 2, pillars: 0.35 },
    floor: ts('sewer_16'),
    walls: 'sewer',
    secrets: true,
    light: [0.36, 0.52, 0.4],
    ground: [
      { tileset: ts('mud_4'), at: (c) => c.kind === 'overgrown' && patch(c, 20, 4, 0.35) },
      { tileset: ts('sewer_grass'), at: (c) => (c.kind === 'overgrown' && patch(c, 0, 3.5, 0.45)) || (c.rim === 1 && patch(c, 70, 4, 0.66)) },
      { tileset: ts('slime_16'), at: (c) => (c.way && c.room === null && c.rim > 2) || (c.kind === 'basin' && ring(c) < Math.min(c.room!.w, c.room!.h) / 2 - 2.5) || (c.rim > 1 && patch(c, 110, 4, 0.78)) }
    ],
    hung: [{ unit: 'lamps/torch_sewer', scene: 'n', every: 6 }],
    kinds: [
      { id: 'basin', props: (r) => corners(r, 'generic/containers/barrel_wood_poor', 2.6, 2) },
      {
        id: 'camp',
        props: (r) => [
          ...around(r, [['generic/campfire', 0, 0, 'on']]),
          prop('furniture/bed_poor_h', r.x0 + 3.5, r.y0 + 1.4),
          prop('furniture/bed_poor_h', r.x1 - 2.5, r.y0 + 1.4),
          ...around(r, [['furniture/stool_poor', -2, 0.8], ['furniture/stool_poor', 1.9, 1], ['furniture/stool_poor', 0.4, 2], ['generic/fire_wood', 2.6, -1.4]])
        ]
      },
      { id: 'stores', props: (r) => [...northRow(r, ['generic/containers/crate_wood_16x16_poor', 'generic/containers/barrel_wood_poor', 'generic/containers/box_wood_stack'], 1.5, 1.2), ...field(r, ['generic/containers/crate_wood_16x16_poor', 'generic/containers/barrel_wood_poor', 'generic/containers/crate_wood_12x12_poor'], 3.2, 3)] },
      { id: 'overgrown', props: (r) => [...field(r, ['terrain/stump', 'generic/skeleton'], 4, 4), ...corners(r, 'generic/containers/sack_big', 2.6, 2)] },
      { id: 'mess', props: (r) => [...table(r, 'furniture/table_wood_poor_h', POOR_CHAIR, 0, 0, 'food_less'), ...northRow(r, ['furniture/stove', 'furniture/shelf_1_h'], 4, 1)] }
    ],
    scatter: [
      { units: units('generic/containers', 'barrel_wood_poor', 'crate_wood_16x16_poor', 'crate_wood_12x12_poor', 'sack_big', 'box_wood_stack'), per100: 1.9, where: 'edge' },
      { units: units('terrain', 'tiles_sewer', 'tiles_sewer', 'moss_bits'), per100: 3.6, where: 'floor' },
      { units: units('generic', 'paper_scrap'), per100: 0.5, where: 'floor' }
    ]
  },

  hideout: {
    label: "Pirates' hideout",
    actNames: ["The Smugglers' Cove", 'The Sunken Anchorage', "The Corsairs' Den", 'The Plunder Caves'],
    region: 'hideout2',
    environment: 'effects/env/grotto.env',
    shape: CAVES,
    floor: ts('cave_light'),
    walls: 'cave_light',
    secrets: true,
    light: [0.62, 0.48, 0.34],
    ground: [
      { tileset: ts('mud_2'), at: (c) => c.kind === '' && patch(c, 15, 5, 0.62) },
      { tileset: ts('wood_8_16'), at: (c) => (c.way && c.room === null && c.rim > 1) || ((c.kind === 'mess' || c.kind === 'bunks' || c.kind === 'captain') && Math.abs(c.dx) < 6 && Math.abs(c.dy) < 4) },
      { tileset: ts('stones_cave_light'), at: (c) => c.rim < 3 && patch(c, 40, 4, 0.68) }
    ],
    hung: [{ unit: 'lamps/torch_default', scene: 'n', every: 7 }],
    kinds: [
      { id: 'mess', props: (r) => [...table(r, 'furniture/table_wood_poor_h', POOR_CHAIR, -2.8, 0, 'food'), ...table(r, 'furniture/table_wood_poor_h', POOR_CHAIR, 3, 0.6, 'food_less'), ...northRow(r, ['generic/containers/barrel_wood'], 1.3, 2.2, 'closed')] },
      { id: 'bunks', props: (r) => [...[-4, 0, 4].flatMap((x) => around(r, [['furniture/bed_poor_v', x, -2], ['generic/containers/sack_small', x + 1.4, -1]])), ...around(r, [['pirate_hideout/hammock', -4.5, 2.6, 'h'], ['pirate_hideout/hammock', 4.5, 2.6, 'h'], ['lamps/lantern', 0, 1.6, 'default']])] },
      {
        id: 'captain',
        props: (r) => [
          ...carpet(r, 'wool_1', 6, 4),
          ...around(r, [['furniture/table_wood_rich_h', 0, -0.2, 'sinkage'], ['furniture/chair_rich', 0, -1.9, 's'], ['pirate_hideout/steeringwheel', 4.5, -2], ['generic/containers/vase_big_gold', -4, -2.4], ['generic/containers/vase_big_gold', -4.8, -1.4], ['generic/containers/vase_big_gold', -3, -3]])
        ]
      },
      { id: 'boat', least: [15, 13], props: (r) => around(r, [['generic/boat_small', -0.5, -0.5, 'e'], ['generic/containers/crate_wood_16x16', 4.6, 2], ['generic/containers/barrel_wood', -4.4, 1.9, 'closed'], ['generic/plank', 3.5, -2.5]]) },
      { id: 'battery', props: (r) => around(r, [['pirate_hideout/cannon', -4, -2, 's'], ['pirate_hideout/cannon', 0, -2, 's'], ['pirate_hideout/cannon', 4, -2, 's'], ['pirate_hideout/cannonball_stack', -2, -2], ['pirate_hideout/cannonball_stack', 2, -2], ['generic/containers/barrel_wood', 5.5, 0.5, 'closed'], ['generic/containers/barrel_wood', -5.5, 0.5, 'closed']]) }
    ],
    scatter: [
      { units: units('generic/containers', 'barrel_wood', 'barrel_wood', 'crate_wood_16x16', 'crate_wood_12x12', 'box_wood_stack', 'sack_big'), per100: 1.9, where: 'edge' },
      { units: units('terrain', 'rock_cave', 'rock_cave_small', 'stalagmite_big', 'stalagmite_small'), per100: 0.9, where: 'edge' },
      { units: units('terrain', 'beach_shells', 'stone_cave_small', 'grass_1_thin'), per100: 3.6, where: 'floor' }
    ]
  },

  spider_nest: {
    label: "Spiders' nest",
    actNames: ['The Silken Dark', 'The Webbed Hollows', 'The Brood Caverns', 'The Thousand Eyes'],
    region: 'spidercave1',
    environment: 'effects/env/spidercave.env',
    // tight tunnels between round caverns
    shape: { ...CAVES, room: { min: [13, 11], max: [21, 18] }, way: [3, 4], loops: 0.5, open: 0.12, pillars: 0.3 },
    floor: ts('cave_light'),
    walls: 'cave_light',
    secrets: true,
    light: [0.3, 0.32, 0.4],
    ground: [
      { tileset: ts('mud_5'), at: (c) => patch(c, 25, 5, 0.6) },
      { tileset: ts('web_32'), at: (c) => c.kind === 'webbed' || c.kind === 'eggs' ? ring(c) > 2.5 && patch(c, 0, 4, 0.3) : c.rim < 4 && patch(c, 60, 4, 0.55) }
    ],
    hung: [{ unit: 'lamps/troll_torch', scene: 's', every: 11 }],
    kinds: [
      { id: 'eggs', props: (r) => around(r, [['terrain/spider_egg_open', -1.5, -1.2, 'open'], ['terrain/spider_egg_open', 0.2, -2, 'open'], ['terrain/spider_egg_open', 1.7, -1, 'cracked'], ['terrain/spider_egg_open', -0.4, 0.3, 'open'], ['terrain/spider_egg_open', 3.2, -2.6, 'open'], ['terrain/spider_egg_open', -3.2, -2.4, 'cracked']]) },
      { id: 'webbed', props: (r) => field(r, ['terrain/stalagmite_big', 'generic/wool_loose_bloody', 'terrain/stalagmite_small'], 3.4, 3) },
      { id: 'larder', props: (r) => [...around(r, [['generic/animals_dead', 0, 0, 'deer'], ['generic/animals_dead', -3.6, 1.6, 'deer'], ['generic/skeleton', 3, -1, 'ribcage'], ['generic/skeleton', 1.8, 2.4, 'bones'], ['generic/skeleton', -2, -2, 'skulls']])] },
      { id: 'rocks', props: (r) => field(r, ['terrain/rock_cave_small', 'terrain/stalagmite_big', 'terrain/rock_cave'], 4.5, 4) }
    ],
    scatter: [
      { units: units('terrain', 'spider_egg_open'), per100: 1.5, where: 'edge', scene: 'open' },
      { units: units('terrain', 'stalagmite_big', 'stalagmite_small', 'rock_cave_small', 'rock_cave'), per100: 1.3, where: 'edge' },
      { units: units('generic/containers', 'sack_big', 'crate_wood_12x12_poor', 'vase_big'), per100: 0.7, where: 'edge' },
      { units: units('generic', 'wool_loose_bloody', 'wool_loose'), per100: 1, where: 'floor' },
      { units: units('terrain', 'skulls', 'stone_cave_small'), per100: 2.4, where: 'floor' }
    ]
  },

  thieves_tower: {
    label: "Thieves' tower",
    actNames: ["The Cutpurses' Keep", 'The Crooked Tower', 'The Guild of Knives', 'The Stolen Halls'],
    region: 'thievestower1',
    environment: 'effects/env/thievestower.env',
    shape: { ...CHAMBERS, pillars: 0.2 },
    floor: ts('stone_1_default'),
    walls: 'stone_6',
    secrets: true,
    light: [0.64, 0.46, 0.28],
    ground: [
      { tileset: ts('stone_1_woodframe_16'), at: (c) => c.room !== null && c.rim === 1 && c.kind !== 'yard' },
      { tileset: ts('wood_3_16'), at: (c) => (c.room !== null && c.rim > 1 && (c.kind === 'mess' || c.kind === 'bunks' || c.kind === 'gambling')) || (c.way && c.room === null) }
    ],
    hung: [
      { unit: 'lamps/torch_default', scene: 'n', every: 7 },
      { unit: 'generic/flag_wall', scene: 'herian', every: 14 }
    ],
    kinds: [
      { id: 'mess', props: (r) => [...table(r, 'furniture/table_wood_common_h', CHAIR, -4, 0, 'food'), ...table(r, 'furniture/table_wood_common_h', CHAIR, 4, 0, 'food_less'), ...northRow(r, ['generic/containers/barrel_wood'], 1.2, 1, 'closed')] },
      { id: 'bunks', props: (r) => [...northRow(r, ['furniture/bed_common_v'], 2.8, 1.8), ...corners(r, 'generic/containers/crate_wood_16x16', 0.9, 4)] },
      {
        id: 'gambling',
        props: (r) => [...carpet(r, 'wool_4', 9, 7), ...around(r, [['furniture/table_wood_common_round', -2.6, -1, 'planning'], ['furniture/table_wood_common_round', 2.6, 1, 'food'], ['furniture/stool_common', -4.2, -1.1], ['furniture/stool_common', -1, -0.9], ['furniture/stool_common', 1, 1.2], ['furniture/stool_common', 4.3, 1], ['furniture/stool_common', 2.6, 2.8]])]
      },
      {
        id: 'armory',
        props: (r) => [
          prop('generic/weapon_rack', r.x0 + 1.1, midY(r) - 2, 'rack_e'),
          prop('generic/weapon_rack', r.x0 + 1.1, midY(r) + 2, 'rack_e'),
          prop('generic/weapon_rack', r.x1 + 1, midY(r) - 2, 'rack_w'),
          prop('generic/weapon_rack', r.x1 + 1, midY(r) + 2, 'rack_w'),
          ...northRow(r, ['generic/statue_armor'], 4.5, 1.2, 's'),
          ...around(r, [['generic/smith_anvil', -1.2, 0, 'h'], ['generic/smith_grindstone', 1.6, 0, 'h']])
        ]
      },
      { id: 'yard', props: (r) => [...field(r, ['generic/containers/crate_wood_16x16', 'generic/containers/barrel_wood', 'generic/containers/box_wood_stack'], 3, 2.8), ...corners(r, 'lamps/brazier', 1.4, 1.6, 'on')] }
    ],
    scatter: [
      { units: units('generic/containers', 'barrel_wood', 'barrel_wood', 'crate_wood_16x16', 'box_wood_stack', 'sack_big', 'vase_big'), per100: 1.9, where: 'edge' },
      { units: units('generic/containers', 'bottle_small'), per100: 0.5, where: 'floor' },
      { units: units('generic', 'library_paper'), per100: 0.7, where: 'floor' }
    ]
  },

  castle: {
    label: 'Castle',
    actNames: ['The Old Citadel', 'The Empty Throne', 'The Halls of Herian', 'The Gilded Keep'],
    region: 'superbia1',
    environment: 'effects/env/grotto.env',
    shape: { ...CHAMBERS, cell: [25, 22], room: { min: [18, 14], max: [22, 17] }, open: 0.25, pillars: 0.25 },
    floor: ts('marble_1'),
    walls: 'stone_4',
    secrets: true,
    light: [0.68, 0.54, 0.44],
    ground: [
      { tileset: ts('marble_3'), at: (c) => (c.room !== null && c.rim === 2 && c.kind !== 'bedroom') || (c.kind === 'gallery' && checker(c) && c.rim > 2) },
      { tileset: ts('wood_7_16'), at: (c) => c.room !== null && c.rim > 1 && (c.kind === 'bedroom' || c.kind === 'library' || c.kind === 'barracks') }
    ],
    hung: [
      { unit: 'lamps/torch_default', scene: 'n', every: 7 },
      { unit: 'generic/painting_rich', scene: 'large', every: 9 },
      { unit: 'generic/flag_wall', scene: 'herian', every: 14 }
    ],
    kinds: CASTLE_KINDS,
    scatter: [
      { units: units('generic/containers', 'vase_big', 'vase_big_gold', 'vase_flowers', 'vase_small', 'box_wood_stack'), per100: 1.3, where: 'edge' },
      { units: units('generic', 'library_paper'), per100: 0.5, where: 'floor' }
    ]
  },

  corrupted_castle: {
    label: 'Corrupted castle',
    actNames: ['The Blighted Halls', 'The Rotten Crown', 'The Weeping Citadel', 'The Devoured Keep'],
    region: 'superbia4',
    environment: 'effects/env/grotto.env',
    // the castle with its walls eaten away
    shape: { ...CHAMBERS, cell: [25, 22], room: { min: [17, 14], max: [22, 17] }, ragged: 0.35, open: 0.35, pillars: 0.15 },
    floor: ts('marble_1'),
    walls: 'corrupted',
    doors: 'stone_4',
    secrets: false,
    light: [0.6, 0.3, 0.42],
    ground: [
      { tileset: ts('wood_7_16'), at: (c) => c.room !== null && c.rim > 1 && (c.kind === 'bedroom' || c.kind === 'library' || c.kind === 'barracks') && patch(c, 90, 5, 0.3) },
      { tileset: ts('corrupted'), at: (c) => c.rim < 2 || (c.rim < 4 && patch(c, 0, 4, 0.35)) || patch(c, 30, 5, 0.6) }
    ],
    hung: [{ unit: 'lamps/torch_purple', scene: 'n', every: 9 }],
    kinds: CASTLE_KINDS,
    scatter: [
      { units: units('generic/containers', 'vase_big', 'vase_small', 'crate_wood_12x12'), per100: 1.1, where: 'edge' },
      { units: units('terrain', 'castle_debris_pile_rock'), per100: 0.4, where: 'edge', scene: 'debris_rock1' },
      { units: units('superbia', '_deco_corrupt_floor'), per100: 1.2, where: 'floor' },
      { units: units('terrain', 'castle_debris', 'skulls'), per100: 2.6, where: 'floor' },
      { units: units('generic', 'wool_loose_bloody'), per100: 0.5, where: 'floor' }
    ]
  },

  spire: {
    label: 'Obsidian spire',
    actNames: ['The Black Spire', 'The Burning Glass', 'The Obsidian Ascent', "The Judges' Halls"],
    region: 'spire1',
    environment: 'effects/env/obsidian_spire.env',
    // clipped corners and wide causeways
    shape: { ...CHAMBERS, cell: [24, 23], room: { min: [15, 14], max: [20, 17] }, way: [6, 8], cut: 3, open: 0, pillars: 0.55 },
    floor: ts('obsidian_32'),
    walls: 'obsidian',
    secrets: true,
    light: [0.62, 0.34, 0.3],
    ground: [
      { tileset: ts('obsidian_16'), at: (c) => c.room !== null && c.rim < 3 },
      { tileset: ts('obsidian_gold_16'), at: (c) => (c.kind === 'seal' && Math.floor(ring(c)) === 4) || (c.kind === 'vault' && c.rim === 3) || (c.way && c.room === null && c.rim === 2) },
      { tileset: ts('obsidian_8'), at: (c) => c.kind === 'seal' && ring(c) < 3 }
    ],
    hung: [{ unit: 'lamps/torch_default', scene: 'n', every: 8 }],
    kinds: [
      { id: 'seal', props: (r) => [...around(r, [['generic/obelisk', 0, -0.5, 'on']]), ...corners(r, 'lamps/brazier', 4, 3, 'on')] },
      { id: 'vault', props: (r) => [...northRow(r, ['generic/containers/vase_big_gold'], 1.6, 1.2), ...field(r, ['generic/containers/vase_big_gold', 'generic/statue_armor'], 4, 4, [undefined, 's'])] },
      { id: 'ruin', props: (r) => field(r, ['terrain/obsidian_debris_pile_small', 'terrain/obsidian_debris'], 3.6, 3.2) },
      { id: 'guard', props: (r) => [...[-1, 1].flatMap((s) => [-3, 2].map((y) => prop('generic/statue_armor', midX(r) + s * 5, midY(r) + y, s < 0 ? 'e' : 'w'))), ...around(r, [['lamps/brazier_big', 0, -0.5, 'on']])] }
    ],
    scatter: [
      { units: units('terrain', 'obsidian_debris_pile_small'), per100: 0.5, where: 'edge' },
      { units: units('generic/containers', 'vase_big', 'vase_big_gold', 'urn_big'), per100: 1.3, where: 'edge' },
      { units: units('terrain', 'obsidian_debris'), per100: 2.4, where: 'floor' }
    ]
  },

  pyramid: {
    label: 'Sunken pyramid',
    actNames: ['The Sunken Pyramid', 'The Tomb of Sand', 'The Golden Passages', 'The Sleeping Pharaoh'],
    region: 'sunkenpyramid',
    environment: 'effects/env/thievestower.env',
    // long halls in straight lines
    shape: { ...HALLS, cell: [25, 21], room: { min: [14, 10], max: [22, 15] }, way: [4, 4], loops: 0.2, open: 0.2, pillars: 0.8 },
    floor: ts('pyramid_inside_32'),
    walls: 'pyramid_inside',
    doors: 'cave_light',
    secrets: false,
    light: [0.72, 0.54, 0.3],
    ground: [
      { tileset: ts('pyramid_inside_16'), at: (c) => (c.room !== null && c.rim < 3) || (c.way && c.room === null) },
      { tileset: ts('desert_fine'), at: (c) => (c.kind === 'dune' && ring(c) < 3 + 5 * c.n(c.x / 3, c.y / 3)) || patch(c, 35, 5, 0.7) }
    ],
    hung: [{ unit: 'lamps/torch_default', scene: 'n', every: 6 }],
    kinds: [
      { id: 'tomb', props: (r) => [...around(r, [['crypt/coffin_stone_h', 0, -0.5, 'default'], ['lamps/brazier', -3.6, -0.5, 'on'], ['lamps/brazier', 3.6, -0.5, 'on']]), ...northRow(r, ['generic/containers/vase_big_gold', 'generic/containers/vase_big'], 2, 1)] },
      { id: 'dune', props: (r) => [...around(r, [['generic/skeleton', -1, 0, 'ribcage'], ['generic/skeleton', 2.4, 1.2, 'skulls']]), ...corners(r, 'generic/containers/vase_big', 1, 1)] },
      { id: 'court', props: (r) => [...carpet(r, 'persian_2', 6, 5), ...corners(r, 'lamps/brazier', 2.2, 2, 'on'), ...around(r, [['generic/statue_angel', 0, -0.5]])] },
      { id: 'hoard', props: (r) => [...field(r, ['generic/containers/vase_big_gold', 'generic/containers/vase_big', 'generic/containers/vase_small'], 2.4, 2.4), ...northRow(r, ['generic/containers/urn_big'], 2.2, 1)] }
    ],
    scatter: [
      { units: units('generic/containers', 'vase_big', 'vase_big', 'vase_small', 'urn_big', 'vase_big_gold'), per100: 1.8, where: 'edge' },
      { units: units('generic/containers', 'ceramic_shards_orange', 'ceramic_shards_striped'), per100: 1.2, where: 'floor' },
      { units: units('terrain', 'skulls'), per100: 0.6, where: 'floor' }
    ]
  },

  maze: {
    label: 'Cursed maze',
    actNames: ['The Cursed Maze', 'The Withered Garden', 'The Hedge of Thorns', 'The Lost Paths'],
    region: 'mazecursed',
    environment: 'effects/env/outside.env',
    shape: {
      cell: [11, 13],
      grid: { small: [6, 4, 20], medium: [8, 5, 34], large: [9, 6, 46] },
      room: { min: [7, 7], max: [8, 8] },
      way: [4, 4],
      loops: 0.16,
      open: 0.12,
      cut: 0,
      ragged: 0,
      pillars: 0
    },
    floor: ts('grass_1_default'),
    walls: 'hedge_corrupt',
    doors: 'cave_dark',
    secrets: false,
    light: [0.3, 0.3, 0.34],
    ground: [
      { tileset: ts('stone_cobble'), under: true, at: (c) => c.rim > 1 && c.n(c.x / 3, c.y / 3) > 0.3 },
      { tileset: ts('corrupted'), at: (c) => c.kind === 'rot' && ring(c) < 2.5 + 2 * c.n(c.x / 2, c.y / 2) },
      { tileset: ts('moss'), at: (c) => c.rim < 3 && patch(c, 45, 4, 0.6) }
    ],
    hung: [],
    kinds: [
      { id: 'plain', props: () => [] },
      { id: 'statue', props: (r) => around(r, [['generic/statue_angel', -1.5, -1.5]]) },
      { id: 'rot', props: (r) => around(r, [['terrain/corrupted_patch', 0, 0]]) },
      { id: 'grave', props: (r) => around(r, [['generic/gravestone', -2, -2, 'large'], ['generic/gravestone', 0, -2, 'medium'], ['generic/gravestone', 2, -2, 'large']]) },
      { id: 'lamp', props: (r) => corners(r, 'lamps/pedestal', 1.2, 1.2) }
    ],
    scatter: [
      { units: units('terrain', 'stump'), per100: 0.3, where: 'edge' },
      { units: units('generic/containers', 'urn_big', 'vase_big', 'crate_wood_12x12_poor'), per100: 1.1, where: 'edge' },
      { units: units('terrain', 'grass_1_thin', 'grass_1_medium', 'fern'), per100: 5, where: 'floor' },
      { units: units('terrain', 'skulls', 'stone_stone_6'), per100: 1, where: 'floor' }
    ]
  },

  troll_mine: {
    label: 'Troll mine',
    actNames: ["The Trolls' Diggings", 'The Broken Mine', 'The Gnawed Tunnels', 'The Deep Lode'],
    region: 'hollows1',
    environment: 'effects/env/wolfcave.env',
    // broad caverns that run into each other
    shape: { ...CAVES, cell: [27, 24], room: { min: [17, 13], max: [24, 19] }, way: [5, 8], open: 0.45, pillars: 0.35, ragged: 0.55 },
    floor: ts('cave_dark'),
    walls: 'cave_dark',
    secrets: true,
    light: [0.56, 0.4, 0.28],
    ground: [
      { tileset: ts('mud_6'), at: (c) => patch(c, 15, 5, 0.6) },
      { tileset: ts('wood_3_16'), at: (c) => c.way && c.room === null && c.rim > 2 && c.n(c.x / 2, c.y / 2) > 0.3 }
    ],
    hung: [{ unit: 'lamps/troll_torch', scene: 's', every: 7 }],
    kinds: [
      { id: 'camp', least: [16, 13], props: (r) => around(r, [['generic/troll_bonfire', 0, -0.5], ['generic/troll_bed', -5, -2.5, '1'], ['generic/troll_meat', 3.6, 1.2, 'meat1'], ['generic/troll_meat', -3.4, 2, 'meat2'], ['troll/troll_drum', 5, -2.5, 'drum']]) },
      { id: 'lode', props: (r) => around(r, [['terrain/mining_gold_cave_dark', -4, -2.5, 'on'], ['terrain/mining_gold_cave_dark', -1.5, -3.2, 'on'], ['terrain/mining_gold_cave_dark', 2, -3, 'on'], ['terrain/mining_gold_cave_dark', 4.6, -2, 'on'], ['generic/containers/crate_wood_16x16_poor', 3.5, 1.6], ['generic/shovel', -2.5, 1, 'shovel_e']]) },
      { id: 'kitchen', props: (r) => around(r, [['furniture/troll_rock_table', -2.6, 0], ['generic/troll_kettle', 3.6, -1.6, 'clean'], ['generic/animals_dead', 2.4, 2, 'deer'], ['generic/troll_meat', 5, 1, 'meat3']]) },
      { id: 'rubble', props: (r) => field(r, ['terrain/rock_cave_dark_small', 'terrain/stalagmite_cave_dark_big', 'terrain/troll_cave_boulder'], 4, 3.6) },
      { id: 'shrine', props: (r) => around(r, [['troll/troll_throne', 0, -2, 'default'], ['lamps/brazier', -4, -1, 'on'], ['lamps/brazier', 4, -1, 'on'], ['generic/skeleton', -2, 2, 'skulls'], ['generic/skeleton', 2, 2, 'bones']]) }
    ],
    scatter: [
      { units: units('terrain', 'rock_cave_dark', 'rock_cave_dark_small', 'stalagmite_cave_dark_big', 'stalagmite_cave_dark_small'), per100: 1.3, where: 'edge' },
      { units: units('generic/containers', 'crate_wood_16x16_poor', 'barrel_wood_poor', 'sack_big'), per100: 1.3, where: 'edge' },
      { units: units('terrain', 'skulls', 'cave_dark_tiles', 'stone_cave_basalt_small'), per100: 3, where: 'floor' },
      { units: units('generic', 'skeleton'), per100: 0.4, where: 'floor', scene: 'bones' }
    ]
  }
} satisfies Record<string, FloorLook>

export type FloorLookId = keyof typeof FLOOR_LOOKS
export const FLOOR_LOOK_IDS = Object.keys(FLOOR_LOOKS) as FloorLookId[]
