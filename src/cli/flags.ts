import { parseValue } from '../generator/config/parametersFile'
import { DEFAULT_PARAMETERS, ENDGAME_START } from '../generator/config/parameters'
import type { CampaignParameters } from '../generator/config/parameters'

/**
 * The generator's options as command-line flags (`npm run gen`). A switch takes
 * no value: `--trainer` turns it on, `--no-trainer` off. The type makes every
 * new option need a flag.
 */
export const FLAGS: Readonly<Record<keyof CampaignParameters, string>> = {
  name: 'name',
  maxPlayers: 'players',
  persistentCharacters: 'persist',
  acts: 'acts',
  floorsPerAct: 'floors',
  checkpointEvery: 'checkpoint-every',
  checkpointBeforeBoss: 'checkpoint-before-boss',
  freshFloors: 'fresh-floors',
  themes: 'theme',
  biomes: 'biomes',
  races: 'races',
  bosses: 'bosses',
  lootAmount: 'loot',
  dayNight: 'day-night',
  debugTools: 'debug',
  tierUps: 'tier-ups',
  xpMultiplier: 'xp',
  enemyHealth: 'enemy-health',
  enemyCount: 'enemy-count',
  startLevel: 'start-level',
  startTier: 'start-tier',
  startGold: 'start-gold',
  startGear: 'start-gear',
  exile: 'exile',
  firstActTier: 'first-act-tier',
  start: 'start',
  actZones: 'act-zones',
  sideQuests: 'side-quests',
  zoneSize: 'zone-size',
  openWorld: 'open-world',
  town: 'town',
  route: 'route',
  hub: 'hub',
  trainer: 'trainer',
  questShops: 'quest-shops',
  bossesPerArena: 'bosses-per-arena',
  totalWar: 'total-war',
  mixedEnemies: 'mixed-enemies',
  burningTown: 'burning-town',
  victorySlides: 'victory-slides'
}

export interface ParsedFlags {
  params: CampaignParameters
  errors: string[]
}

/**
 * `args` on top of `base`. `own` are the caller's other flags: true for one
 * with a value. `--endgame` is the preset, applied before every other flag, so
 * `--start-gear legendary` still counts beside it.
 */
export function applyFlags(args: readonly string[], base: CampaignParameters, own: Readonly<Record<string, boolean>> = {}): ParsedFlags {
  const params: CampaignParameters = { ...base, ...(args.includes('--endgame') ? ENDGAME_START : {}) }
  const errors: string[] = []
  const byFlag = new Map(Object.entries(FLAGS).map(([key, flag]) => [flag, key as keyof CampaignParameters]))
  for (let i = 0; i < args.length; i++) {
    const flag = args[i].startsWith('--') ? args[i].slice(2) : null
    if (flag === null) {
      errors.push(`unexpected "${args[i]}"`)
      continue
    }
    if (flag === 'endgame') continue
    if (own[flag] !== undefined) {
      if (own[flag]) i++
      continue
    }
    const off = flag.startsWith('no-') ? byFlag.get(flag.slice(3)) : undefined
    if (off !== undefined && typeof DEFAULT_PARAMETERS[off] === 'boolean') {
      Object.assign(params, { [off]: false })
      continue
    }
    const key = byFlag.get(flag)
    if (key === undefined) {
      errors.push(`there is no option --${flag}`)
      continue
    }
    if (typeof DEFAULT_PARAMETERS[key] === 'boolean') {
      Object.assign(params, { [key]: true })
      continue
    }
    const text = args[++i]
    // `--theme random` is from before the option was a list
    const value = text === undefined || text.startsWith('--') ? undefined : parseValue(key, key === 'themes' && text === 'random' ? 'classic' : text)
    if (value === undefined) errors.push(`--${flag} needs a value${text === undefined ? '' : ` (got "${text}")`}`)
    else Object.assign(params, { [key]: value })
  }
  return { params, errors }
}
