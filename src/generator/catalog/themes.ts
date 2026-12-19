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
 * The arena tileset and wall set give the act's boss arena the same look.
 */

export const TIERS = ['apprentice', 'adept', 'expert', 'master'] as const
export type Tier = (typeof TIERS)[number]

export interface FloorTheme {
  id: string
  label: string
  themeEvent: string
  roomSets: string[]
  region: string
  environment: string
  arenaTileset: string
  arenaWalls: string
  /**
   * events the levers of this theme's pieces fire to open their gates (see
   * `openLeverGates` in caveFloor.ts); empty when the theme has no lever gates
   */
  gateEvents: readonly string[]
  /** act names that fit an announcement title (≤ 30 characters) */
  actNames: string[]
}

export const FLOOR_THEMES: readonly FloorTheme[] = [
  {
    id: 'cave_light',
    label: 'Light cave',
    themeEvent: 'theme_cave_light',
    roomSets: ['cave_light'],
    region: 'level_mysterious',
    environment: 'effects/env/grotto.env',
    arenaTileset: 'tilesets/cave_light.tileset',
    arenaWalls: 'cave_light',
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
    arenaTileset: 'tilesets/cave_dark.tileset',
    arenaWalls: 'cave_dark',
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
    arenaTileset: 'tilesets/prison_dirt.tileset',
    arenaWalls: 'prison',
    gateEvents: ['on', 'left'],
    actNames: ['The Old Oubliette', 'The Sunken Gaol', 'The Forgotten Cells', 'The Iron Warrens']
  }
]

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
 * Enemy races per tier, from the scanned schemes (a race's tier is the lowest tier
 * among its units). Every race has `few/several/pack/lots` schemes, which is
 * what the random rooms' `EnemyPlacement` nodes ask for.
 */
export function racesForTier(tier: Tier): string[] {
  return Object.keys(HW2_ENEMY_RACES)
    .filter((r) => HW2_ENEMY_RACES[r].tier === tier && HW2_ENEMY_RACES[r].types.includes('few') && !ALLIED_RACES.includes(r))
    .sort()
}
