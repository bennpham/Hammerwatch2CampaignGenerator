import { Hw2Level, P } from '../hw2/model'
import type { Hw2Script } from '../hw2/model'
import { shopRef } from '../catalog/assets'
import type { ExitTarget } from './caveFloor'
import {
  EVENT_QUEST_STARTED,
  FLAG_RUN,
  FLOAT_HINT,
  ICON_GENERIC,
  ICON_SHOP,
  QUEST_FINISHED,
  QUEST_INACTIVE,
  RESPAWN_TOWN,
  TOGGLE_DISABLE,
  TOGGLE_ENABLE,
  WAYPOINT_NPC,
  addGuidance,
  addLight,
  addUseSpot,
  addWallRing,
  alwaysShown,
  paintWalledArea,
  px,
  rect
} from './common'
import type { Point } from './common'
import { SIEGE_ENV, addCornerFires, addRaids, addTownFires } from './siege'
import type { Raid } from './siege'
import { addStash } from './stash'
import type { StashSpec } from './stash'

/**
 * The town hub (hub model A, M1 size): a walled plaza, `WorldGameMode` with
 * `outside.env` (day/night is cosmetic; nothing here depends on the hour).
 *
 * - a **Town** respawn point at `town-return`, set on every entry, named by a
 *   `.lang` key so the revive button shows it (L4);
 * - the quest giver (our own NPC wrapper), with a marker on it while it has
 *   something for the party (G8);
 * - a well (`PotionRefill`), one shop stall (`ShopArea` on a stock shop) with
 *   a shopkeeper NPC behind it whose dialog opens the same shop;
 * - a waystone (`AllPlayersTravel`) whose destinations unlock per act and per
 *   checkpoint (G6, G7);
 * - three townsfolk (catalog/townsfolk.ts): chatter, and side quests;
 * - the act entrance (`exit_hole`), the way forward: into the furthest act
 *   that is open, so nobody walks back through an act they've finished.
 *
 * The layout is fixed: it never grows with the number of acts or floors
 * (CLAUDE.md invariant 10). Pure, no RNG.
 *
 * Where things stand comes from a `TownLayout`: our own square, or a stock
 * town (`catalog/stockTowns.ts`). For a stock town this builds the services
 * and the hedge only; the installer adds the scenery from the user's own game
 * files (`hw2/townImport.ts`).
 */

/** A town the generator builds itself, in 16-px tiles. */
export interface TownGround {
  width: number
  height: number
  env: string
  ground: string
  plaza: string
  plazaTiles: Array<[number, number]>
  walls: string
  /** tiles left unpainted: a house brings its own floor */
  bare?: (x: number, y: number) => boolean
  houses: ReadonlyArray<{ path: string } & Point>
  props: ReadonlyArray<{ path: string } & Point>
}

/** Where a town's services stand, in pixels. */
export interface TownLayout {
  /** `tweak/regions.sval` id: music and ambience */
  region: string
  /** a stock town's play area, which the hedge closes off; null for a town of our own */
  area: { x0: number; y0: number; x1: number; y1: number } | null
  /** a town of our own: its ground, walls and houses */
  built?: TownGround
  /** the last sentence of the arrival announcement: which way is down */
  wayText: string
  /** where the hole is, in the quest giver's words */
  wayWords: string
  entrance: Point
  fromAct: Point
  waystone: Point
  shop: Point
  giver: Point
  well: Point
  townReturn: Point
  fromStart: Point
  /** the trainer, when there is one */
  trainer: Point
  /** the townsfolk: clear of every path from an arrival to the services */
  folk: readonly Point[]
  /** where the gear of an exiled party is hidden (exile.ts); only the main town has any */
  stash?: readonly Point[]
}

export const TOWN_RETURN_START = 'town-return'
export const FROM_START = 'from_start'
export const FROM_ACT = 'from_act'

/** A townsperson and the jobs they can offer, in the order their dialog tries them (newest act first). */
export interface TownFolk {
  unit: string
  name: string
  jobs: ReadonlyArray<{ questId: string; /** the Run flag that opens the job's act; null = always open */ openFlag: string | null }>
}

