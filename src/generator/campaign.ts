import { Rand } from './core/rand'
import { hw2AssetExists } from './catalog/assets'
import { START_FROM_ABOVE, START_FROM_BELOW, roomExits } from './catalog/randomCave'
import type { RoomSize, SecondExit } from './catalog/randomCave'
import { FLOOR_THEMES, floorTheme, racesForTier, sizeForPosition, themeRooms, themeSizes } from './catalog/themes'
import type { FloorTheme, Tier } from './catalog/themes'
import type { CampaignParameters } from './config/parameters'
import { npcTextures } from './hw2/textFiles'
import { FROM_ACT_FLOOR } from './levels/bossArena'
import { FROM_ACT } from './levels/town'

/**
 * The campaign's shape, decided before any level is built. Pure function of
 * (parameters, seed); every random choice goes through one `Rand` (CLAUDE.md
 * invariant 1), in a fixed order.
 *
 * M1 shape:
 *
 *   start (road) ──▶ town ──hole──▶ floor 1 ⇄ … ⇄ floor N ──ResetLevel──▶ boss arena ──▶ victory
 *                     ▲  └─waystone (unlocks on reaching the act)─▶ floor 1
 *                     └──────────── death (Town respawn point) / portal home ──┘
 *
 * Main quest chain, one prompt at a time at the town's quest giver (G1):
 *   1. "Find <town>": started on a new game, solved by entering the town,
 *      handed in to the quest giver (the "hand in" icon, G8);
 *   2. "Into <act>": taken from the quest giver, finished on reaching the
 *      act (no walk back: no hand-in), and its reward starts quest 3;
 *   3. "Slay the <boss>": a kill mission, finished by the kill.
 */

export const SCENARIO_PREFIX = 'hw2cg'

export function scenarioIdFor(seed: number): string {
  return `${SCENARIO_PREFIX}_${seed}`
}

const TOWN_NAMES = ['Ashford', 'Brightwater', 'Thornbury', 'Millhaven', 'Oakrest', 'Stonebridge', 'Willowmere', 'Redcliff', 'Fairhollow', 'Greywick']
const ELDER_NAMES = ['Maren', 'Tobin', 'Edda', 'Hollis', 'Brann', 'Ysolde', 'Corwin', 'Ilsa']
/** body sheets for the quest giver; only those whose idle and move sheets exist are used */
const GIVER_BODIES = ['_farmer_man_1', '_farmer_man_2', '_farmer_woman_1', '_farmer_woman_2', '_cult_man', '_cult_woman', '_hunter_man', '_hunter_woman']

/** The stock boss for the act (E1: fights normally in a bare arena). */
export const ACT_BOSS = { unit: 'actors/bosses/shock_widow/boss_shock_widow.unit', name: 'Shock Widow' } as const
/** The town stall's stock shop (apprentice armour and weapons; archived `townShops.ts`). */
export const TOWN_SHOP = { id: 'donnie_shop', title: 'Armory', description: 'Armor and weapons', keeperName: 'Armorer' } as const

export interface FloorPlan {
  /** 1-based within the act */
  index: number
  path: string
  room: string
  size: RoomSize
  exit: SecondExit
}

export interface CampaignPlan {
  id: string
  seed: number
  townName: string
  giverName: string
  giverBody: string
  /** the shopkeeper's body: the first available one that isn't the giver's (no RNG draw, so seeds keep their campaigns) */
  keeperBody: string
  act: { number: 1; name: string; theme: FloorTheme; tier: Tier; race: string }
  roadRace: string
  boss: { unit: string; name: string }
  floors: FloorPlan[]
  paths: { start: string; town: string; boss: string }
  quests: { town: string; descend: string; boss: string }
  flags: { townReached: string; actReached: string; victory: string }
  waystone: string
}

function pick<T>(rand: Rand, xs: readonly T[]): T {
  if (xs.length === 0) throw new Error('pick from an empty list')
  return xs[rand.nextInt(xs.length)]
}

export function planCampaign(params: CampaignParameters, seed: number): CampaignPlan {
  const rand = new Rand(seed)
  const id = scenarioIdFor(seed)
  const dir = `levels/${id}`

  const townName = pick(rand, TOWN_NAMES)
  const giverName = `Elder ${pick(rand, ELDER_NAMES)}`
  const bodies = GIVER_BODIES.filter((b) => npcTextures(b).every(hw2AssetExists))
  const giverBody = pick(rand, bodies)
  const theme = params.theme === 'random' ? pick(rand, FLOOR_THEMES) : floorTheme(params.theme)!
  const tier: Tier = 'apprentice'
  const races = racesForTier(tier)
  const race = pick(rand, races)
  const roadRace = pick(rand, races)
  const actName = pick(rand, theme.actNames)

  const sizes = themeSizes(theme)
  const floors: FloorPlan[] = []
  const used = new Set<string>()
  for (let i = 0; i < params.floorsPerAct; i++) {
    const size = sizeForPosition(i, params.floorsPerAct, sizes)
    // no room twice in an act while there are others of the size
    const rooms = themeRooms(theme, size)
    const fresh = rooms.filter((r) => !used.has(r))
    const room = pick(rand, fresh.length > 0 ? fresh : rooms)
    used.add(room)
    const exit = pick(rand, roomExits(room))
    floors.push({ index: i + 1, path: `${dir}/act1_floor${i + 1}.lvl`, room, size, exit })
  }

  return {
    id,
    seed,
    townName,
    giverName,
    giverBody,
    keeperBody: bodies.find((b) => b !== giverBody) ?? giverBody,
    act: { number: 1, name: actName, theme, tier, race },
    roadRace,
    boss: { ...ACT_BOSS },
    floors,
    paths: { start: `${dir}/start.lvl`, town: `${dir}/town.lvl`, boss: `${dir}/act1_boss.lvl` },
    quests: { town: `${id}_mq_town`, descend: `${id}_mq_act1`, boss: `${id}_mq_act1_boss` },
    flags: { townReached: `${id}_town_reached`, actReached: `${id}_act1_reached`, victory: `${id}_victory` },
    waystone: `${id}_waystone`
  }
}

/** How a floor's exits connect, given the plan: up to the floor above (or town), down to the next (or the arena). */
export function floorLinks(plan: CampaignPlan, i: number): { up: { level: string; startId: string }; down: { level: string; startId: string; resetLevel: boolean } } {
  const up = i === 0 ? { level: plan.paths.town, startId: FROM_ACT } : { level: plan.floors[i - 1].path, startId: START_FROM_BELOW }
  const last = i === plan.floors.length - 1
  const down = last
    ? { level: plan.paths.boss, startId: FROM_ACT_FLOOR, resetLevel: true }
    : { level: plan.floors[i + 1].path, startId: START_FROM_ABOVE, resetLevel: false }
  return { up, down }
}
