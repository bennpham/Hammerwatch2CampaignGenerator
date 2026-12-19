import type { Hw2Level, Param } from './hw2/model'
import { hw2AssetExists, raceExists, shopExists } from './catalog/assets'
import { PREFAB_STARTS } from './catalog/randomCave'

/**
 * Structural checks on a generated scenario: the CLAUDE.md invariants that a
 * level file cannot show by itself. Returns human-readable problems; empty
 * means the scenario is sound. A problem here is a generator bug, so the
 * generator refuses to ship a scenario that has any.
 *
 * - ids are unique per level (units and scripts share one id space: the game
 *   "replaces" a unit whose id a script reuses), and every id a param or
 *   connection names exists;
 * - every asset path (units, prefabs, env, tilesets, SpawnPrefab/SpawnUnit
 *   params, PlaceEnemies races, ShopArea shops, popup GUIs) is in the
 *   snapshot or is one of the scenario's own files;
 * - every exit's (Level, StartID) and every travel destination lands on a
 *   LevelStart, and every start level has a default (StartID-less) one;
 * - respawn points name a LevelStart and use a `.lang` key for their name
 *   (a plain name shows as "?" on the revive button, L4);
 * - waypoints use a real HUD sprite; announcements fit on screen (G10).
 */

export interface LevelFile {
  /** scenario-relative path, e.g. `levels/hw2cg_42/town.lvl` */
  path: string
  level: Hw2Level
}

export interface TravelAgencyCheck {
  id: string
  destinations: Array<{ level: string; spawnId: string }>
}

export interface ScenarioExtras {
  /** scenario-relative paths of the scenario's other files (its own units, quests, lang) */
  ownFiles?: readonly string[]
  /** keys the scenario's `.lang` files define (without the leading dot) */
  langKeys?: readonly string[]
  travel?: readonly TravelAgencyCheck[]
  /** info.xml start levels */
  startLevels?: readonly string[]
}

/** The only waypoint sprites `gui/hud.gui` defines; the node's default "waypoint" does not exist. [VERIFIED] */
export const WAYPOINT_SPRITES = ['waypoint-player-ping', 'waypoint-player-icon', 'waypoint-player-circle', 'waypoint-player-dead'] as const

/** Longest announcement that stays on screen (G10, IN-GAME 2026-11-26). */
export const ANNOUNCE_TITLE_MAX = 30
export const ANNOUNCE_TEXT_MAX = 50

function param(params: Param[], name: string): Param | undefined {
  return params.find((p) => p.name === name)
}

function str(params: Param[], name: string): string | undefined {
  const p = param(params, name)
  return p?.kind === 'string' ? p.value : undefined
}

/** Every (Level, StartID) an exit in this level can send the party to. */
export function exitTargets(level: Hw2Level): Array<{ level: string; startId: string; from: string }> {
  const out: Array<{ level: string; startId: string; from: string }> = []
  for (const s of level.scripts) {
    if (s.cls === 'AllPlayersLevelExit' || s.cls === 'LevelExit') {
      const lvl = str(s.params, 'Level')
      if (lvl !== undefined) out.push({ level: lvl, startId: str(s.params, 'StartID') ?? '', from: `${s.cls}#${s.id}` })
    }
  }
  // retargeted exits: a Level and a StartID SetScriptParamString on the same query
  const byQuery = new Map<number, { level?: string; startId?: string; from: string }>()
  for (const s of level.scripts) {
    if (s.cls !== 'SetScriptParamString') continue
    const feed = param(s.params, '#Scripts')
    if (feed?.kind !== 'target') continue
    const entry = byQuery.get(feed.value[0]) ?? { from: `SetScriptParamString#${s.id}` }
    const which = str(s.params, 'Param')
    if (which === 'Level') entry.level = str(s.params, 'Value')
    if (which === 'StartID') entry.startId = str(s.params, 'Value')
    byQuery.set(feed.value[0], entry)
  }
  for (const e of byQuery.values()) {
    if (e.level !== undefined) out.push({ level: e.level, startId: e.startId ?? '', from: e.from })
  }
  return out
}

/** StartIDs a party can arrive at in this level (`''` = the default start). */
export function levelStarts(level: Hw2Level): Set<string> {
  const out = new Set<string>()
  for (const s of level.scripts) if (s.cls === 'LevelStart') out.add(str(s.params, 'StartID') ?? '')
  for (const p of level.prefabs) for (const id of PREFAB_STARTS[p.path] ?? []) out.add(id)
  return out
}

