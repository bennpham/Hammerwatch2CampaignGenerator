import { Rand } from './core/rand'
import { hw2AssetExists } from './catalog/assets'
import { STOCK_TOWN_IDS } from './catalog/stockTowns'
import type { StockTownId } from './catalog/stockTowns'
import { BOSSES, COMPANIONS } from './catalog/bosses'
import { RACE_COMPANY, atWar } from './catalog/enemies'
import { allowed } from './config/choices'
import type { BossDef } from './catalog/bosses'
import { START_FROM_ABOVE, START_FROM_BELOW, roomExits } from './catalog/randomCave'
import type { RoomSize, SecondExit } from './catalog/randomCave'
import { BUILT_THEMES, TIERS, actThemes, floorTheme, racesForTier, sizeForPosition, themeRooms, themeSizes } from './catalog/themes'
import type { BuiltTheme, FloorTheme, Tier } from './catalog/themes'
import type { FloorLook } from './catalog/floorLooks'
import { START_KINDS } from './config/parameters'
import type { CampaignParameters, StartKind } from './config/parameters'
import { exileTier, isExile } from './exile'
import { ROUTE_GIVER, ROUTE_TOWN_NAMES, routeStages } from './catalog/hw2Route'
import type { RouteStage } from './catalog/hw2Route'
import { npcTextures } from './hw2/textFiles'
import { FROM_ACT_FLOOR } from './levels/bossArena'
import { planFloorLayout } from './levels/floorLayout'
import type { FloorLayout } from './levels/floorLayout'
import { FROM_ACT, FROM_START } from './levels/town'
import { ZONE_FROM_ABOVE, ZONE_FROM_BELOW } from './levels/outdoorZone'
import { BIOME_IDS } from './outdoor/biomes'
import type { BiomeId } from './outdoor/biomes'
import { HW2_ENEMY_RACES } from './catalog/hw2Assets.generated'
import { planTownsfolk } from './sideQuests'
import type { Townsperson } from './sideQuests'

/**
 * The campaign's shape, decided before any level is built. Pure function of
 * (parameters, seed); every random choice goes through one `Rand` (CLAUDE.md
 * invariant 1), in a fixed order.
 *
 *   start ──▶ town ──hole──▶ act 1: floor ⇄ floor ⇄ … ──▶ arena 1 ──onward──▶ act 2: … ──▶ final arena ──▶ victory
 *              ▲  └─waystone: each act opened so far, and each checkpoint floor─▶
 *              └──── death (Town respawn point) / "To town" holes in arenas, and up from an act's first floor ──┘
 *
 * - **Tiers** rise across the acts (apprentice → master); each act draws a
 *   theme (no immediate repeat), a name and an enemy race of its tier.
 * - **Bosses**: one per act from the ladder (`catalog/bosses.ts`, weakest
 *   first), spread so the first act gets the weakest and the last act, the
 *   final boss, the strongest. Bosses marked `broken` are skipped.
 * - **Checkpoints** (DESIGN.md, Checkpoint spacing): every `checkpointEvery`
 *   floors along the whole descent, never the very first floor (the town's
 *   hole leads there) and never an arena; optionally the floor before each
 *   boss too. Each is a waystone destination, unlocked on first arrival.
 * - **A killed boss is never in the way again**: it opens the next act's
 *   entrance, both as a waystone destination and as where the town's hole
 *   leads (`openedFlag`), so a trip to town never means replaying an act.
 * - **Fresh floors**: going down (deeper exits, the town's hole, onward holes,
 *   waystone destinations) enters a floor with ResetLevel; going up never does.
 *
 * - **Start** (DESIGN.md, Start zones): the road, a beach, a prison escape
 *   (a prison floor, then the surface) or the desert, chosen or drawn.
 * - **Act zones**: optionally an outdoor zone before each act's first floor,
 *   entered out of a cave mouth and left down another; biomes drawn with no
 *   immediate repeat. Zones are built from `zoneSeed`, drawn from the same
 *   stream, so the outdoor builder's own draws never shift the plan's.
 *
 * - **Townsfolk and side quests** (sideQuests.ts): drawn from a seed of
 *   their own.
 *
 * The start, zone and townsfolk draws come after every older draw, so adding
 * them left the rest of each seed's plan as it was.
 *
 * - **Hub model B** (`hub: 'acts'`): every act after the first starts in a
 *   small town of its own, between the arena before it and the act. The way
 *   on, the ways home and the waystones follow `actTownPath`/`actEntrance`.
 *
 * Main quests: "Find <town>" (handed in at the quest giver), then per act
 * "Act N: <name>" (taken from the giver for act 1; finished on arrival) and
 * "Slay <boss>" (finished by the kill), each one's reward starting the next.
 */

