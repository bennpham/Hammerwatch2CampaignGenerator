import type { BiomeId } from '../outdoor/biomes'
import type { Tier } from './themes'

/**
 * The route of the official campaign (option `route: 'hw2'`, DESIGN.md): its
 * dungeons, each with its own boss, look and enemies, as a straight chain of
 * acts. No overworld, keys, pilots or opening hours, and the words are ours.
 *
 * Read from the official levels (docs/REFERENCE-CAMPAIGNS.md): which boss lies
 * below which dungeon (`_boss_*.lvl` and its exits), and the race its floors
 * place. The order follows the tiers of its regions and the main quests; where
 * the official game leaves the order open (the Shock Widow, and the last three)
 * it is ours: the dragon, then Archibald on the castle's ground floor, then
 * Blight at its bottom.
 */
export interface RouteStage {
  /** ≤ 30 characters: an announcement title */
  name: string
  boss: string
  /** a `floorLooks.ts` id */
  look: string
  race: string
  tier: Tier
  biome: BiomeId
  /** the king, sending the party there; also the quest's text. Doesn't lean on another stage: a shorter campaign leaves some out */
  brief: string
  /** what the party finds when the boss falls (≤ 50 characters) */
  found: string
}

export const HW2_ROUTE: readonly RouteStage[] = [
  {
    name: 'The Pirate Hideout',
    boss: 'sinkage',
    look: 'hideout',
    race: 'pirate',
    tier: 'apprentice',
    biome: 'coast',
    brief: "Commodore Sinkage's pirates hold this coast, and no ship leaves while they do. Their hideout lies in the cliffs. Break them.",
    found: 'The pirates had orders, sealed in Superbia.'
  },
  {
    name: "The Thieves' Tower",
    boss: 'barrington',
    look: 'thieves_tower',
    race: 'thief',
    tier: 'adept',
    biome: 'woods',
    brief: 'Everything our friends send us is stolen on the way. The trail ends at the tower of Barrington, the master of the thieves.',
    found: 'The thieves were paid in the crown\'s own gold.'
  },
  {
    name: 'The Restless Crypt',
    boss: 'dace',
    look: 'crypt',
    race: 'horde',
    tier: 'adept',
    biome: 'highlands',
    brief: "The dead of Fallowfields don't stay in their graves. Dace Arden wakes them, deep in the old crypt.",
    found: 'The dead were raised to fill an army.'
  },
  {
    name: 'The Cursed Maze',
    boss: 'malgar',
    look: 'maze',
    race: 'horde',
    tier: 'expert',
    biome: 'woods',
    brief: 'A maze grew over the old ruins, and nobody who went in came out. Malgar waits in the middle of it.',
    found: "Malgar's letters name his master: Blight."
  },
  {
    name: 'The Spider Cavern',
    boss: 'shock_widow',
    look: 'spider_nest',
    race: 'spider',
    tier: 'expert',
    biome: 'coast',
    brief: "I sent scouts through the old cavern, and they never came back. Something huge spins in the dark down there.",
    found: "You find the scouts' map of Blackbarrow."
  },
  {
    name: 'The Blackbarrow Hollows',
    boss: 'judge',
    look: 'troll_mine',
    race: 'troll',
    tier: 'expert',
    biome: 'snow',
    brief: 'Trolls dig below Blackbarrow, for the Judge Supreme. He passes sentence on everyone who comes near. End his court.',
    found: "The Judge's last order: guard the dragon."
  },
  {
    name: 'The Obsidian Spire',
    boss: 'doombringer',
    look: 'spire',
    race: 'archon',
    tier: 'master',
    biome: 'highlands',
    brief: 'The dragon has its lair in the black spire. No army can march on my castle while the Doombringer flies.',
    found: 'The sky is clear. The road to Superbia is open.'
  },
  {
    name: 'Castle Superbia',
    boss: 'archibald',
    look: 'castle',
    race: 'empire',
    tier: 'master',
    biome: 'woods',
    brief: 'My brother Archibald sits on my throne, with a legion of his own around him. Break the legion, and he will yield.',
    found: 'Archibald yields. His master sits below.'
  },
  {
    name: 'The Depths of Superbia',
    boss: 'blight',
    look: 'corrupted_castle',
    race: 'rotten',
    tier: 'master',
    biome: 'highlands',
    brief: 'Blight the Horrible is behind all of it, and he rots my castle from below. Go down there and end it.',
    found: 'It is over.'
  }
]

/** Who waits in the town, and what the start and the town are called on this route; the town's name goes with its look, when it is a town of the official game. */
export const ROUTE_GIVER = { name: 'King Roland', body: 'roland' } as const
export const ROUTE_TOWN_NAMES: Readonly<Record<string, string>> = { haarts: "Haart's Landing", scalem: 'Scalem', aventurine: 'Aventurine' }
export const ROUTE_OPENING = 'King Roland has lost his throne, and everyone who stood by him sits in a cell. So do you. Today you break out.'

/** N stages, in order, spread over the route: the first and the last are always in it (with one act, the last). */
export function routeStages(acts: number): RouteStage[] {
  if (acts === 1) return [HW2_ROUTE[HW2_ROUTE.length - 1]]
  return Array.from({ length: acts }, (_, i) => HW2_ROUTE[Math.round((i * (HW2_ROUTE.length - 1)) / (acts - 1))])
}
