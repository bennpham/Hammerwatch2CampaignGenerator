import { FLOOR_LOOKS, FLOOR_LOOK_IDS } from './floorLooks'
import type { FloorLook } from './floorLooks'
import { HW2_ENEMY_RACES } from './hw2Assets.generated'
import { roomsWithExits } from './randomCave'
import type { RoomSize } from './randomCave'

/**
 * Act looks and enemies. Ported from the archived `catalog/depth.ts`; tiers
 * are per act now, not per band of floors.
 *
 * Only the theme/room pairings the stock campaign uses are listed
 * (levels-and-linking.md): `theme_cave_light` with cave_light rooms,
 * `theme_cave_dark` with dark or light rooms, `theme_prison` with prison rooms.
 * Boss arenas have looks of their own, one per boss (`arenas.ts`).
 */

export const TIERS = ['apprentice', 'adept', 'expert', 'master'] as const
export type Tier = (typeof TIERS)[number]

/** What an act looks like: its floors, and the music and light of its boss arena. */
export interface ActTheme {
  id: string
  label: string
  region: string
  environment: string
  /** act names that fit an announcement title (≤ 30 characters) */
  actNames: readonly string[]
}

/** A look the game has random rooms for. */
export interface FloorTheme extends ActTheme {
  themeEvent: string
  roomSets: string[]
  /**
   * events the levers of this theme's pieces fire to open their gates (see
   * `openLeverGates` in caveFloor.ts); empty when the theme has no lever gates
   */
  gateEvents: readonly string[]
}

/** A look whose floors we build ourselves (`floorLooks.ts`, `levels/builtFloor.ts`). */
export interface BuiltTheme extends ActTheme {
  look: FloorLook
}

export const FLOOR_THEMES: readonly FloorTheme[] = [
  {
    id: 'cave_light',
    label: 'Light cave',
    themeEvent: 'theme_cave_light',
    roomSets: ['cave_light'],
    region: 'level_mysterious',
    environment: 'effects/env/grotto.env',
    gateEvents: [],
    actNames: ['The Glimmering Caves', 'The Amber Hollows', 'The Sunken Grotto', 'The Echoing Deep']
  },
  {
    id: 'cave_dark',
    label: 'Dark cave',
    themeEvent: 'theme_cave_dark',
    roomSets: ['cave_dark', 'cave_light'],
    region: 'level_mysterious',
    environment: 'effects/env/grotto.env',
    gateEvents: [],
    actNames: ['The Gloomdeep', 'The Shadow Warrens', 'The Black Hollows', 'The Lightless Depths']
  },
  {
    id: 'prison',
    label: 'Prison',
    themeEvent: 'theme_prison',
    roomSets: ['prison'],
    region: 'prison2',
    environment: 'effects/env/grotto.env',
    gateEvents: ['on', 'left'],
    actNames: ['The Old Oubliette', 'The Sunken Gaol', 'The Forgotten Cells', 'The Iron Warrens']
  }
]

/** Not in the draw unless the `themes` option names them, so old seeds keep their floors. VERIFICATION F38 has which were played. */
export const BUILT_THEMES: readonly BuiltTheme[] = FLOOR_LOOK_IDS.map((id) => {
  const look: FloorLook = FLOOR_LOOKS[id]
  return { id, label: look.label, region: look.region, environment: look.environment, actNames: look.actNames, look }
})

/** What an act may look like under the `themes` option: the looks it names, or the three stock ones. */
export function actThemes(option: readonly string[]): ReadonlyArray<FloorTheme | BuiltTheme> {
  const named = [...FLOOR_THEMES, ...BUILT_THEMES].filter((t) => option.includes(t.id))
  return named.length > 0 ? named : FLOOR_THEMES
}

export function floorTheme(id: string): FloorTheme | undefined {
  return FLOOR_THEMES.find((t) => t.id === id)
}

/** Sizes a theme can produce rooms with deeper exits for. */
export function themeSizes(theme: FloorTheme): RoomSize[] {
  return (['small', 'medium', 'large'] as const).filter((size) => theme.roomSets.some((s) => roomsWithExits(s, size).length > 0))
}

/** Every room of the theme's sets at a size, with at least one deeper exit. */
export function themeRooms(theme: FloorTheme, size: RoomSize): string[] {
  return theme.roomSets.flatMap((s) => roomsWithExits(s, size))
}

/**
 * Room size for a floor's position in its act: grows small → large, never
 * small on the act's last floor when bigger rooms exist.
 */
export function sizeForPosition(pos: number, count: number, available: RoomSize[]): RoomSize {
  if (available.length === 1) return available[0]
  const t = count <= 1 ? 1 : pos / (count - 1)
  const i = Math.min(available.length - 1, Math.max(available.length > 2 ? 1 : 0, Math.round(t * (available.length - 1))))
  return available[i]
}

/**
 * Races on the `player` team: allies, who never fight the party (hw2cg_70's
 * act 2 was full of friendly knights). A test checks every other race's team.
 */
export const ALLIED_RACES: readonly string[] = ['kingdom']

/**
 * Enemy races per tier, from the scanned schemes (a race's tier is that of
 * most of its units). Every race has `few/several/pack/lots` schemes, which is
 * what the random rooms' `EnemyPlacement` nodes ask for.
 */
export function racesForTier(tier: Tier): string[] {
  return Object.keys(HW2_ENEMY_RACES)
    .filter((r) => HW2_ENEMY_RACES[r].tier === tier && HW2_ENEMY_RACES[r].types.includes('few') && !ALLIED_RACES.includes(r))
    .sort()
}