function checkLevel(file: LevelFile, own: ReadonlySet<string>, langKeys: ReadonlySet<string> | null, problems: string[]): void {
  const { level, path } = file
  const at = (msg: string): void => {
    problems.push(`${path}: ${msg}`)
  }
  const exists = (p: string): boolean => own.has(p) || hw2AssetExists(p)

  const ids = new Set<number>()
  for (const u of level.units) {
    if (ids.has(u.id)) at(`duplicate id ${u.id} (${u.path})`)
    ids.add(u.id)
    if (!exists(u.path)) at(`unknown unit ${u.path}`)
  }
  for (const s of level.scripts) {
    if (ids.has(s.id)) at(`duplicate id ${s.id} (${s.cls}; units and scripts share one id space)`)
    ids.add(s.id)
  }
  if (level.environment !== null && !exists(level.environment)) at(`unknown env ${level.environment}`)
  for (const p of level.prefabs) if (!exists(p.path)) at(`unknown prefab ${p.path}`)
  for (const c of level.tileCells) for (const d of c.datasets) if (!exists(d.tileset)) at(`unknown tileset ${d.tileset}`)

  for (const s of level.scripts) {
    const where = `${s.cls}#${s.id}`
    for (const [target] of s.connections) if (!ids.has(target)) at(`${where} links to missing id ${target}`)
    for (const p of s.params) {
      const refs = p.kind === 'ids' ? p.value : p.kind === 'target' ? [p.value[0]] : p.kind === 'sources' ? p.value.map((v) => v[0]) : []
      for (const r of refs) if (!ids.has(r)) at(`${where}.${p.name} names missing id ${r}`)
    }
    switch (s.cls) {
      case 'SpawnPrefab': {
        const prefab = str(s.params, 'Prefab')
        if (prefab !== undefined && !exists(prefab)) at(`${where} spawns unknown prefab ${prefab}`)
        break
      }
      case 'SpawnUnit': {
        const unit = str(s.params, 'UnitType')
        if (unit !== undefined && !exists(unit)) at(`${where} spawns unknown unit ${unit}`)
        break
      }
      case 'PlaceEnemies': {
        const race = str(s.params, 'Race')
        if (race !== undefined && !raceExists(race)) at(`${where} places unknown race ${race}`)
        break
      }
      case 'ShopArea': {
        const shop = str(s.params, 'Shop') ?? ''
        const m = /^tweak\/shop\/shops\.sval:(.+)$/.exec(shop)
        if (m === null || !shopExists(m[1])) at(`${where} opens unknown shop ${shop}`)
        break
      }
      case 'OpenPopupWindow': {
        const gui = str(s.params, 'Filename') ?? ''
        if (!exists(gui)) at(`${where} opens unknown GUI ${gui}`)
        break
      }
      case 'WaypointAdd': {
        const sprite = str(s.params, 'Sprite')
        if (sprite === undefined || !(WAYPOINT_SPRITES as readonly string[]).includes(sprite)) {
          at(`${where} uses sprite "${sprite ?? 'waypoint'}", which hud.gui does not define`)
        }
        break
      }
      case 'AnnounceText': {
        const title = str(s.params, 'Title') ?? ''
        const text = str(s.params, 'Text') ?? ''
        if (title.length > ANNOUNCE_TITLE_MAX) at(`${where} title is ${title.length} characters (max ${ANNOUNCE_TITLE_MAX}): "${title}"`)
        if (text.length > ANNOUNCE_TEXT_MAX) at(`${where} text is ${text.length} characters (max ${ANNOUNCE_TEXT_MAX}): "${text}"`)
        break
      }
      case 'SetRespawnPoint': {
        const name = str(s.params, 'Name') ?? ''
        if (!name.startsWith('.')) at(`${where} name "${name}" is not a .lang key (the revive button would show "?")`)
        else if (langKeys !== null && !langKeys.has(name.slice(1))) at(`${where} name ${name} is not in the scenario's .lang`)
        break
      }
    }
  }
}

/**
 * Quests named by a reward, start effect or prompt effect before they are
 * created. The game resolves them while the quest file loads, so a later one
 * is null, and applying the effect is a null pointer access (Z11).
 */
export function questOrderProblems(inc: string): string[] {
  const created = new Set<string>()
  const out: string[] = []
  for (const m of inc.matchAll(/^\s*(CreateQuest|AddRewardQuest|AddEffectGiveQuest|Add(?:Reward|Start|Effect)ChangeQuestState)\("([^"]+)"/gm)) {
    if (m[1] === 'CreateQuest') created.add(m[2])
    else if (!created.has(m[2])) out.push(`${m[1]} names quest "${m[2]}" before it is created`)
  }
  return out
}

export function checkScenario(files: LevelFile[], extras: ScenarioExtras = {}): string[] {
  const problems: string[] = []
  const own = new Set<string>([...(extras.ownFiles ?? []), ...files.map((f) => f.path)])
  const langKeys = extras.langKeys === undefined ? null : new Set(extras.langKeys)
  const byPath = new Map(files.map((f) => [f.path, f]))
  const lands = (level: string, startId: string): string | null => {
    const dest = byPath.get(level)
    if (dest === undefined) return `${level}, which is not in the scenario`
    if (!levelStarts(dest.level).has(startId)) return `${level} start "${startId}", which has no LevelStart`
    return null
  }

  for (const f of files) checkLevel(f, own, langKeys, problems)
  for (const f of files) {
    for (const t of exitTargets(f.level)) {
      const bad = lands(t.level, t.startId)
      if (bad !== null) problems.push(`${f.path}: ${t.from} leads to ${bad}`)
    }
    for (const s of f.level.scripts) {
      if (s.cls !== 'SetRespawnPoint') continue
      const target = str(s.params, 'LevelOverride') || f.path
      const bad = lands(target, str(s.params, 'SpawnId') ?? '')
      if (bad !== null) problems.push(`${f.path}: SetRespawnPoint#${s.id} respawns at ${bad}`)
    }
  }
  for (const agency of extras.travel ?? []) {
    for (const d of agency.destinations) {
      const bad = lands(d.level, d.spawnId)
      if (bad !== null) problems.push(`travel ${agency.id}: destination leads to ${bad}`)
    }
  }
  for (const start of extras.startLevels ?? []) {
    const bad = lands(start, '')
    if (bad !== null) problems.push(`info.xml: start level ${bad}`)
  }
  return problems
}
