import { CHOICES } from './choices'
import { DEFAULT_PARAMETERS, ENDGAME_START } from './parameters'
import type { CampaignParameters } from './parameters'

/**
 * Ready-made option sets for the app and `--preset`. One replaces every option;
 * the seed stays the user's. `DEFAULT_PARAMETERS` is not the first of them on
 * purpose: it is what an option left out of a `parameters.txt` or a command
 * means, so changing it would change old files. The app starts on
 * `DEFAULT_PRESET`.
 */

/** a clean run starts at the bottom; a scenario drops strong characters into a world already in trouble */
export type PresetGroup = 'clean' | 'hw2' | 'midgame' | 'endgame'

/** In the order of the app's dialog, which opens with the first one unfolded. */
export const PRESET_GROUPS: ReadonlyArray<{ id: PresetGroup; label: string }> = [
  { id: 'hw2', label: 'The HW2 story, without the backtracking' },
  { id: 'clean', label: 'Clean runs: from level 1 up' },
  { id: 'midgame', label: 'Mid-game scenarios' },
  { id: 'endgame', label: 'End-game scenarios' }
]

export interface Preset {
  id: string
  group: PresetGroup
  label: string
  /** what to expect, for the player */
  description: string
  params: CampaignParameters
}

/** What the first full run with friends played (hw2cg_194, "perfect balance"): don't change its numbers without asking. */
const LONG_ROAD: Partial<CampaignParameters> = {
  acts: 4,
  floorsPerAct: 3,
  checkpointEvery: 2,
  zoneSize: 'medium',
  sideQuests: 'some',
  questShops: true,
  trainer: true,
  lootAmount: 'high',
  xpMultiplier: 6,
  victorySlides: true
}

/**
 * The official campaign's nine dungeons and bosses in order (catalog/hw2Route.ts), from level 1.
 * XP: counting packs and the enemies' own XP, nine acts hold about 2.8 times (3 floors each), 2.1 times
 * (2 floors) or 1.4 times (1 floor) what The Long Road does, so ×4 and ×6 here end a little above its ×6.
 */
const HW2_STORY: Partial<CampaignParameters> = { ...LONG_ROAD, route: 'hw2', acts: 9, start: 'escape', town: 'haarts' }

const preset = (group: PresetGroup, id: string, label: string, description: string, params: Partial<CampaignParameters>): Preset => ({
  id,
  group,
  label,
  description,
  params: { ...DEFAULT_PARAMETERS, name: label, ...params }
})

export const PRESETS: readonly Preset[] = [
  preset('clean', 'long-road', 'The Long Road', 'The default. 4 acts of 3 floors from level 1, XP ×6, with jobs, shops and a trainer. About 3 hours with friends.', LONG_ROAD),
  preset('clean', 'hard-road', 'The Hard Road', 'The Long Road with tougher enemies and bosses (health ×1.5), and more of them (×1.5).', { ...LONG_ROAD, enemyHealth: 1.5, enemyCount: 1.5 }),
  preset('clean', 'winding-road', 'The Winding Road', 'The Long Road through the new floors: crypts, sewers, castles, a pyramid, a maze and more, a new layout every time.', { ...LONG_ROAD, themes: CHOICES.themes.filter((c) => c.extra).map((c) => c.id) }),
  preset('hw2', 'hw2-story', 'HW2 Story', "The official campaign's nine dungeons and bosses in order, with no overworld and no walking back. 9 acts of 3 floors at the game's normal XP: slow leveling, tough at first. Around 7 hours.", { ...HW2_STORY, xpMultiplier: 1 }),
  preset('hw2', 'hw2-story-boosted', 'HW2 Story, Boosted', 'The same story with faster leveling (XP ×4) and fewer floors: 9 acts of 2. Around 5 hours.', { ...HW2_STORY, floorsPerAct: 2, xpMultiplier: 4 }),
  preset('hw2', 'hw2-story-short', 'HW2 Story, Short', 'The same story at its shortest: 9 acts of 1 floor, small zones, XP ×6. Every boss, in around 3 hours.', { ...HW2_STORY, floorsPerAct: 1, zoneSize: 'small', xpMultiplier: 6 }),
  preset('midgame', 'lords-of-the-sands', 'Lords of the Sands', 'Big open zones, a new town for every act, and two bosses per arena. 3 acts of 2 floors, starting at level 8, adept, against the thieves of the desert and what else lives there.', {
    acts: 3,
    floorsPerAct: 2,
    checkpointEvery: 2,
    start: 'desert',
    town: 'aventurine',
    hub: 'acts',
    zoneSize: 'large',
    bossesPerArena: 2,
    sideQuests: 'some',
    questShops: true,
    trainer: true,
    lootAmount: 'high',
    xpMultiplier: 8,
    startLevel: 8,
    startTier: 'adept',
    startGold: 3000,
    startGear: 'uncommon',
    // only the adept tier is narrowed: a tier with no race on the list draws from all of its own
    races: ['thief'],
    mixedEnemies: true,
    bosses: ['barrington', 'shock_widow', 'dace', 'malgar', 'blight'],
    victorySlides: true
  }),
  preset('endgame', 'town-on-fire', 'Town on Fire', 'You are level 50, exiled and locked up with nothing. Break out, come home to a burning town, find your epic gear, and hold the town. Total war, master enemies with health ×1.5, three bosses per arena. 4 acts of 2 floors.', {
    ...ENDGAME_START,
    exile: true,
    acts: 4,
    floorsPerAct: 2,
    checkpointEvery: 2,
    start: 'escape',
    town: 'scalem',
    totalWar: true,
    burningTown: true,
    sideQuests: 'some',
    questShops: true,
    trainer: true,
    lootAmount: 'high',
    enemyHealth: 1.5,
    bosses: ['dace', 'malgar', 'judge', 'blight', 'archibald', 'doombringer'],
    victorySlides: true
  }),
  preset('endgame', 'boss-rush', 'Boss Rush', 'Start maxed: level 50 with epic gear. 4 short acts, two bosses in every arena.', {
    ...ENDGAME_START,
    acts: 4,
    floorsPerAct: 1,
    checkpointEvery: 1,
    actZones: false,
    sideQuests: 'none',
    trainer: true,
    lootAmount: 'high',
    bossesPerArena: 2
  }),
  preset('clean', 'short-trip', 'Short Trip', 'One evening: 2 acts of 2 floors, with faster leveling (XP ×10).', {
    ...LONG_ROAD,
    acts: 2,
    floorsPerAct: 2,
    zoneSize: 'small',
    xpMultiplier: 10
  }),
  preset('clean', 'bare-bones', 'Bare Bones', "Every option at the generator's own starting value: normal XP and loot, no extras. Slow leveling.", {})
]

export const DEFAULT_PRESET = PRESETS[0]

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id)
}