export interface TownSpec {
  title: string
  text: string
  /** `.lang` reference for the respawn point (and revive button) */
  respawnName: string
  /** Run flag set on entry (the "find the town" mission) */
  reachedFlag: string
  /** `markWhileInactive`: the quest the giver is marked for; null when it has none here */
  questGiver: { unit: string; label: string; markWhileInactive: string | null }
  /**
   * `keeper`: the shopkeeper NPC behind the counter, whose dialog opens the same shop (M5: a bare stall wasn't obvious).
   * `tiers`: stock shops lowest first, each unlocked by a Run flag (null = from the start); the stall opens the highest unlocked.
   */
  shop: { title: string; description: string; keeper: string; tiers: Array<{ shopId: string; flag: string | null }> }
  waystoneAgency: string
  /** the trainer's unit; none by default */
  trainer?: string
  /** the townsfolk, up to one per spot in `FOLK_AT` */
  folk: readonly TownFolk[]
  /** where the hole leads, act 1 first; `flag` is the Run flag that opens a later act (null for act 1) */
  entrances: ReadonlyArray<ExitTarget & { label: string; resetLevel: boolean; flag: string | null }>
  /** the exiled party's gear, hidden in `layout.stash` */
  stash?: StashSpec
  /** the burning town: the raids on it, act by act; none by default */
  raids?: readonly Raid[]
  /** with `raids`: our fire unit (`hw2/fireFiles.ts`) */
  fire?: string
}

/** Every spot of a town somebody has to stand on, arrive at or use; with `stash`, the hidden gear's too. */
export function townSpots(l: TownLayout, stash = false): Point[] {
  return [l.entrance, l.fromAct, l.waystone, l.shop, { x: l.shop.x, y: l.shop.y + 28 }, l.giver, l.well, l.townReturn, l.fromStart, l.trainer, ...l.folk, ...(stash ? (l.stash ?? []) : [])]
}

const W = 48
const H = 40
const tile = (x: number, y: number): Point => ({ x: px(x), y: px(y) })

const WALLS = 'hedge_trimmed'
const GROUND = 'tilesets/grass_1_default.tileset'
const PLAZA = 'tilesets/stone_cobble.tileset'

/** Our own town: a hedged square with a cobbled plaza. */
export const SQUARE_TOWN: TownLayout = {
  region: 'his_town_haart',
  area: null,
  built: { width: W, height: H, env: 'effects/env/outside.env', ground: GROUND, plaza: PLAZA, plazaTiles: rect(5, 5, W - 6, H - 5), walls: WALLS, houses: [], props: [] },
  wayText: 'The way down is north.',
  wayWords: 'north of the plaza',
  entrance: tile(24, 7),
  fromAct: tile(24, 10),
  waystone: tile(37, 9),
  shop: tile(11, 11),
  giver: tile(18, 19),
  well: tile(31, 20),
  townReturn: tile(24, 26),
  fromStart: tile(24, 34),
  trainer: tile(33, 32),
  folk: [tile(11, 25), tile(37, 25), tile(16, 32)],
  stash: [tile(7, 33), tile(42, 15), tile(41, 34)]
}

/** the hedge round a stock town's play area */
const RING = 'hedge_rough'
const COUNTER = 'doodads/generic/counter_wood.unit'
const WELL = 'doodads/generic/well.unit'
const OBELISK = 'doodads/generic/obelisk.unit'
const HOLE = 'doodads/generic/exit_hole.unit'

const WARM: [number, number, number, number] = [0.55, 0.42, 0.25, 0]
const COOL: [number, number, number, number] = [0.35, 0.4, 0.5, 0]

export function townSize(): { width: number; height: number } {
  return { width: W, height: H }
}

/** how close a player comes before a job's floating text shows, in px */
const JOB_TEXT_RADIUS = 72

interface NpcMarker {
  /** run to put the marker up */
  show: Hw2Script
  /** run to take it down */
  hide: Hw2Script
  at: Point
}

/**
 * A marker over an NPC's head: a waypoint that shows from anywhere in town
 * and up close, and optionally a floating text whenever somebody walks up.
 * The game's own overhead icon for a job on offer is a 13×19 px green "?"
 * (`special/questicon.inc`, scene `q`), easy to miss (hw2cg_96). It sits at
 * a fixed point rather than on the unit: our NPCs never move, and a waypoint
 * attached to one is drawn over their feet.
 */
