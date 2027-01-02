import { P, TILE } from '../hw2/model'
import type { Hw2Level, Hw2Script, Hw2Unit, Param, StateValue } from '../hw2/model'
import { TileLayers } from '../hw2/tiles'
import { placeWalls } from '../hw2/walls'
import { HW2_UNIT_SET, tilesetSize } from '../catalog/assets'

/**
 * Pieces every generated level shares. Enum values are from the node sources
 * (worldscript-catalogue.md, VERIFIED).
 */

export const EVENT_QUEST_STARTED = 3
/** fires for every dead enemy; `ID` = its unit path (stock: Archibald's arena counts his soldiers with it) */
export const EVENT_ACTOR_DESTROYED = 11
export const EVENT_LEVEL_ENTERED = 9
export const EVENT_CREATED_CHARACTER = 10
/** `SetFlag.State`: Run = kept for the whole save */
/** `ChangeVariables.Function` (ChangeVariables.as) */
export const CHANGE_SET = 1
export const CHANGE_SUBTRACT = 3
/** `CheckVariables.Function` (CheckVariable.as) */
export const COMPARE_EQUAL = 1
/** SetFlag.State Level: dropped on Continue (worldscript-catalogue) */
export const FLAG_LEVEL = 1
export const FLAG_RUN = 2
/** `SetRespawnPoint.SpawnpointType` */
export const RESPAWN_TOWN = 1
/** `UseTrigger.Icon` */
export const ICON_GENERIC = 1
export const ICON_SHOP = 4
/** `SetQuest.State` / `CheckQuest.State` (`Quests::QuestState`) */
export const QUEST_INACTIVE = 0
export const QUEST_ACTIVE = 1
export const QUEST_FINISHED = 3
/** `ToggleScripts.State` */
export const TOGGLE_ENABLE = 1
export const TOGGLE_DISABLE = 2
/** `ShowFloatingText.FloatingType` used by the stock cave entrances */
export const FLOAT_HINT = 10

export const WAYPOINT_FORWARD = 'waypoint-player-ping'
export const WAYPOINT_NPC = 'waypoint-player-icon'

export const LIGHT = 'effects/lights/light_L.png'

/**
 * A `WaypointAdd` that shows from anywhere and stays up close. By default a
 * waypoint is hidden beyond 550 px and again within 200 px of the player
 * (`ScriptWaypoint.ShouldShow`), so a marker on an NPC went out just as you
 * got near enough to wonder about them (hw2cg_96). `FadeNearStart -1` turns
 * the near fade off.
 */
export const alwaysShown = (): Param[] => [P.float('FadeStart', 100_000), P.float('FadeEnd', 100_001), P.float('FadeNearStart', -1), P.float('FadeNearEnd', -1)]

export const px = (tiles: number): number => tiles * TILE

export interface Point {
  x: number
  y: number
}

/**
 * The guidance every level gets on entry (DESIGN.md "Guidance"): an
 * announcement, a full minimap reveal, and a waypoint on the way forward.
 * Waypoints are not saved, so all of it runs on every `LevelEntered`.
 */
export interface Guidance {
  /** ≤ 30 characters */
  title: string
  /** ≤ 50 characters */
  text: string
  /** centre and radius of the minimap reveal; big enough to cover the level */
  reveal: Point & { radius: number }
  /** where the waypoint goes, or null for none */
  forward: Point | null
  /** show that waypoint from any distance: by default it hides beyond 550 px */
  forwardFromAnywhere?: boolean
}

export interface GuidanceScripts {
  entered: Hw2Script
  waypoint: Hw2Script | null
}

export function addGuidance(lvl: Hw2Level, g: Guidance, at: Point): GuidanceScripts {
  const entered = lvl.addScript('GameEventTrigger', at.x, at.y, [P.int('Event', EVENT_LEVEL_ENTERED)], { label: 'guidance' })
  const announce = lvl.addScript('AnnounceText', at.x + 32, at.y, [P.str('Title', g.title), P.str('Text', g.text)])
  lvl.link(entered, announce, 500)
  const reveal = lvl.addScript('ExploreMinimap', g.reveal.x, g.reveal.y, [P.int('Radius', g.reveal.radius), P.bool('Explore', true)])
  lvl.link(entered, reveal)
  let waypoint: Hw2Script | null = null
  if (g.forward !== null) {
    waypoint = lvl.addScript('WaypointAdd', g.forward.x, g.forward.y, [P.str('Sprite', WAYPOINT_FORWARD), P.bool('ShowDistance', true), ...(g.forwardFromAnywhere === true ? alwaysShown() : [])], {
      label: 'way forward'
    })
    lvl.link(entered, waypoint)
  }
  return { entered, waypoint }
}

