import { STOCK_TOWN_IDS } from '../catalog/stockTowns'
import { TIERS } from '../catalog/themes'
import type { Tier } from '../catalog/themes'
import { DEFAULT_MAX_PLAYERS } from '../hw2/scenario'
import { CHOICES, LIST_OPTIONS } from './choices'

/**
 * What a user can set. The full option sheet (DESIGN.md) grows milestone by
 * milestone; `validateParameters` is the single gate (CLAUDE.md invariant 3:
 * bad parameters return `{ok:false, errors}`, never a crash).
 */
export interface CampaignParameters {
  /** shown in the scenario list */
  name: string
  /** `<players max>`; 8 by default (L1) */
  maxPlayers: number
  /** force PERSISTENT_CHARS: characters carry over between saves of this build of the campaign only (M1, P8) */
  persistentCharacters: boolean
  /**
   * what the acts are: `random`, drawn from the seed, or `hw2`, the dungeons and bosses of the official
   * campaign in order (catalog/hw2Route.ts); then `themes`, `races`, `biomes` and `bosses` have no say
   * in the acts, and a `random` start and town are the prison and Haart's Landing
   */
  route: Route
  /** acts; tiers rise apprentice → master across them, and the last act's boss is the final boss */
  acts: number
  /** dungeon floors in each act before its boss arena */
  floorsPerAct: number
  /** a waystone checkpoint every N floors along the whole descent (DESIGN.md, Checkpoint spacing) */
  checkpointEvery: number
  /** also make the floor before each boss arena a checkpoint (gentler) */
  checkpointBeforeBoss: boolean
  /** going down enters a floor fresh (ResetLevel): enemies and loot come back (C1–C3) */
  freshFloors: boolean
  /** act looks to draw from (FLOOR_THEMES and BUILT_THEMES ids), none twice in a row when there are more; empty = the three stock ones */
  themes: string[]
  /** outdoor biomes the act zones draw from, likewise; empty = all */
  biomes: string[]
  /** enemy races to draw from; a tier with none of them uses all of its own; empty = all */
  races: string[]
  /** act bosses to spread over the acts, weakest first and the strongest last; empty = all */
  bosses: string[]
  /** how many of a floor's reward and secret spots hold something (`LOOT_CHANCE`); an act's last floor always fills them */
  lootAmount: LootAmount
  /** the light in towns and on the start road: `cosmetic` follows the game's clock, `off` is always day. Nothing depends on it. */
  dayNight: DayNight
  /** testing aids for playtests: a statue in each boss arena that kills the boss. Off for real campaigns. */
  debugTools: boolean
  /**
   * tier-ups along the way: reaching the town raises every character to act 1's tier, each
   * act boss to the next act's, and a character created inside an act (a late joiner) to that
   * act's. `GiveTier` only ever raises, so a stronger start is never lowered.
   */
  tierUps: boolean
  /**
   * Kill XP ×N: an install-time patch of the user's `scripts/Data/Player.as` `XPScale` (P5); 1 = no patch.
   * The patch never reaches quest XP, so the generator scales its own quest XP rewards by the same factor.
   */
  xpMultiplier: number
  /** health of every enemy and boss ×N, on top of the game's own scaling by players and difficulty: an install-time patch of `Misc.as` */
  enemyHealth: number
  /** enemies per pack ×N, outdoors and on the floors: an install-time patch of `PlaceEnemies.as`; bosses and raids are as many as ever */
  enemyCount: number
  /** level every new character is raised to, once, when it is created (the start kit) */
  startLevel: number
  /** tier every new character is raised to, once, when it is created (the start kit) */
  startTier: Tier
  /** gold every new character is given, once, when it is created (the start kit) */
  startGold: number
  /**
   * a set of gear at the start tier, once, when a character is created (the start kit):
   * `none`, or the quality of every piece. One per slot, two accessories; it lands in the
   * inventory, rolled for the character's class (`GiveEquipment.as`)
   */
  startGear: StartGear
  /**
   * the start gear and gold are hidden in the town instead of given at creation (exile.ts): the
   * party starts with nothing, against adept enemies at most until it gets there
   */
  exile: boolean
  /**
   * enemy tier of the road and act 1, the acts climbing from it to master: `start` follows
   * `startTier` (a master start meets master enemies), or a tier of its own
   */
  firstActTier: 'start' | Tier
  /**
   * how the campaign opens (DESIGN.md, Start zones): `road` (a walled road into town),
   * `beach` (shipwrecked on a coast), `escape` (a prison floor, then the surface),
   * `desert`, or `random` (one of them, from the seed)
   */
  start: StartChoice
  /** an outdoor zone before each act's first floor: down the town's hole, out of a cave mouth, along a trail, into the act */
  actZones: boolean
  /**
   * optional jobs from the townsfolk: `none` (they only chat), `few` (one per act) or
   * `some` (up to three per act, one of each kind: kill, hunt, find)
   */
  sideQuests: SideQuestDensity
  /** size of every outdoor zone (starts and act zones): bigger ones have side trails to plateaus, camps, shrines and clearings */
  zoneSize: ZoneSize
  /** open land before each act, where the party looks for the way down itself (outdoor/open.ts); needs `actZones` */
  openWorld: boolean
  /** what the town looks like: one of the official towns (scenery from the user's own install), `random` (one of them), or our plain `square` */
  town: TownChoice
  /**
   * how the acts are tied together (DESIGN.md, Hub models): `single`, one town with a waystone to every
   * open act, or `acts`, a small town of its own at the start of each act after the first
   */
  hub: HubModel
  /** a trainer in town: a higher tier early, or the skills back, for gold (townServices.ts) */
  trainer: boolean
  /** the townsfolk open shops of their own once a job of theirs is done; needs side quests */
  questShops: boolean
  /** bosses in each act's arena, side by side: more is for strong starts */
  bossesPerArena: number
  /**
   * total war (levels/war.ts): a rival race drops into the packs, the kingdom's soldiers fight on the
   * party's side, and every arena holds at least three bosses, who also fight each other
   */
  totalWar: boolean
  /** mixed enemies (levels/mixed.ts): one or two other races of its tier among each act's packs */
  mixedEnemies: boolean
  /** the war reaches the town (levels/siege.ts): burning houses under a fixed dusk, and a raid out of the hole per act */
  burningTown: boolean
  /** a few story slides before the victory window (hw2/victoryPopup.ts) */
  victorySlides: boolean
}