function addNpcMarker(lvl: Hw2Level, at: Point, label: string, text: string | null): NpcMarker {
  const add = lvl.addScript('WaypointAdd', at.x, at.y - 56, [P.str('Sprite', WAYPOINT_NPC), ...alwaysShown()], { label })
  const remove = lvl.addScript('WaypointRemove', at.x + 32, at.y - 56, [P.ids('AddScripts', [add.id])], { label: `${label}: unmark` })
  if (text === null) return { show: add, hide: remove, at }
  const near = lvl.addCircleSensor(at.x, at.y, JOB_TEXT_RADIUS)
  const approach = lvl.addScript('AreaTrigger', at.x - 32, at.y - 56, [P.ids('Areas', [near.id])], { enabled: false })
  const say = lvl.addScript('ShowFloatingText', at.x, at.y - 40, [P.str('Text', text), P.int('FloatingType', FLOAT_HINT)])
  lvl.link(approach, say)
  const on = lvl.addScript('ToggleScripts', at.x - 32, at.y - 88, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [approach.id])])
  const off = lvl.addScript('ToggleScripts', at.x + 32, at.y - 88, [P.int('State', TOGGLE_DISABLE), P.ids('Scripts', [approach.id])])
  lvl.link(add, on)
  lvl.link(remove, off)
  return { show: add, hide: remove, at }
}

function checkQuest(lvl: Hw2Level, at: Point, questId: string, state: number, onTrue: Hw2Script | null, onFalse: Hw2Script | null): Hw2Script {
  return lvl.addScript(
    'CheckQuest',
    at.x,
    at.y,
    [P.str('QuestID', questId), P.int('State', state), ...(onTrue !== null ? [P.ids('OnTrue', [onTrue.id])] : []), ...(onFalse !== null ? [P.ids('OnFalse', [onFalse.id])] : [])],
    { label: questId }
  )
}

/** Take a marker down the moment its quest starts. */
function unmarkOnStart(lvl: Hw2Level, marker: NpcMarker, questId: string): void {
  const started = lvl.addScript('GameEventTrigger', marker.at.x + 64, marker.at.y - 56, [P.int('Event', EVENT_QUEST_STARTED), P.str('ID', questId)], { label: `taken: ${questId}` })
  lvl.link(started, marker.hide)
}

/**
 * Mark a townsperson while they have a job on offer. Follows their dialog,
 * which shows its first showable prompt: of the jobs whose act is open, newest
 * first, the first unfinished one counts. Not taken yet: marked. Under way:
 * not marked, and no older job is offered either. Returns the first check, to
 * run on every entry; acts only open, and jobs only finish, outside town.
 */
function addJobMarker(lvl: Hw2Level, at: Point, f: TownFolk): Hw2Script | null {
  if (f.jobs.length === 0) return null
  const marker = addNpcMarker(lvl, at, `${f.name}: a job`, 'Has a job for you!')
  let next: Hw2Script | null = null
  // built last job first: each falls back to the one after it
  for (const [i, job] of [...f.jobs.entries()].reverse()) {
    const y = at.y + 48 + 32 * i
    const offered = checkQuest(lvl, { x: at.x + 96, y }, job.questId, QUEST_INACTIVE, marker.show, null)
    const open: Hw2Script = checkQuest(lvl, { x: at.x + 64, y }, job.questId, QUEST_FINISHED, next, offered)
    next =
      job.openFlag === null
        ? open
        : lvl.addScript('CheckFlag', at.x + 32, y, [P.str('Flag', job.openFlag), P.ids('OnTrue', [open.id]), ...(next !== null ? [P.ids('OnFalse', [next.id])] : [])], { label: job.openFlag })
    unmarkOnStart(lvl, marker, job.questId)
  }
  return next
}