/** How an open zone guides (outdoor-levels.md, Open zones): a hint at first, the marker once the way is found or the search takes long. */
export interface Search extends Omit<Guidance, 'forward' | 'forwardFromAnywhere'> {
  forward: Point
  /** what the party is told while the way isn't found, ≤ 50 characters; `text` is for later visits */
  hint: string
  /** the same, when the marker comes up by itself */
  late: string
  /** ms from the arrival until it does */
  after: number
  /** set for the run once the way is known: no one searches the same land twice */
  foundFlag: string
}

/** how near the way a player finds it: a little under what the minimap uncovers round them (250, `OverlayModule.as`) */
const FOUND_RADIUS = 240

export function addSearch(lvl: Hw2Level, g: Search, at: Point): GuidanceScripts {
  const y = at.y
  const waypoint = lvl.addScript('WaypointAdd', g.forward.x, g.forward.y, [P.str('Sprite', WAYPOINT_FORWARD), P.bool('ShowDistance', true), ...alwaysShown()], { label: 'way forward' })
  const reveal = lvl.addScript('ExploreMinimap', g.reveal.x, g.reveal.y, [P.int('Radius', g.reveal.radius), P.bool('Explore', true)])
  const show = lvl.addScript('ScriptLink', at.x + 128, y, [], { label: 'search: show the way' })
  lvl.link(show, waypoint)
  lvl.link(show, reveal)

  // found by a player, or by the clock: each shows the way only if the other hasn't yet
  const found = lvl.addScript('ScriptLink', at.x + 96, y + 32, [], { label: 'search: found' })
  lvl.link(found, lvl.addScript('SetFlag', at.x + 128, y + 32, [P.str('Flag', g.foundFlag), P.int('State', FLAG_RUN)], { label: g.foundFlag }))
  lvl.link(found, show)
  const near = lvl.addCircleSensor(g.forward.x, g.forward.y, FOUND_RADIUS)
  const seen = lvl.addScript('AreaTrigger', g.forward.x + 96, g.forward.y, [P.int('Event', 1), P.ids('Areas', [near.id])], { label: 'search: in sight' })
  lvl.link(seen, lvl.addScript('CheckFlag', g.forward.x + 128, g.forward.y, [P.str('Flag', g.foundFlag), P.ids('OnFalse', [found.id])], { label: 'search: new?' }))
  const late = lvl.addScript('ScriptLink', at.x + 64, y + 64, [], { label: 'search: took long' })
  lvl.link(late, found)
  lvl.link(late, lvl.addScript('AnnounceText', at.x + 96, y + 64, [P.str('Title', g.title), P.str('Text', g.late)]))
  const check = lvl.addScript('CheckFlag', at.x + 32, y + 64, [P.str('Flag', g.foundFlag), P.ids('OnFalse', [late.id])], { label: 'search: still looking?' })

  const searching = lvl.addScript('ScriptLink', at.x + 64, y + 32, [], { label: 'search: begin' })
  lvl.link(searching, lvl.addScript('AnnounceText', at.x + 64, y + 96, [P.str('Title', g.title), P.str('Text', g.hint)]), 500)
  lvl.link(searching, check, g.after)
  const known = lvl.addScript('ScriptLink', at.x + 64, y, [], { label: 'search: known' })
  lvl.link(known, lvl.addScript('AnnounceText', at.x + 96, y, [P.str('Title', g.title), P.str('Text', g.text)]), 500)
  lvl.link(known, show)
  const entered = lvl.addScript('GameEventTrigger', at.x, y, [P.int('Event', EVENT_LEVEL_ENTERED)], { label: 'guidance' })
  lvl.link(entered, lvl.addScript('CheckFlag', at.x + 32, y, [P.str('Flag', g.foundFlag), P.ids('OnTrue', [known.id]), P.ids('OnFalse', [searching.id])], { label: 'search: known?' }))
  return { entered, waypoint }
}

export function addLight(lvl: Hw2Level, x: number, y: number, color: [number, number, number, number], size = 200): Hw2Unit {
  const state: Record<string, StateValue> = {
    'cast-shadows': { kind: 'int', value: 0 },
    size: { kind: 'float', value: size },
    color: { kind: 'vec4', value: color },
    overlay: { kind: 'bool', value: false },
    overbright: { kind: 'float', value: 1 }
  }
  return lvl.addUnit(LIGHT, x, y, state)
}

/** A use spot: a circle sensor and a `UseTrigger` on it. */
export function addUseSpot(lvl: Hw2Level, x: number, y: number, radius: number, icon: number, label: string): Hw2Script {
  const sensor = lvl.addCircleSensor(x, y, radius)
  return lvl.addScript('UseTrigger', x + 32, y, [P.ids('Areas', [sensor.id]), P.int('Icon', icon)], { label })
}

