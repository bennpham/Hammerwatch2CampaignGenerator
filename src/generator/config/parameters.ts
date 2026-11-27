import { FLOOR_THEMES } from '../catalog/themes'
import { DEFAULT_MAX_PLAYERS } from '../hw2/scenario'

/**
 * What a user can set in M1. The full option sheet (DESIGN.md) arrives with
 * M2–M6; `validateParameters` is the single gate (CLAUDE.md invariant 3:
 * bad parameters return `{ok:false, errors}`, never a crash).
 */
export interface CampaignParameters {
  /** shown in the scenario list */
  name: string
  /** `<players max>`; 8 by default (L1) */
  maxPlayers: number
  /** force PERSISTENT_CHARS: characters carry over between saves of this campaign (not from the official one: M1) */
  persistentCharacters: boolean
  /** dungeon floors in the act before its boss arena */
  floorsPerAct: number
  /** act look: a FLOOR_THEMES id, or `random` */
  theme: string
  /** chance a floor's reward and secret spots fire (stock 0.75); the act's last floor always fires */
  lootChance: number
  /** testing aids for playtests: a statue in each boss arena that kills the boss. Off for real campaigns. */
  debugTools: boolean
}

export const DEFAULT_PARAMETERS: CampaignParameters = {
  name: 'Hammerwatch 2 Campaign',
  maxPlayers: DEFAULT_MAX_PLAYERS,
  persistentCharacters: true,
  floorsPerAct: 2,
  theme: 'random',
  lootChance: 0.75,
  debugTools: false
}

export const LIMITS = {
  maxPlayers: [1, 16],
  floorsPerAct: [1, 5]
} as const

export type ValidationResult = { ok: true } | { ok: false; errors: string[] }

export function validateParameters(p: CampaignParameters): ValidationResult {
  const errors: string[] = []
  const intIn = (name: keyof typeof LIMITS, v: number): void => {
    const [lo, hi] = LIMITS[name]
    if (!Number.isInteger(v) || v < lo || v > hi) errors.push(`${name} must be a whole number from ${lo} to ${hi} (got ${v})`)
  }
  if (typeof p.name !== 'string' || p.name.trim() === '') errors.push('name must not be empty')
  intIn('maxPlayers', p.maxPlayers)
  intIn('floorsPerAct', p.floorsPerAct)
  if (p.theme !== 'random' && !FLOOR_THEMES.some((t) => t.id === p.theme)) {
    errors.push(`theme must be random or one of ${FLOOR_THEMES.map((t) => t.id).join(', ')} (got "${p.theme}")`)
  }
  if (!(p.lootChance >= 0 && p.lootChance <= 1)) errors.push('lootChance must be between 0 and 1')
  if (typeof p.debugTools !== 'boolean') errors.push('debugTools must be true or false')
  return errors.length === 0 ? { ok: true } : { ok: false, errors }
}