export const SCENARIO_PREFIX = 'hw2cg'

export function scenarioIdFor(seed: number): string {
  return `${SCENARIO_PREFIX}_${seed}`
}

const TOWN_NAMES = ['Ashford', 'Brightwater', 'Thornbury', 'Millhaven', 'Oakrest', 'Stonebridge', 'Willowmere', 'Redcliff', 'Fairhollow', 'Greywick']
const ELDER_NAMES = ['Maren', 'Tobin', 'Edda', 'Hollis', 'Brann', 'Ysolde', 'Corwin', 'Ilsa']
/** body sheets for the town NPCs; only those whose idle and move sheets exist are used */
const NPC_BODIES = ['_farmer_man_1', '_farmer_man_2', '_farmer_woman_1', '_farmer_woman_2', '_cult_man', '_cult_woman', '_hunter_man', '_hunter_woman']

/**
 * The town stall: one stock shop per tier (the archived `townShops.ts` armory
 * line), switched by the highest act reached, and a shopkeeper NPC behind it.
 */
export const TOWN_SHOP = {
  title: 'Armory',
  description: 'Armor and weapons',
  keeperName: 'Armorer',
  byTier: { apprentice: 'donnie_shop', adept: 'donnie_shop2', expert: 'lannern_shop', master: 'axiana_shop2' } as Record<Tier, string>
} as const

/** What a floor is made of: one of the game's random rooms, or a ground plan of ours in a look of its own. */
export type FloorGround = { kind: 'room'; theme: FloorTheme; room: string; exit: SecondExit } | { kind: 'built'; look: FloorLook; layout: FloorLayout; dressSeed: number }

export interface FloorPlan {
  /** 1-based along the whole descent */
  depth: number
  /** 1-based within its act */
  index: number
  act: number
  path: string
  size: RoomSize
  ground: FloorGround
  /** a waystone checkpoint: its Run flag, set on first arrival */
  checkpoint: string | null
}

export interface ActPlan {
  /** 1-based */
  number: number
  name: string
  theme: FloorTheme | BuiltTheme
  tier: Tier
  race: string
  boss: BossDef
  /** more bosses in the same arena (`bossesPerArena`, total war) */
  companions: BossDef[]
  /** total war: the race that drops into this act's packs, or null */
  invaders: string | null
  /** mixed enemies: the other races among its packs; empty without the option */
  mixed: string[]
  floors: FloorPlan[]
  arena: string
  /** Run flag set on the act's first floor */
  reachedFlag: string
  /** Run flag set when the act's boss dies (the last act's is the campaign's victory) */
  clearedFlag: string
  /** `tier`: the hidden catch-up quest for a character created inside the act (a late joiner) */
  quests: { reach: string; boss: string; tier: string }
  /** the official campaign's route: the words of its stage, or null */
  story: RouteStage | null
  /** the outdoor zone before the first floor, or null */
  zone: { path: string; biome: BiomeId } | null
  /** hub model B: the act's own town, before its zone or first floor; null for act 1 (the main town) and in model A */
  town: { path: string; name: string; reachedFlag: string; waystone: string } | null
}

/** How the campaign opens. The level a new game starts in is `paths.start`. */
export interface StartPlan {
  kind: StartKind
  /** the outdoor zone's biome: the beach and desert starts, and the escape's surface */
  biome: BiomeId | null
  /** the escape: a prison floor (at `paths.start`), then the surface zone */
  escape: { room: string; size: RoomSize; exit: SecondExit; surface: string } | null
}