/**
 * A walled rectangle of `w`×`h` 16-px tiles: `floor` painted everywhere (grown
 * under the wall ring), optional `inner` tiles over it, and a wall ring from
 * `walls`. `solid` marks extra wall cells inside the rectangle.
 */
export function paintWalledArea(
  lvl: Hw2Level,
  w: number,
  h: number,
  opts: {
    floor: string
    walls: string
    inner?: { tileset: string; tiles: Array<[number, number]> }
    solid?: (x: number, y: number) => boolean
    /** tiles that get no floor: a house brings its own */
    bare?: (x: number, y: number) => boolean
  }
): void {
  const tiles = new TileLayers(tilesetSize)
  // the floor stays out from under the inner tiles: a higher layer draws over
  // a lower one, so grass (-140) painted under cobbles (-226) hid them (M1)
  const inner = new Set((opts.inner?.tiles ?? []).map(([x, y]) => `${x},${y}`))
  const all: Array<[number, number]> = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (opts.solid?.(x, y) !== true) all.push([x, y])
  tiles.paint16(opts.floor, all, [2, 3, 2, 2], (x, y) => inner.has(`${x},${y}`) || opts.bare?.(x, y) === true)
  if (opts.inner !== undefined) tiles.paint16(opts.inner.tileset, opts.inner.tiles)
  lvl.tileCells = tiles.cells()
  const grid = { width: w, height: h, solid: (x: number, y: number) => opts.solid?.(x, y) === true, reserved: () => false }
  for (const piece of placeWalls(grid, opts.walls, (p) => HW2_UNIT_SET.has(p))) lvl.addUnit(piece.path, piece.x, piece.y)
}

/** A wall ring just outside a pixel rectangle whose sides are multiples of 16, over ground painted elsewhere. */
export function addWallRing(lvl: Hw2Level, area: { x0: number; y0: number; x1: number; y1: number }, walls: string): void {
  const grid = { width: (area.x1 - area.x0) / TILE, height: (area.y1 - area.y0) / TILE, solid: () => false, reserved: () => false }
  for (const piece of placeWalls(grid, walls, (p) => HW2_UNIT_SET.has(p))) lvl.addUnit(piece.path, area.x0 + piece.x, area.y0 + piece.y)
}

/** Tiles of a filled rectangle, inclusive. */
export function rect(x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y])
  return out
}

/**
 * The start kit's trigger (DESIGN.md, Progression options). On every created
 * or picked character (event 10, P1) the hidden kit quest is put back to
 * Inactive and then force-finished. Its rewards sit behind a
 * repeat-reward flag, a character flag the game checks and sets on each
 * machine's own character when a quest finishes (`Quest.as:243`, the stock
 * Isra potion quest). So each character gets the kit exactly once, and
 * characters that already have it get the empty repeat rewards. Placed in
 * every level, because a late joiner creates its character wherever the
 * party is. [ASSUMED in play: VERIFICATION S1–S4]
 */
export function addStartKit(lvl: Hw2Level, questId: string, at: Point, label = 'start kit'): void {
  const finish = lvl.addScript('SetQuest', at.x + 64, at.y, [P.str('QuestID', questId), P.int('State', QUEST_FINISHED), P.bool('ForceSet', true)], {
    label: `${label}: finish`
  })
  const reset = lvl.addScript('SetQuest', at.x + 32, at.y, [P.str('QuestID', questId), P.int('State', QUEST_INACTIVE), P.bool('ForceSet', true)], {
    label: `${label}: reset`
  })
  const created = lvl.addScript('GameEventTrigger', at.x, at.y, [P.int('Event', EVENT_CREATED_CHARACTER)], { label })
  lvl.link(created, reset)
  // a beat later, so the Inactive sync reaches every machine first
  lvl.link(reset, finish, 100)
}

/**
 * Finish a quest when linked, with its rewards. Nothing happens to a quest that
 * is already Finished: `Quest.SwitchState` returns when the state is the same.
 */
export function addFinishQuest(lvl: Hw2Level, questId: string, at: Point): Hw2Script {
  return lvl.addScript('SetQuest', at.x, at.y, [P.str('QuestID', questId), P.int('State', QUEST_FINISHED), P.bool('ForceSet', true)], { label: `finish ${questId}` })
}

/** The stock Hookshot (`tweak/items/items_quest.sval`). Not `hookpoint_dummy`, which only sells. */
export const HOOKSHOT_ITEM = 'hookpoint'

