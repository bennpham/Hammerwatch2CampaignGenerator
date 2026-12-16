import type { CliffSet } from './coast'

/**
 * The outdoor biomes (outdoor-levels.md, Our build). Coast, highlands and
 * woods come from the AE generator's `custom/hw2/biomes.ts`; desert and snow
 * are new.
 *
 * Every trail and patch tileset is on a higher layer than the ground under
 * it, or the ground would hide it (`A/tilesets/layers.inc`, checked by a
 * test). Scatter `solid` radii are each unit's own collision in 16-px tiles,
 * measured on build 137 (outdoor-levels.md, Scatter).
 */

export interface ScatterEntry {
  path: string
  weight: number
  /** collision radius in tiles; 0 = walk-through */
  solid: number
}

export interface BiomeDef {
  id: BiomeId
  label: string
  /** painted on every land cell */
  ground: string
  /** a second ground, in large noise patches (on a higher layer than `ground`) */
  ground2?: string
  /** a sparse fringe round `ground2`'s patches (on a higher layer than both) */
  ground2Edge?: string
  /** small noise patches over the ground */
  patches: readonly string[]
  trail: string
  /** the ground below the cliffs (the sea, sand, snow) */
  low: string
  /** a foam tileset on the first low row along a beach, when `low` is water */
  foam?: string
  cliffs: CliffSet
  env: string
  /** `tweak/regions.sval` id: music and ambience (and the revive screen's place name) */
  region: string
  /** solid props, in clumps */
  clumps: readonly ScatterEntry[]
  /** walk-through ground cover, scattered */
  cover: readonly ScatterEntry[]
  /** clumps per land tile, relative */
  clumpDensity: number
  /**
   * props strewn over the low ground beyond the fence, when it isn't water, so
   * it reads as rough ground and not an invisible wall (O1: the desert)
   */
  lowScatter?: readonly ScatterEntry[]
}

export const BIOME_IDS = ['coast', 'highlands', 'woods', 'desert', 'snow'] as const
export type BiomeId = (typeof BIOME_IDS)[number]

const TS = (name: string): string => `tilesets/${name}.tileset`
const ENV = (name: string): string => `effects/env/${name}.env`
const T = (name: string, weight: number, solid: number): ScatterEntry => ({ path: `doodads/terrain/${name}.unit`, weight, solid })

export const BIOMES: Readonly<Record<BiomeId, BiomeDef>> = {
  coast: {
    id: 'coast',
    label: 'Palm coast',
    // as the stock coasts (summer_shore, hammer_island): grass edged with
    // grass_1_sparse, river-stone paths, granite cliffs (hw2cg_62: silt and an
    // orange cobble trail on sand looked odd)
    ground: TS('beach'),
    ground2: TS('grass_1_default'),
    ground2Edge: TS('grass_1_sparse'),
    patches: [TS('beach_spots'), TS('beach_noise_8')],
    trail: TS('stones_river'),
    low: TS('water_clear'),
    foam: TS('_splash_medium_32'),
    cliffs: 'granite',
    env: ENV('_day'),
    region: 'paradise_region',
    clumpDensity: 0.8,
    clumps: [T('tree_palm', 4, 1), T('rock_silt_cliff', 2, 2), T('rock_silt_cliff_small', 2, 1), T('bush_trimmed', 1, 1)],
    cover: [T('beach_shells', 3, 0), T('beach_stars', 2, 0), T('beach_holes_small', 2, 0), T('grass_1_thin', 3, 0), T('grass_reed', 2, 0), T('flower_daisy', 1, 0)]
  },
  highlands: {
    id: 'highlands',
    label: 'Highlands',
    ground: TS('grass_3_default'),
    ground2: TS('grass_2_default'),
    patches: [TS('grass_2_sparse'), TS('leaf_dry_highland')],
    trail: TS('desert_cobble'),
    low: TS('water_clear'),
    cliffs: 'granite',
    env: ENV('_day'),
    region: 'lockdey_region',
    clumpDensity: 1.2,
    clumps: [T('tree_oak', 4, 1), T('tree_ash', 3, 1), T('tree_ash_red', 2, 1), T('bush_rough', 2, 2), T('rock_silt_cliff', 1, 2)],
    cover: [T('grass_cotton', 3, 0), T('grass_foxtail', 3, 0), T('grass_switch', 2, 0), T('flower_lupine', 2, 0), T('flower_poppy', 1, 0), T('flower_calluna', 1, 0)]
  },
  woods: {
    id: 'woods',
    label: 'Night woods',
    ground: TS('mud_2'),
    ground2: TS('mud_1'),
    patches: [TS('moss'), TS('coniferneedle')],
    trail: TS('stones_river'),
    low: TS('water_corrupt'),
    cliffs: 'basalt',
    env: ENV('_night_bright'),
    region: 'mistdeep_region',
    clumpDensity: 2.2,
    clumps: [T('tree_fir', 4, 2), T('tree_pine', 3, 1), T('tree_fir_stump', 1, 1), T('rock_cave_dark', 1, 2), T('stalagmite_big', 1, 1)],
    cover: [T('fern', 4, 0), T('moss_bits', 3, 0), T('skulls', 1, 0), T('stone_mud_7', 2, 0), T('petal', 1, 0)]
  },
  desert: {
    id: 'desert',
    label: 'Desert',
    ground: TS('desert_rough'),
    ground2: TS('desert_fine'),
    patches: [TS('desert_grain')],
    trail: TS('stones_basalt'),
    low: TS('desert_waves'),
    cliffs: 'basalt',
    env: ENV('_day'),
    region: 'aridara_region',
    clumpDensity: 0.6,
    clumps: [T('rock_cave_dark_cliff', 2, 2), T('rock_cave_dark_cliff_small', 3, 1), T('rock_silt_cliff_small', 2, 1), T('tree_palm', 1, 1)],
    cover: [T('stone_cave_basalt_small', 4, 0), T('rock_small', 2, 0), T('skulls', 1, 0), T('glass_debris', 1, 0), T('stone_silt', 2, 0)],
    // as aridara's low ground: basalt boulders and pebbles
    lowScatter: [T('rock_cave_dark_cliff', 2, 2), T('rock_cave_dark_cliff_small', 3, 1), T('stone_cave_basalt_small', 5, 0)]
  },
  snow: {
    id: 'snow',
    label: 'Snowfields',
    ground: TS('snow'),
    patches: [TS('coniferneedle'), TS('stones_granite')],
    trail: TS('stones_river'),
    low: TS('water_clear'),
    cliffs: 'granite',
    env: ENV('snow/_day_snow'),
    region: 'astral_region',
    clumpDensity: 1.4,
    clumps: [T('tree_fir', 4, 2), T('tree_pine', 3, 1), T('rock_snow_cliff', 3, 1), T('tree_fir_stump', 1, 1)],
    cover: [T('stone_granite_small', 3, 0), T('grass_2_thin', 1, 0), T('skulls', 1, 0)]
  }
}

export function biomeById(id: string): BiomeDef | undefined {
  return (BIOMES as Record<string, BiomeDef>)[id]
}