/** Biomes the escape can surface into. */
const ESCAPE_BIOMES: readonly BiomeId[] = ['highlands', 'woods', 'snow']

export interface CampaignPlan {
  id: string
  seed: number
  townName: string
  giverName: string
  /** the acts follow the official campaign (`route: 'hw2'`) */
  hw2Route: boolean
  giverBody: string
  /** the shopkeeper's body: the first available one that isn't the giver's (no RNG draw) */
  keeperBody: string
  roadRace: string
  /** total war: the race that drops into the start's packs, or null */
  roadInvaders: string | null
  acts: ActPlan[]
  paths: { start: string; town: string }
  quests: { town: string; kit: string }
  /** `startKit` is a character flag: the start kit quest's repeat-reward flag */
  flags: { townReached: string; victory: string; startKit: string }
  waystone: string
  freshFloors: boolean
  start: StartPlan
  /** seeds the outdoor zones' builder (one `Rand` for all of them, in level order) */
  zoneSeed: number
  /** the townsfolk, their side quests and their chatter */
  folk: Townsperson[]
  /** the town's look: an official town, or our square when it was asked for */
  town: 'square' | StockTownId
}

function pick<T>(rand: Rand, xs: readonly T[]): T {
  if (xs.length === 0) throw new Error('pick from an empty list')
  return xs[rand.nextInt(xs.length)]
}

/**
 * One race of a tier. The dead counted as adept until 2027-01-01 (they are expert: a party at level 8 was
 * overwhelmed, hw2cg_352), and taking them off one list and onto another would have redrawn nearly every
 * seed. So `rand` still draws from the lists as they were, and `own`, a seed of its own, puts right only
 * that: no dead at adept, and at expert as often as any other race there.
 */
function drawRace(rand: Rand, own: Rand, tier: Tier, option: readonly string[], fits: (race: string) => boolean = () => true): string {
  const now = allowed(racesForTier(tier).filter(fits), option)
  const before = racesForTier(tier).filter((r) => r !== LATE_RACE)
  if (tier === 'adept') before.push(LATE_RACE)
  const drawn = pick(rand, allowed(before.sort().filter(fits), option))
  if (!now.includes(drawn)) return pick(own, now)
  return now.includes(LATE_RACE) && own.nextInt(now.length) === 0 ? LATE_RACE : drawn
}
const LATE_RACE = 'horde'

/** The act's tier: the acts spread over apprentice → master, the first act at `startTier`. */
export function tierForAct(act: number, acts: number, startTier: Tier = 'apprentice'): Tier {
  const from = TIERS.indexOf(startTier)
  const span = TIERS.length - 1 - from
  const t = acts <= 1 ? 0 : (act - 1) / (acts - 1)
  return TIERS[from + Math.round(t * span)]
}

/** The enemy tier of the road and act 1 (`firstActTier`, or the start tier). */
export function firstActTierOf(params: Pick<CampaignParameters, 'firstActTier' | 'startTier'>): Tier {
  return params.firstActTier === 'start' ? params.startTier : params.firstActTier
}

/** The enemy tier of the start levels: that of act 1, unless the party has yet to find its gear. */
export function startTierOf(params: CampaignParameters): Tier {
  const tier = firstActTierOf(params)
  return isExile(params) ? exileTier(tier) : tier
}

/** Bosses for N acts: spread over the usable ladder, weakest first, the strongest last. */
export function bossLadder(acts: number, only: readonly string[] = []): BossDef[] {
  const fit = allowed(BOSSES.filter((b) => b.status !== 'broken').map((b) => b.id), only)
  const usable = BOSSES.filter((b) => fit.includes(b.id))
  if (acts === 1) return [usable[usable.length - 1]]
  return Array.from({ length: acts }, (_, i) => usable[Math.round((i * (usable.length - 1)) / (acts - 1))])
}

/** total war: at least this many bosses per arena */
export const WAR_BOSSES = 3

