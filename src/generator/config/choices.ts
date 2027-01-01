import { BOSSES } from '../catalog/bosses'
import { BUILT_THEMES, FLOOR_THEMES, TIERS, racesForTier } from '../catalog/themes'
import { BIOMES, BIOME_IDS } from '../outdoor/biomes'

/** One thing a list option (`themes`, `biomes`, `races`, `bosses`) can hold. */
export interface Choice {
  id: string
  label: string
  /** only used when the list names it: new, and not played yet */
  extra?: true
}

/** The options that are lists: which of the game's things a campaign may use. An empty list means all but the extra ones. */
export const LIST_OPTIONS = ['themes', 'biomes', 'races', 'bosses'] as const
export type ListOption = (typeof LIST_OPTIONS)[number]

const words = (id: string): string => id.replace(/_/g, ' ')

export const CHOICES: Readonly<Record<ListOption, readonly Choice[]>> = {
  themes: [...FLOOR_THEMES.map((t) => ({ id: t.id, label: t.label })), ...BUILT_THEMES.map((t) => ({ id: t.id, label: t.label, extra: true as const }))],
  biomes: BIOME_IDS.map((b) => ({ id: b, label: BIOMES[b].label })),
  // weakest first, each with its tier: an act only draws from its own tier's
  races: TIERS.flatMap((t) => racesForTier(t).map((r) => ({ id: r, label: `${words(r)} (${t})` }))),
  bosses: BOSSES.filter((b) => b.status !== 'broken').map((b) => ({ id: b.id, label: b.name }))
}

/** `ids` narrowed to what the user allowed; all of them when that leaves none (an empty option means all). */
export function allowed<T extends string>(ids: readonly T[], option: readonly string[]): readonly T[] {
  const some = ids.filter((id) => option.includes(id))
  return some.length > 0 ? some : ids
}
