import { escapeXml } from './sval'

/**
 * Scenario metadata: `info.xml`, which PACKAGER.exe compiles into the `.hsc`
 * header, so the generator never writes `info.sval` (CLAUDE.md invariant 7).
 * See docs/discovery/scenario-format-and-packaging.md.
 *
 * Modifiers ("switches" in the lobby):
 * - `PERSISTENT_CHARS`, forced, when persistence is on: the character store
 *   persists across saves and new games of this campaign. It does not bring
 *   in official-campaign characters (M1, IN-GAME). Off, characters live in
 *   one save.
 * - the four stock difficulty switches, exactly as Tranquility Shores ships
 *   them (their names are base-game language keys).
 */

export interface ModifierDef {
  id: string
  name?: string
  tooltip?: string
  forced?: boolean
}

export const STOCK_SWITCHES: readonly ModifierDef[] = [
  { name: '.menu.switches.limited_regen.name', id: 'NO_HP_REGEN', tooltip: '.menu.switches.limited_regen.desc' },
  { name: '.menu.switches.extra_regen.name', id: 'EXTRA_REGEN', tooltip: '.menu.switches.extra_regen.desc' },
  { name: '.menu.switches.extra_damage.name', id: 'EXTRA_DAMAGE', tooltip: '.menu.switches.extra_damage.desc' },
  { name: '.menu.switches.equipment_loss.name', id: 'EQUIPMENT_LOSS', tooltip: '.menu.switches.equipment_loss.desc' }
]

export const PERSISTENT_CHARS: ModifierDef = { id: 'PERSISTENT_CHARS', forced: true }

/** `<include>`: pull in another scenario's levels and/or switches. */
export interface IncludeDef {
  name: string
  levels?: boolean
  modifiers?: boolean
}

export interface ScenarioInfo {
  name: string
  description: string
  /** free-text `<tag>`s */
  tags?: readonly string[]
  /**
   * Levels a new game can open, first = default. With several, the new-game
   * screen offers a choice (L2, IN-GAME). Each needs a default LevelStart.
   */
  starts: ReadonlyArray<{ name: string; level: string }>
  persistentCharacters: boolean
  minPlayers?: number
  maxPlayers?: number
  includes?: readonly IncludeDef[]
}

/** The lobby enforces `<players max>`; 8 works in play (L1, IN-GAME). */
export const DEFAULT_MAX_PLAYERS = 8

export function renderInfoXml(info: ScenarioInfo): string {
  const lines = ['<info>', `\t<name>${escapeXml(info.name)}</name>`]
  for (const tag of info.tags ?? []) lines.push(`\t<tag>${escapeXml(tag)}</tag>`)
  lines.push(
    `\t<description>${escapeXml(info.description)}</description>`,
    '',
    `\t<players min="${info.minPlayers ?? 1}" max="${info.maxPlayers ?? DEFAULT_MAX_PLAYERS}" />`,
    '\t<saving>all</saving>',
    '',
    '\t<start>',
    ...info.starts.map((s) => `\t\t<level name="${escapeXml(s.name)}" lvl="${escapeXml(s.level)}" />`),
    '\t</start>',
    '',
    '\t<modifiers>'
  )
  const mods = info.persistentCharacters ? [PERSISTENT_CHARS, ...STOCK_SWITCHES] : STOCK_SWITCHES
  for (const m of mods) {
    let attrs = ''
    if (m.forced === true) attrs += ' forced="true"'
    if (m.name !== undefined) attrs += ` name="${escapeXml(m.name)}"`
    attrs += ` id="${m.id}"`
    if (m.tooltip !== undefined) attrs += ` tooltip="${escapeXml(m.tooltip)}"`
    lines.push(`\t\t<modifier${attrs} />`)
  }
  lines.push('\t</modifiers>')
  if ((info.includes?.length ?? 0) > 0) {
    lines.push('', '\t<includes>')
    for (const inc of info.includes!) {
      let attrs = ` name="${escapeXml(inc.name)}"`
      if (inc.levels !== undefined) attrs += ` levels="${inc.levels}"`
      if (inc.modifiers !== undefined) attrs += ` modifiers="${inc.modifiers}"`
      lines.push(`\t\t<include${attrs} />`)
    }
    lines.push('\t</includes>')
  }
  lines.push('</info>', '')
  return lines.join('\n')
}