/** The bosses who join `main`: drawn from those nearest to it on the ladder, each once. The allowed ones (`bosses`) go first. */
function drawCompanions(rand: Rand, main: BossDef, count: number, only: readonly string[]): BossDef[] {
  const rung = BOSSES.indexOf(main)
  const near = COMPANIONS.filter((b) => b !== main)
    .sort((a, b) => Math.abs(BOSSES.indexOf(a) - rung) - Math.abs(BOSSES.indexOf(b) - rung) || BOSSES.indexOf(a) - BOSSES.indexOf(b))
  if (only.length > 0) {
    const chosen = near.filter((b) => only.includes(b.id))
    // too few allowed ones: all of them, and the nearest others
    if (chosen.length <= count) return [...chosen, ...near.filter((b) => !chosen.includes(b))].slice(0, count)
    near.splice(0, near.length, ...chosen)
  }
  near.splice(count + 1)
  return Array.from({ length: count }, () => near.splice(rand.nextInt(near.length), 1)[0])
}

export function planCampaign(params: CampaignParameters, seed: number): CampaignPlan {
  const rand = new Rand(seed)
  const id = scenarioIdFor(seed)
  const dir = `levels/${id}`

  // the official route replaces what is drawn below, draw by draw, so the rest stays as the seed has it
  const route = params.route === 'hw2' ? routeStages(params.acts) : null
  const wantedTown = route !== null && params.town === 'random' ? 'haarts' : params.town
  const drawnTownName = pick(rand, TOWN_NAMES)
  const townName = (route !== null ? ROUTE_TOWN_NAMES[wantedTown] : undefined) ?? drawnTownName
  const elder = `Elder ${pick(rand, ELDER_NAMES)}`
  const giverName = route !== null ? ROUTE_GIVER.name : elder
  const bodies = NPC_BODIES.filter((b) => npcTextures(b).every(hw2AssetExists))
  const drawnBody = pick(rand, bodies)
  const giverBody = route !== null ? ROUTE_GIVER.body : drawnBody
  const firstTier = firstActTierOf(params)
  const ownRaces = new Rand((seed ^ 0x3c6ef372) >>> 1)
  const roadTier = startTierOf(params)
  const roadRace = drawRace(rand, ownRaces, roadTier, params.races)
  const ladder = route !== null ? route.map((s) => BOSSES.find((b) => b.id === s.boss)!) : bossLadder(params.acts, params.bosses)
  const looks = actThemes(params.themes)

  const acts: ActPlan[] = []
  let lastTheme: string | null = null
  const usedNames = new Set<string>()
  let depth = 0
  for (let a = 1; a <= params.acts; a++) {
    const stage = route?.[a - 1] ?? null
    // with our own looks there is enough to use each once before any twice
    const unseen = looks.some((t) => 'look' in t) ? looks.filter((t) => !acts.some((x) => x.theme === t)) : []
    const themes = unseen.length > 0 ? unseen : looks.filter((t) => t.id !== lastTheme || looks.length === 1)
    const drawnTheme = pick(rand, themes)
    const theme = stage !== null ? BUILT_THEMES.find((t) => t.id === stage.look)! : drawnTheme
    lastTheme = theme.id
    const freeNames = theme.actNames.filter((n) => !usedNames.has(n))
    const drawnName = pick(rand, freeNames.length > 0 ? freeNames : theme.actNames)
    const name = stage?.name ?? drawnName
    usedNames.add(name)
    // a stronger start is never sent back to weaker tiers
    const tier = stage !== null ? TIERS[Math.max(TIERS.indexOf(stage.tier), TIERS.indexOf(firstTier))] : tierForAct(a, params.acts, firstTier)
    const drawnRace = drawRace(rand, ownRaces, tier, params.races)
    const race = stage?.race ?? drawnRace

    const sizes: RoomSize[] = 'look' in theme ? ['small', 'medium', 'large'] : themeSizes(theme)
    const floors: FloorPlan[] = []
    const used = new Set<string>()
    for (let i = 0; i < params.floorsPerAct; i++) {
      depth++
      const size = sizeForPosition(i, params.floorsPerAct, sizes)
      let ground: FloorGround
      if ('look' in theme) {
        // from seeds of its own
        const own = (n: number): number => (seed ^ Math.imul(2 * depth + n, 0x5bd1e995)) >>> 1
        ground = { kind: 'built', look: theme.look, layout: planFloorLayout(theme.look.shape, size, own(0), theme.look.secrets), dressSeed: own(1) }
      } else {
        // no room twice in an act while there are others of the size
        const rooms = themeRooms(theme, size)
        const fresh = rooms.filter((r) => !used.has(r))
        const room = pick(rand, fresh.length > 0 ? fresh : rooms)
        used.add(room)
        ground = { kind: 'room', theme, room, exit: pick(rand, roomExits(room)) }
      }
      const lastOfAct = i === params.floorsPerAct - 1
      const isCheckpoint = (depth > 1 && (depth - 1) % params.checkpointEvery === 0) || (params.checkpointBeforeBoss && lastOfAct && depth > 1)
      floors.push({
        depth,
        index: i + 1,
        act: a,
        path: `${dir}/act${a}_floor${i + 1}.lvl`,
        size,
        ground,
        checkpoint: isCheckpoint ? `${id}_cp${depth}` : null
      })
    }
    acts.push({
      number: a,
      name,
      theme,
      tier,
      race,
      boss: ladder[a - 1],
      companions: [],
      invaders: null,
      mixed: [],
      floors,
      arena: `${dir}/act${a}_boss.lvl`,
      reachedFlag: `${id}_act${a}_reached`,
      clearedFlag: a === params.acts ? `${id}_victory` : `${id}_act${a}_cleared`,
      quests: { reach: `${id}_mq_act${a}`, boss: `${id}_mq_act${a}_boss`, tier: `${id}_tier_act${a}` },
      story: stage,
      zone: null,
      town: null
    })
  }

  // --- drawn last, so older draws keep their place ---------------------------------------
  const kind: StartKind = params.start !== 'random' ? params.start : route !== null ? 'escape' : pick(rand, START_KINDS)
  let start: StartPlan = { kind, biome: kind === 'beach' ? 'coast' : kind === 'desert' ? 'desert' : null, escape: null }
  if (kind === 'escape') {
    const prison = floorTheme('prison')!
    const size = themeSizes(prison)[0]
    const room = pick(rand, themeRooms(prison, size))
    const exit = pick(rand, roomExits(room))
    start = { kind, biome: pick(rand, ESCAPE_BIOMES), escape: { room, size, exit, surface: `${dir}/start_surface.lvl` } }
  }
  if (params.actZones) {
    const grounds = allowed(BIOME_IDS, params.biomes)
    let prev: BiomeId | null = start.biome
    for (const act of acts) {
      const drawn = pick(rand, grounds.filter((b) => b !== prev || grounds.length === 1))
      const biome = act.story?.biome ?? drawn
      act.zone = { path: `${dir}/act${act.number}_outside.lvl`, biome }
      prev = biome
    }
  }
  if (params.mixedEnemies) {
    const own = new Rand((seed ^ 0x71374491) >>> 1)
    for (const act of acts) {
      // a race the official route sends above its tier brings nobody that strong along
      const company = RACE_COMPANY[act.race].filter((r) => racesForTier(act.tier).includes(r))
      const free = [...allowed(company, params.races)]
      for (let n = 1 + own.nextInt(2); n > 0 && free.length > 0; n--) act.mixed.push(free.splice(own.nextInt(free.length), 1)[0])
    }
  }
  const zoneSeed = rand.nextInt(2 ** 31 - 1)
  const folkSeed = rand.nextInt(2 ** 31 - 1)
  const keeperBody = bodies.find((b) => b !== giverBody) ?? giverBody
  const folk = planTownsfolk(folkSeed, { id, townName, giverName, acts, takenBodies: [giverBody, keeperBody] }, params.sideQuests, (r) => HW2_ENEMY_RACES[r].units)
  const town = wantedTown === 'random' ? pick(rand, STOCK_TOWN_IDS) : wantedTown
  if (params.hub === 'acts') {
    const names = TOWN_NAMES.filter((n) => n !== townName)
    for (const act of acts.slice(1)) {
      const name = names.splice(rand.nextInt(names.length), 1)[0]
      act.town = { path: `${dir}/act${act.number}_town.lvl`, name, reachedFlag: `${id}_act${act.number}_town_reached`, waystone: `${id}_waystone_act${act.number}` }
    }
  }

  const bosses = params.totalWar ? Math.max(WAR_BOSSES, params.bossesPerArena) : params.bossesPerArena
  if (bosses > 1) for (const act of acts) act.companions = drawCompanions(rand, act.boss, bosses - 1, params.bosses)
  let roadInvaders: string | null = null
  if (params.totalWar) {
    const rival = (race: string, tier: Tier): string => drawRace(rand, ownRaces, tier, params.races, (r) => atWar(r, race))
    roadInvaders = rival(roadRace, roadTier)
    for (const act of acts) act.invaders = rival(act.race, act.tier)
  }

  return {
    id,
    seed,
    townName,
    giverName,
    hw2Route: route !== null,
    giverBody,
    keeperBody,
    roadRace,
    roadInvaders,
    acts,
    paths: { start: `${dir}/start.lvl`, town: `${dir}/town.lvl` },
    quests: { town: `${id}_mq_town`, kit: `${id}_start_kit` },
    flags: { townReached: `${id}_town_reached`, victory: `${id}_victory`, startKit: `${id}_start_kit_given` },
    waystone: `${id}_waystone`,
    freshFloors: params.freshFloors,
    start,
    zoneSeed,
    folk,
    town
  }
}