export function buildTown(spec: TownSpec, layout: TownLayout = SQUARE_TOWN): Hw2Level {
  const at = (k: 'entrance' | 'fromAct' | 'waystone' | 'shop' | 'giver' | 'well' | 'townReturn' | 'fromStart'): Point => layout[k]
  const { area, built } = layout
  const lvl = new Hw2Level(spec.raids !== undefined ? SIEGE_ENV : (built?.env ?? 'effects/env/outside.env'))
  lvl.gameMode = { cls: 'WorldGameMode', defaultRegion: layout.region }
  if (built !== undefined) {
    paintWalledArea(lvl, built.width, built.height, { floor: built.ground, walls: built.walls, inner: { tileset: built.plaza, tiles: built.plazaTiles }, bare: built.bare })
    for (const h of built.houses) lvl.prefabs.push({ path: h.path, x: h.x, y: h.y })
    for (const p of built.props) lvl.addUnit(p.path, p.x, p.y)
  }
  if (area !== null) addWallRing(lvl, area, RING)
  const middle = area !== null ? { x: (area.x0 + area.x1) / 2, y: (area.y0 + area.y1) / 2 } : { x: px((built?.width ?? W) / 2), y: px((built?.height ?? H) / 2) }

  // --- starts, respawn, guidance --------------------------------------------------
  const ret = at('townReturn')
  lvl.addScript('LevelStart', at('fromStart').x, at('fromStart').y, [], { label: 'new game' })
  lvl.addScript('LevelStart', at('fromStart').x, at('fromStart').y, [P.str('StartID', FROM_START)], { label: FROM_START })
  lvl.addScript('LevelStart', ret.x, ret.y, [P.str('StartID', TOWN_RETURN_START)], { label: TOWN_RETURN_START })
  lvl.addScript('LevelStart', at('fromAct').x, at('fromAct').y, [P.str('StartID', FROM_ACT)], { label: FROM_ACT })

  const entrance = at('entrance')
  const { entered } = addGuidance(
    lvl,
    { title: spec.title, text: spec.text, reveal: { ...middle, radius: 1200 }, forward: entrance },
    { x: ret.x - 160, y: ret.y }
  )
  const respawn = lvl.addScript('SetRespawnPoint', ret.x - 128, ret.y + 48, [
    P.str('SpawnId', TOWN_RETURN_START),
    P.int('SpawnpointType', RESPAWN_TOWN),
    P.str('Name', spec.respawnName)
  ])
  lvl.link(entered, respawn)
  const reached = lvl.addScript('SetFlag', ret.x - 128, ret.y + 96, [P.str('Flag', spec.reachedFlag), P.int('State', FLAG_RUN)], { label: spec.reachedFlag })
  lvl.link(entered, reached)

  // --- the quest giver, marked while the next quest is still to be taken ---------
  const giver = at('giver')
  lvl.addUnit(spec.questGiver.unit, giver.x, giver.y)
  addLight(lvl, giver.x, giver.y, WARM, 160)
  const { markWhileInactive } = spec.questGiver
  if (markWhileInactive !== null) {
    const giverMark = addNpcMarker(lvl, giver, spec.questGiver.label, null)
    lvl.link(entered, checkQuest(lvl, { x: giver.x + 48, y: giver.y - 32 }, markWhileInactive, QUEST_INACTIVE, giverMark.show, null))
    unmarkOnStart(lvl, giverMark, markWhileInactive)
  }

  // --- the townsfolk; a marker says who has a job ------------------------------------
  spec.folk.forEach((f, i) => {
    const { x, y } = layout.folk[i]
    lvl.addUnit(f.unit, x, y)
    addLight(lvl, x, y, WARM, 160)
    const first = addJobMarker(lvl, { x, y }, f)
    if (first !== null) lvl.link(entered, first)
  })

  if (spec.trainer !== undefined) {
    const { x, y } = layout.trainer
    lvl.addUnit(spec.trainer, x, y)
    addLight(lvl, x, y, WARM, 160)
  }

  // --- shop stall -------------------------------------------------------------------
  const shop = at('shop')
  lvl.addUnit(COUNTER, shop.x, shop.y, { start: { kind: 'string', value: 'h_open' } })
  lvl.addUnit(spec.shop.keeper, shop.x, shop.y - 20)
  addLight(lvl, shop.x, shop.y + 8, WARM)
  const shopUse = addUseSpot(lvl, shop.x, shop.y + 28, 20, ICON_SHOP, spec.shop.title)
  // built lowest tier first: each locked tier's CheckFlag falls back (OnFalse)
  // to the chain below it, so the chain's head checks the highest tier
  let head: Hw2Script | null = null
  spec.shop.tiers.forEach((tier, i) => {
    const area = lvl.addScript('ShopArea', shop.x + 64, shop.y + 28 + 48 * i, [
      P.str('Shop', shopRef(tier.shopId)),
      P.str('Title', spec.shop.title),
      P.str('Description', spec.shop.description),
      P.target('#Player', shopUse.id, 'User')
    ])
    if (tier.flag === null) {
      head = area
      return
    }
    head = lvl.addScript('CheckFlag', shop.x + 32, shop.y + 28 + 48 * i, [
      P.str('Flag', tier.flag),
      P.ids('OnTrue', [area.id]),
      ...(head !== null ? [P.ids('OnFalse', [(head as Hw2Script).id])] : [])
    ])
  })
  if (head !== null) lvl.link(shopUse, head)

  // --- the well: refill potions -------------------------------------------------------
  const well = at('well')
  lvl.addUnit(WELL, well.x, well.y)
  addLight(lvl, well.x, well.y, COOL)
  const wellUse = addUseSpot(lvl, well.x, well.y + 20, 28, ICON_GENERIC, 'refill potions')
  const refill = lvl.addScript('PotionRefill', well.x + 64, well.y + 20, [P.int('State', 1), P.target('#PlayerTarget', wellUse.id, 'User')])
  lvl.link(wellUse, refill)

  // --- the waystone: one object, its destinations unlocked by flags ----------------
  const stone = at('waystone')
  lvl.addUnit(OBELISK, stone.x, stone.y, { start: { kind: 'string', value: 'on' } })
  addLight(lvl, stone.x, stone.y, COOL)
  const stoneSensor = lvl.addCircleSensor(stone.x, stone.y + 16, 36)
  lvl.addScript('AllPlayersTravel', stone.x + 32, stone.y + 48, [P.str('TravelAgencyID', spec.waystoneAgency), P.ids('Areas', [stoneSensor.id])], {
    label: 'waystone'
  })

  // --- the act entrance ------------------------------------------------------------------
  lvl.addUnit(HOLE, entrance.x, entrance.y, { start: { kind: 'string', value: 'hole_rope' } })
  addLight(lvl, entrance.x, entrance.y - 8, WARM)
  const holeSensor = lvl.addCircleSensor(entrance.x, entrance.y, 20)
  const near = lvl.addCircleSensor(entrance.x, entrance.y, 56)
  const approach: Hw2Script = lvl.addScript('AreaTrigger', entrance.x + 96, entrance.y, [P.ids('Areas', [near.id])])
  // One exit and one hint per act on the same hole; only one act's pair is enabled, act 1's to begin
  // with (Player.GetTopUsable skips a disabled exit). A row of scripts per act, east of the hole.
  const ways = spec.entrances.map((e, i) => {
    const y = entrance.y + 48 * (i + 1)
    const enabled = i === 0
    const exit = lvl.addScript(
      'AllPlayersLevelExit',
      entrance.x + 48,
      y,
      [
        P.ids('Areas', [holeSensor.id]),
        P.str('Level', e.level),
        P.str('StartID', e.startId),
        P.float('TimeTravelHours', 0),
        ...(e.resetLevel ? [P.bool('ResetLevel', true)] : [])
      ],
      { enabled, label: e.label }
    )
    const hint = lvl.addScript('ShowFloatingText', entrance.x, entrance.y - 24, [P.str('Text', e.label), P.int('FloatingType', FLOAT_HINT)], { enabled })
    lvl.link(approach, hint)
    return { flag: e.flag, y, ids: [exit.id, hint.id] }
  })
  // on every entry, the furthest open act takes the hole over: each check falls back (OnFalse) to the act before it
  let furthest: Hw2Script | null = null
  ways.forEach((way, i) => {
    if (way.flag === null) return
    const others = ways.filter((_, j) => j !== i).flatMap((w) => w.ids)
    const on = lvl.addScript('ToggleScripts', entrance.x + 128, way.y, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', way.ids)])
    const off = lvl.addScript('ToggleScripts', entrance.x + 160, way.y, [P.int('State', TOGGLE_DISABLE), P.ids('Scripts', others)])
    furthest = lvl.addScript(
      'CheckFlag',
      entrance.x + 96,
      way.y,
      [P.str('Flag', way.flag), P.ids('OnTrue', [on.id, off.id]), ...(furthest !== null ? [P.ids('OnFalse', [(furthest as Hw2Script).id])] : [])],
      { label: `hole: act ${i + 1}` }
    )
  })
  if (furthest !== null) lvl.link(entered, furthest)

  const found = spec.stash !== undefined && layout.stash !== undefined ? addStash(lvl, spec.stash, layout.stash, entered) : null
  if (spec.raids !== undefined && spec.fire !== undefined) {
    // a stock town's houses arrive with its scenery, and are lit then
    if (built !== undefined) {
      addTownFires(lvl, built.houses, townSpots(layout, spec.stash !== undefined), middle, spec.fire)
      addCornerFires(lvl, built.width, built.height)
    }
    const first = addRaids(lvl, spec.raids, entrance, at('fromAct'), entered)
    // they come when the party has its gear back
    if (found !== null) lvl.link(found, first, 1000)
  }

  // a lamp on each side of the arrival road
  for (const dx of [-3, 3]) addLight(lvl, at('fromStart').x + px(dx), at('fromStart').y, WARM, 160)
  return lvl
}
