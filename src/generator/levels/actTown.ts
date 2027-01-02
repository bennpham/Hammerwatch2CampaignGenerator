import type { BiomeDef } from '../outdoor/biomes'
import { px, rect } from './common'
import type { Point } from './common'
import type { TownLayout } from './town'

/**
 * The small town at the start of an act (hub model B, DESIGN.md): two houses,
 * a paved path between them from the arrival to the hole, and the town's
 * services along it. Smaller than the main town, and on the ground of the
 * act's own biome. One fixed layout, no RNG.
 *
 * The houses are the game's own prefabs, referred to by path. Their floors
 * are wood, which some grounds (snow) would be drawn over, so nothing is
 * painted under them (`bare`). `tests/sweeps/actTown.test.ts` walks the
 * layout on the install's collision shapes.
 */

const W = 36
const H = 30
const tile = (x: number, y: number): Point => ({ x: px(x), y: px(y) })

/** door to the south; footprint in tiles around the prefab's origin */
const HOUSES = [
  { path: 'prefabs/houses/house_stone_1_128x128_s.pfb', x: 8, y: 9, half: [4, 4] },
  { path: 'prefabs/houses/house_stone_1_96x96_s.pfb', x: 28, y: 8, half: [3, 3] }
] as const

/** where a tree or a rock stands: off every path */
const PROPS: readonly Point[] = [tile(3, 27), tile(33, 27), tile(33, 13), tile(3, 18)]

/** walls that suit bare sand and snow better than a hedge does */
const STONE_WALLED: ReadonlySet<string> = new Set(['desert', 'coast', 'snow'])

export function actTownLayout(biome: BiomeDef): TownLayout {
  const inHouse = (x: number, y: number): boolean => HOUSES.some((h) => x >= h.x - h.half[0] && x < h.x + h.half[0] && y >= h.y - h.half[1] && y < h.y + h.half[1])
  return {
    region: 'his_town_haart',
    area: null,
    built: {
      width: W,
      height: H,
      // the snow keeps falling in a snow town; elsewhere the day goes by as in the main town
      env: biome.id === 'snow' ? biome.env : 'effects/env/outside.env',
      ground: biome.ground,
      plaza: 'tilesets/stone_cobble.tileset',
      plazaTiles: [...rect(16, 5, 19, H - 2), ...rect(5, 14, 15, 17), ...rect(20, 14, 30, 17)],
      walls: STONE_WALLED.has(biome.id) ? 'stone_1' : 'hedge_trimmed',
      bare: inHouse,
      houses: HOUSES.map((h) => ({ path: h.path, ...tile(h.x, h.y) })),
      props: PROPS.map((p, i) => ({ path: biome.clumps[i % 2].path, ...p }))
    },
    wayText: 'The way down is north.',
    wayWords: 'north, between the houses',
    entrance: tile(18, 6),
    fromAct: tile(18, 10),
    waystone: tile(24, 15),
    shop: tile(11, 17),
    giver: tile(14, 21),
    well: tile(28, 18),
    townReturn: tile(18, 18),
    fromStart: tile(18, 25),
    trainer: tile(22, 21),
    folk: [tile(9, 23), tile(27, 23), tile(23, 26)]
  }
}

export const ACT_TOWN_PREFABS: readonly string[] = HOUSES.map((h) => h.path)