export interface Link {
  level: string
  startId: string
  resetLevel: boolean
}

/**
 * A floor's exits: up to the floor above (from an act's first floor, its
 * outdoor zone, or the town), down to the next floor (or the act's arena).
 */
export function floorLinks(plan: CampaignPlan, act: ActPlan, i: number): { up: Link; down: Link } {
  const up: Link =
    i > 0
      ? { level: act.floors[i - 1].path, startId: START_FROM_BELOW, resetLevel: false }
      : act.zone !== null
        ? { level: act.zone.path, startId: ZONE_FROM_BELOW, resetLevel: false }
        : { level: actTownPath(plan, act), startId: FROM_ACT, resetLevel: false }
  const down: Link =
    i === act.floors.length - 1
      ? { level: act.arena, startId: FROM_ACT_FLOOR, resetLevel: true }
      : { level: act.floors[i + 1].path, startId: START_FROM_ABOVE, resetLevel: plan.freshFloors }
  return { up, down }
}

/** Where an act's arena leads onward: into the next act, or nowhere after the final boss. */
export function onwardFrom(plan: CampaignPlan, act: ActPlan): Link | null {
  const next = plan.acts[act.number]
  return next === undefined ? null : actEntrance(plan, next)
}

/** The town an act belongs to: its own (hub model B), else the main town. */
export function actTownPath(plan: CampaignPlan, act: ActPlan): string {
  return act.town?.path ?? plan.paths.town
}

/** The way into an act: its own town if it has one (never reset), else straight down. */
export function actEntrance(plan: CampaignPlan, act: ActPlan): Link {
  return act.town !== null ? { level: act.town.path, startId: FROM_START, resetLevel: false } : actDescent(plan, act)
}

/** The way down from an act's town: its outdoor zone, else its first floor. Going down, so fresh when floors are. */
export function actDescent(plan: CampaignPlan, act: ActPlan): Link {
  return act.zone !== null
    ? { level: act.zone.path, startId: ZONE_FROM_ABOVE, resetLevel: plan.freshFloors }
    : { level: act.floors[0].path, startId: START_FROM_ABOVE, resetLevel: plan.freshFloors }
}

/**
 * The Run flag that opens the way from town into an act: act 1's own arrival
 * (its hole is always open), and from act 2 on the kill of the boss before it.
 * Not the act's own arrival: a party that goes home from the arena before
 * stepping into the next act would have to fight that boss again.
 */
export function openedFlag(plan: CampaignPlan, act: ActPlan): string {
  return act.number === 1 ? act.reachedFlag : plan.acts[act.number - 2].clearedFlag
}
