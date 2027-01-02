import type { CampaignParameters } from './config/parameters'
import { TIERS } from './catalog/themes'
import type { Tier } from './catalog/themes'

/**
 * The exile (option `exile`, DESIGN.md): the start gear and gold are not given
 * at creation. They were hidden in the town, in up to three caches the party
 * has to find first. Level and tier still come with the character.
 *
 * Each cache is a hidden quest like the start kit: its rewards sit behind a
 * repeat-reward flag, a character flag, so everybody in the party gets a set
 * of their own, once. `levels/stash.ts` builds the caches and the triggers.
 */
export interface GearCache {
  questId: string
  /** Run flag: the party has found it */
  foundFlag: string
  /** character flag: this character has been given what is in it */
  givenFlag: string
  /** what lies there */
  unit: string
  /** for the quest log and the announcement: "Your weapons" */
  name: string
  /** `Equipment::ParseItemSlot` names */
  slots: readonly string[]
  gold: number
}

/** the quest that counts the caches, and the Run flag for all of them */
export const gearQuest = (id: string): string => `${id}_mq_gear`
export const gearFoundFlag = (id: string): string => `${id}_gear_found`

/** With nothing to hide the option does nothing. */
export function isExile(params: Pick<CampaignParameters, 'exile' | 'startGear' | 'startGold'>): boolean {
  return params.exile && (params.startGear !== 'none' || params.startGold > 0)
}

/** Nobody in the cells has anything to fight master enemies with: until the gear is back, adept at most. */
export function exileTier(tier: Tier): Tier {
  return TIERS[Math.min(TIERS.indexOf(tier), TIERS.indexOf('adept'))]
}

export function gearCaches(id: string, params: Pick<CampaignParameters, 'exile' | 'startGear' | 'startGold'>): GearCache[] {
  if (!isExile(params)) return []
  const gear = params.startGear !== 'none'
  const all: Array<Pick<GearCache, 'unit' | 'name' | 'slots' | 'gold'>> = [
    { unit: 'doodads/generic/deco/blacksmith_sword.unit', name: 'Your weapons', slots: ['main', 'offhand'], gold: 0 },
    { unit: 'doodads/generic/deco/blacksmith_helmet.unit', name: 'Your armor', slots: ['head', 'chest', 'hands', 'feet'], gold: 0 },
    { unit: 'doodads/generic/deco/flour_sack.unit', name: gear && params.startGold > 0 ? 'Your gold and trinkets' : gear ? 'Your trinkets' : 'Your gold', slots: gear ? ['accessory', 'accessory'] : [], gold: params.startGold }
  ]
  return all
    .filter((c) => (gear && c.slots.length > 0) || c.gold > 0)
    .map((c, i) => ({ ...c, questId: `${id}_gear${i + 1}`, foundFlag: `${id}_gear${i + 1}_found`, givenFlag: `${id}_gear${i + 1}_given` }))
}