/**
 * Make sure the party has the Hookshot. Some of the game's random prison
 * pieces are flooded and can only be crossed, or left, with it (hw2cg_72),
 * and the game rolls them at run time, so no floor can promise not to have
 * one. Quest items live in one inventory the whole party shares and saves
 * (`PlayerInventory.m_questInventory`), so one copy serves everyone, late
 * joiners too. Checked on entry and on a created character in every level,
 * so saved characters and old saves get it as well, and nobody gets two.
 * The game shows its own Hookshot tutorial when it is first received, but
 * binds no key to it: the player uses or binds it from the skill wheel.
 */
export function addHookshot(lvl: Hw2Level, at: Point): void {
  const give = lvl.addScript('GivePlayerItem', at.x + 64, at.y, [P.str('Item', HOOKSHOT_ITEM), P.bool('UserOnly', false)], { label: 'hookshot' })
  const told = lvl.addScript('AnnounceText', at.x + 96, at.y, [P.str('Title', 'You have a Hookshot'), P.str('Text', 'Skill wheel > Skills. Aim at hooks to cross water.')])
  // after the level's own announcement
  lvl.link(give, told, 6000)
  const ifNone = lvl.addScript('CheckPlayerItem', at.x + 32, at.y, [P.str('Item', HOOKSHOT_ITEM), P.bool('UserOnly', false), P.ids('OnFalse', [give.id])], { label: 'hookshot: missing?' })
  const entered = lvl.addScript('GameEventTrigger', at.x, at.y, [P.int('Event', EVENT_LEVEL_ENTERED)], { label: 'hookshot' })
  const created = lvl.addScript('GameEventTrigger', at.x, at.y + 16, [P.int('Event', EVENT_CREATED_CHARACTER)], { label: 'hookshot' })
  lvl.link(entered, ifNone, 250)
  lvl.link(created, ifNone)
}

/** How long after the last player's arrival the opening screen shows: their character window closes first. */
const OPENING_DELAY_MS = 1000
/** No wider than the widest sensors of the stock levels (1024 x 1200). */
const OPENING_AREA = 1024

/**
 * Show a popup once per campaign, as soon as the whole party stands in its
 * start level. Not on entry or on the first created character: both come while
 * others are still making theirs, and a popup opens on every machine, so it
 * would cover their window (`OpenPopupWindow`, by code). A party that never
 * stands together here just doesn't see it; nothing waits for it.
 */
export function addOpening(lvl: Hw2Level, gui: string, shownFlag: string, at: Point): void {
  const spawn = lvl.scripts.find((s) => s.cls === 'LevelStart' && !s.params.some((p) => p.name === 'StartID'))
  if (spawn === undefined) throw new Error('addOpening: the level has no default LevelStart')
  const sensor = lvl.addRectSensor(spawn.x, spawn.y, OPENING_AREA, OPENING_AREA)
  const popup = lvl.addScript('OpenPopupWindow', at.x + 96, at.y, [P.str('Filename', gui)], { label: 'opening' })
  const mark = lvl.addScript('SetFlag', at.x + 64, at.y, [P.str('Flag', shownFlag), P.int('State', FLAG_RUN)], { label: 'opening: shown' })
  lvl.link(mark, popup, OPENING_DELAY_MS)
  const ifNew = lvl.addScript('CheckFlag', at.x + 32, at.y, [P.str('Flag', shownFlag), P.ids('OnFalse', [mark.id])], { label: 'opening: new?' })
  lvl.addScript('AllPlayersAreaTrigger', at.x, at.y, [P.ids('Areas', [sensor.id]), P.ids('OnAllEntered', [ifNew.id])], { label: 'opening: everyone is here' })
}

/**
 * Start the first main quest in a campaign's start level: on
 * `PlayerCreatedCharacter` (event 10, P1), and on entry as well, because with
 * persistent characters an existing character never fires event 10. Both go
 * through `CheckQuest{Inactive}`, so a quest already under way is never
 * restarted (M2, IN-GAME).
 */
export function addFirstQuestStart(lvl: Hw2Level, questId: string, at: Point): void {
  const start = lvl.addScript('SetQuest', at.x + 64, at.y, [P.str('QuestID', questId), P.int('State', QUEST_ACTIVE), P.bool('ForceSet', true)])
  const ifNew = lvl.addScript('CheckQuest', at.x + 32, at.y, [P.str('QuestID', questId), P.int('State', QUEST_INACTIVE), P.ids('OnTrue', [start.id])])
  const created = lvl.addScript('GameEventTrigger', at.x, at.y, [P.int('Event', EVENT_CREATED_CHARACTER)], { label: 'created character' })
  const entered = lvl.addScript('GameEventTrigger', at.x, at.y + 48, [P.int('Event', EVENT_LEVEL_ENTERED)], { label: 'first quest' })
  lvl.link(created, ifNew)
  lvl.link(entered, ifNew, 250)
}
