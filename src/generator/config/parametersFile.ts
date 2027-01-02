import { CHOICES, LIST_OPTIONS } from './choices'
import type { ListOption } from './choices'
import { DEFAULT_PARAMETERS, validateParameters } from './parameters'
import type { CampaignParameters } from './parameters'

/**
 * `parameters.txt`: every option as `key = value`, one per line, so a campaign
 * can be written down, shared and edited by hand. `#` starts a comment line. A
 * key that is left out keeps its default, so an older file still loads; an
 * unknown or repeated key, or a value of the wrong kind, is an error that names
 * its line. Lists are comma-separated, `all` (or nothing) for no limit.
 */

const NOTES: Readonly<Record<keyof CampaignParameters, string>> = {
  name: 'the name in the scenario list',
  maxPlayers: '1 to 16',
  persistentCharacters: 'characters carry over between saves of this campaign',
  route: "random, or hw2 (the official campaign's dungeons and bosses, in order; best with 9 acts)",
  acts: '1 to 9',
  floorsPerAct: '1 to 5',
  checkpointEvery: 'a waystone checkpoint every N floors, 1 to 6',
  checkpointBeforeBoss: 'the floor before each boss is always a checkpoint',
  freshFloors: 'going down brings enemies and loot back',
  themes: `act looks: classic (cave_light, cave_dark, prison), new (the ones below), every, or a list
#   ${CHOICES.themes.filter((c) => c.extra).map((c) => c.id).join(', ')}`,
  biomes: 'outdoor zones: all, or some of coast, highlands, woods, desert, snow',
  races: 'enemy races: all, or a list; a tier with none of them uses all of its own',
  bosses: 'act bosses: all, or a list; the strongest of them is the last',
  lootAmount: 'low, normal or high',
  dayNight: 'cosmetic (the light changes in towns and on the start road) or off (always day)',
  debugTools: 'testing aid: a statue in each arena that kills the boss',
  tierUps: "the town and each act boss raise you to the next act's tier",
  xpMultiplier: '0.5 to 20',
  enemyHealth: '0.5 to 5: health of enemies and bosses, on top of the scaling by players',
  enemyCount: '1 to 3: enemies per pack',
  startLevel: '1 to 50',
  startTier: 'apprentice, adept, expert or master',
  startGold: '0 to 1000000',
  startGear: 'none, common, uncommon, rare, epic or legendary',
  exile: 'the start gear and gold are hidden in town, to be found first; you start with nothing',
  firstActTier: "act 1's enemies: start (the start tier), apprentice, adept, expert or master",
  start: 'random, road, beach, escape or desert',
  actZones: "an outdoor zone before each act's floors",
  sideQuests: 'none, few or some',
  zoneSize: 'small, medium or large',
  openWorld: "open land before each act instead of a trail: you look for the way down yourself; needs outdoor zones",
  town: 'random, haarts, scalem, aventurine, camp, or square (a plain one of our own, never drawn by random)',
  hub: 'single (one town) or acts (a small town for each later act)',
  trainer: 'a trainer in town: a higher tier, or your skill points back, for gold',
  questShops: 'the townsfolk sell once one job of theirs is done; needs side quests',
  bossesPerArena: '1 to 4',
  totalWar: 'everyone fights everyone, with the kingdom on your side',
  mixedEnemies: "one or two other enemy groups of the same tier among each act's packs",
  burningTown: 'the town burns, and raiders climb out of the hole once per act; soldiers help you hold it',
  victorySlides: 'story screens: one at the start, two before the victory window'
}

const isList = (key: string): key is ListOption => (LIST_OPTIONS as readonly string[]).includes(key)

export function renderParameters(params: CampaignParameters, seed?: number): string {
  const lines = ['# Hammerwatch 2 Campaign Generator', '# One option per line. Leave one out to use its default.', '', '# a whole number, or random', `seed = ${seed ?? 'random'}`]
  for (const key of Object.keys(DEFAULT_PARAMETERS) as Array<keyof CampaignParameters>) {
    const v = params[key]
    const text = Array.isArray(v) ? v.join(', ') || (key === 'themes' ? 'classic' : 'all') : String(v).replace(/\s+/g, ' ').trim()
    lines.push(`# ${NOTES[key]}`, `${key} = ${text}`)
  }
  return `${lines.join('\n')}\n`
}

/** One option's text as its value; undefined when it isn't of the option's kind. */
export function parseValue(key: keyof CampaignParameters, text: string): CampaignParameters[keyof CampaignParameters] | undefined {
  if (isList(key)) {
    // `all` is every look there was before the new ones, so old files keep their campaign
    if (text === '' || text === 'all' || (key === 'themes' && text === 'classic')) return []
    if (key === 'themes' && (text === 'new' || text === 'every')) return CHOICES.themes.filter((c) => text === 'every' || c.extra).map((c) => c.id)
    return text.split(',').map((s) => s.trim())
  }
  const like = DEFAULT_PARAMETERS[key]
  if (typeof like === 'boolean') return text === 'true' ? true : text === 'false' ? false : undefined
  if (typeof like === 'number') return text !== '' && Number.isFinite(Number(text)) ? Number(text) : undefined
  return text
}

export type ParsedParameters = { ok: true; params: CampaignParameters; seed: number | undefined } | { ok: false; errors: string[] }

export function parseParameters(text: string): ParsedParameters {
  const errors: string[] = []
  const params: CampaignParameters = { ...DEFAULT_PARAMETERS }
  const seen = new Set<string>()
  let seed: number | undefined
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const line = raw.trim()
      if (line === '' || line.startsWith('#')) return
      const at = `line ${i + 1}`
      const eq = line.indexOf('=')
      if (eq < 0) return void errors.push(`${at}: expected "option = value" (got "${line}")`)
      const key = line.slice(0, eq).trim()
      const value = line.slice(eq + 1).trim()
      if (seen.has(key)) return void errors.push(`${at}: ${key} is set twice`)
      seen.add(key)
      if (key === 'seed') {
        if (value === '' || value === 'random') return
        seed = Number(value)
        if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 31) errors.push(`${at}: seed must be random or a whole number from 0 to ${2 ** 31 - 1} (got "${value}")`)
        return
      }
      if (!Object.hasOwn(DEFAULT_PARAMETERS, key)) return void errors.push(`${at}: there is no option "${key}"`)
      const parsed = parseValue(key as keyof CampaignParameters, value)
      if (parsed === undefined) return void errors.push(`${at}: ${key} can't be "${value}"`)
      Object.assign(params, { [key]: parsed })
    })
  if (errors.length > 0) return { ok: false, errors }
  const valid = validateParameters(params)
  return valid.ok ? { ok: true, params, seed } : valid
}
