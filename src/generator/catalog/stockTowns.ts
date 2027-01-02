import type { Point } from '../levels/common'
import type { TownLayout } from '../levels/town'

/**
 * The official places a town can be made of (towns.md). Coordinates are
 * the stock level's own, in pixels: where our services stand, and the play
 * area our hedge closes off. The scenery itself comes from the user's install
 * when the campaign is installed (`hw2/townImport.ts`).
 *
 * Every spot was picked on a collision map of the stock level, and
 * `tests/sweeps/stockTownSweep.ts` proves on the user's install that each is dry,
 * free, and can be walked to from the arrival.
 */

export interface StockTown {
  id: StockTownId
  label: string
  /** under the official scenario's `levels/` */
  source: string
  layout: TownLayout
}

export const STOCK_TOWN_IDS = ['haarts', 'scalem', 'aventurine', 'camp'] as const
export type StockTownId = (typeof STOCK_TOWN_IDS)[number]

const p = (x: number, y: number): Point => ({ x, y })

export const STOCK_TOWNS: readonly StockTown[] = [
  {
    id: 'haarts',
    label: "Haart's Landing",
    source: 'hammer_island/_region.lvl',
    layout: {
      region: 'his_town_haart',
      area: { x0: -832, y0: -288, x1: 64, y1: 352 },
      wayText: 'The way down is east.',
      wayWords: 'at the east end of the road',
      fromStart: p(-784, 8),
      giver: p(-640, -16),
      townReturn: p(-576, 24),
      well: p(-496, 40),
      waystone: p(-336, 40),
      shop: p(-176, -24),
      trainer: p(-304, -16),
      fromAct: p(-40, 16),
      entrance: p(16, 16),
      folk: [p(-712, 40), p(-400, -16), p(-104, 8)],
      stash: [p(-384, 200), p(-536, -240), p(-168, -240)]
    }
  },
  {
    id: 'scalem',
    label: 'Scalem',
    source: 'fallowfields/_region.lvl',
    layout: {
      region: 'ffl_town_scalem',
      area: { x0: 2400, y0: -1952, x1: 3088, y1: -1440 },
      wayText: 'The way down is south-east.',
      wayWords: 'in the south-east corner',
      fromStart: p(2440, -1700),
      giver: p(2560, -1712),
      townReturn: p(2640, -1696),
      well: p(2720, -1712),
      waystone: p(2816, -1704),
      shop: p(3016, -1640),
      trainer: p(2888, -1720),
      fromAct: p(3000, -1544),
      entrance: p(3040, -1504),
      folk: [p(2496, -1728), p(2960, -1712), p(2920, -1484)],
      stash: [p(2704, -1488), p(2632, -1904), p(3024, -1776)]
    }
  },
  {
    id: 'aventurine',
    label: 'Aventurine',
    source: 'fallowfields/_region.lvl',
    layout: {
      region: 'ffl_town_aventurine',
      area: { x0: -1536, y0: -672, x1: -848, y1: 16 },
      wayText: 'The way down is east.',
      wayWords: 'at the east end of the plaza',
      fromStart: p(-1496, -384),
      giver: p(-1360, -376),
      townReturn: p(-1280, -392),
      well: p(-1136, -360),
      waystone: p(-1216, -400),
      shop: p(-1104, -216),
      trainer: p(-1072, -376),
      fromAct: p(-944, -384),
      entrance: p(-896, -384),
      folk: [p(-1424, -400), p(-1008, -400), p(-1008, -200)],
      stash: [p(-1296, -32), p(-1256, -624), p(-920, -176)]
    }
  },
  {
    id: 'camp',
    label: 'The forest camp',
    source: 'lockdey/bandcamp.lvl',
    layout: {
      region: 'lckd_region_bandcamp',
      area: { x0: -480, y0: -288, x1: 256, y1: 400 },
      wayText: 'The way down is south.',
      wayWords: 'down the path to the south',
      fromStart: p(-432, -136),
      giver: p(-48, -24),
      townReturn: p(-32, 40),
      well: p(96, 96),
      waystone: p(-128, 96),
      shop: p(0, -72),
      trainer: p(-64, 88),
      fromAct: p(-136, 240),
      entrance: p(-136, 304),
      folk: [p(64, 48), p(-16, 112), p(-232, 40)],
      stash: [p(144, -72), p(-88, -200), p(-288, -32)]
    }
  }
]

export function stockTown(id: string): StockTown | undefined {
  return STOCK_TOWNS.find((t) => t.id === id)
}