export const LOOT_AMOUNTS = ['low', 'normal', 'high'] as const
export type LootAmount = (typeof LOOT_AMOUNTS)[number]
/** chance that a reward or secret spot fires; `normal` is the stock levels' */
export const LOOT_CHANCE: Readonly<Record<LootAmount, number>> = { low: 0.4, normal: 0.75, high: 1 }

export const DAY_NIGHT = ['cosmetic', 'off'] as const
export type DayNight = (typeof DAY_NIGHT)[number]

export const ROUTES = ['random', 'hw2'] as const
export type Route = (typeof ROUTES)[number]

export const HUB_MODELS = ['single', 'acts'] as const
export type HubModel = (typeof HUB_MODELS)[number]

/**
 * The official towns are made from the user's own official campaign at install time, and `random` draws from
 * them. `square`, our own hedged plaza, needs no game files; it is a fallback that is never drawn (play note, hw2cg_206).
 */
export const TOWN_CHOICES = ['square', ...STOCK_TOWN_IDS, 'random'] as const
export type TownChoice = (typeof TOWN_CHOICES)[number]

/** outdoor zone sizes: `small` is the original; the others add ground, side trails, sites and packs */
export const ZONE_SIZE_IDS = ['small', 'medium', 'large'] as const
export type ZoneSize = (typeof ZONE_SIZE_IDS)[number]

export const SIDE_QUEST_DENSITIES = ['none', 'few', 'some'] as const
export type SideQuestDensity = (typeof SIDE_QUEST_DENSITIES)[number]

export const START_KINDS = ['road', 'beach', 'escape', 'desert'] as const
export type StartKind = (typeof START_KINDS)[number]
export type StartChoice = StartKind | 'random'

export const DEFAULT_PARAMETERS: CampaignParameters = {
  name: 'Hammerwatch 2 Campaign',
  maxPlayers: DEFAULT_MAX_PLAYERS,
  persistentCharacters: true,
  route: 'random',
  acts: 4,
  floorsPerAct: 3,
  checkpointEvery: 3,
  checkpointBeforeBoss: false,
  freshFloors: true,
  themes: [],
  biomes: [],
  races: [],
  bosses: [],
  lootAmount: 'normal',
  dayNight: 'cosmetic',
  debugTools: false,
  tierUps: true,
  xpMultiplier: 1,
  enemyHealth: 1,
  enemyCount: 1,
  startLevel: 1,
  startTier: 'apprentice',
  startGold: 0,
  startGear: 'none',
  exile: false,
  firstActTier: 'start',
  start: 'random',
  actZones: true,
  sideQuests: 'few',
  zoneSize: 'small',
  openWorld: false,
  town: 'random',
  hub: 'single',
  trainer: false,
  questShops: false,
  bossesPerArena: 1,
  totalWar: false,
  mixedEnemies: false,
  burningTown: false,
  victorySlides: false
}

/** The "Endgame start" preset (DESIGN.md): start maxed, go shopping, then straight for the final boss. */
export const ENDGAME_START: Pick<CampaignParameters, 'startLevel' | 'startTier' | 'startGold' | 'startGear'> = {
  startLevel: 50,
  startTier: 'master',
  startGold: 100_000,
  startGear: 'epic'
}

/** `Item::ParseQuality` names (Item.as), weakest first */
export const GEAR_QUALITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
export type StartGear = 'none' | (typeof GEAR_QUALITIES)[number]

export const LIMITS = {
  maxPlayers: [1, 16],
  acts: [1, 9],
  floorsPerAct: [1, 5],
  checkpointEvery: [1, 6],
  bossesPerArena: [1, 4],
  startLevel: [1, 50],
  startGold: [0, 1_000_000]
} as const

/**
 * The multipliers' ranges (DESIGN.md), in steps of 0.01 so the patched literals are exact. Never fewer
 * enemies than stock, which the kill jobs count on; the upper end is for the frame rate.
 */
export const MULTIPLIER_RANGES = { xpMultiplier: [0.5, 20], enemyHealth: [0.5, 5], enemyCount: [1, 3] } as const
export type MultiplierOption = keyof typeof MULTIPLIER_RANGES

export type ValidationResult = { ok: true } | { ok: false; errors: string[] }

export function validateParameters(p: CampaignParameters): ValidationResult {
  const errors: string[] = []
  const intIn = (name: keyof typeof LIMITS, v: number): void => {
    const [lo, hi] = LIMITS[name]
    if (!Number.isInteger(v) || v < lo || v > hi) errors.push(`${name} must be a whole number from ${lo} to ${hi} (got ${v})`)
  }
  const bool = (name: keyof CampaignParameters): void => {
    if (typeof p[name] !== 'boolean') errors.push(`${name} must be true or false`)
  }
  if (typeof p.name !== 'string' || p.name.trim() === '') errors.push('name must not be empty')
  intIn('maxPlayers', p.maxPlayers)
  intIn('acts', p.acts)
  intIn('floorsPerAct', p.floorsPerAct)
  intIn('checkpointEvery', p.checkpointEvery)
  intIn('bossesPerArena', p.bossesPerArena)
  for (const b of ['persistentCharacters', 'checkpointBeforeBoss', 'freshFloors', 'debugTools', 'tierUps', 'actZones', 'openWorld', 'trainer', 'questShops', 'totalWar', 'mixedEnemies', 'burningTown', 'victorySlides', 'exile'] as const) bool(b)
  for (const list of LIST_OPTIONS) {
    const ids = CHOICES[list].map((c) => c.id)
    const got: unknown = p[list]
    if (!Array.isArray(got) || new Set(got).size !== got.length || got.some((x) => !ids.includes(x))) {
      errors.push(`${list} must be a list of different names from ${ids.join(', ')}, or empty for ${CHOICES[list].some((c) => c.extra) ? 'the usual ones' : 'all'} (got "${String(got)}")`)
    }
  }
  if (!(LOOT_AMOUNTS as readonly string[]).includes(p.lootAmount)) errors.push(`lootAmount must be one of ${LOOT_AMOUNTS.join(', ')} (got "${p.lootAmount}")`)
  if (!(DAY_NIGHT as readonly string[]).includes(p.dayNight)) errors.push(`dayNight must be one of ${DAY_NIGHT.join(', ')} (got "${p.dayNight}")`)
  for (const key of Object.keys(MULTIPLIER_RANGES) as MultiplierOption[]) {
    const [lo, hi] = MULTIPLIER_RANGES[key]
    const x = p[key]
    if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi || Math.abs(x * 100 - Math.round(x * 100)) > 1e-6) {
      errors.push(`${key} must be a number from ${lo} to ${hi}, in steps of 0.01 (got ${x})`)
    }
  }
  intIn('startLevel', p.startLevel)
  if (!(TIERS as readonly string[]).includes(p.startTier)) errors.push(`startTier must be one of ${TIERS.join(', ')} (got "${p.startTier}")`)
  intIn('startGold', p.startGold)
  if (p.startGear !== 'none' && !(GEAR_QUALITIES as readonly string[]).includes(p.startGear)) {
    errors.push(`startGear must be none or one of ${GEAR_QUALITIES.join(', ')} (got "${p.startGear}")`)
  }
  if (p.firstActTier !== 'start' && !(TIERS as readonly string[]).includes(p.firstActTier)) {
    errors.push(`firstActTier must be start or one of ${TIERS.join(', ')} (got "${p.firstActTier}")`)
  }
  if (p.start !== 'random' && !(START_KINDS as readonly string[]).includes(p.start)) {
    errors.push(`start must be random or one of ${START_KINDS.join(', ')} (got "${p.start}")`)
  }
  if (!(SIDE_QUEST_DENSITIES as readonly string[]).includes(p.sideQuests)) {
    errors.push(`sideQuests must be one of ${SIDE_QUEST_DENSITIES.join(', ')} (got "${p.sideQuests}")`)
  }
  if (!(ZONE_SIZE_IDS as readonly string[]).includes(p.zoneSize)) errors.push(`zoneSize must be one of ${ZONE_SIZE_IDS.join(', ')} (got "${p.zoneSize}")`)
  if (!(TOWN_CHOICES as readonly string[]).includes(p.town)) errors.push(`town must be one of ${TOWN_CHOICES.join(', ')} (got "${p.town}")`)
  if (!(ROUTES as readonly string[]).includes(p.route)) errors.push(`route must be one of ${ROUTES.join(', ')} (got "${p.route}")`)
  if (!(HUB_MODELS as readonly string[]).includes(p.hub)) errors.push(`hub must be one of ${HUB_MODELS.join(', ')} (got "${p.hub}")`)
  if (p.questShops === true && p.sideQuests === 'none') errors.push('questShops needs side quests: the shops open by doing them')
  return errors.length === 0 ? { ok: true } : { ok: false, errors }
}
