import { Hw2Level, P } from '../hw2/model'
import type { Hw2Script } from '../hw2/model'
import { shopRef } from '../catalog/assets'
import type { ExitTarget } from './caveFloor'
import {
  FLAG_RUN,
  FLOAT_HINT,
  ICON_GENERIC,
  ICON_SHOP,
  QUEST_INACTIVE,
  RESPAWN_TOWN,
  WAYPOINT_NPC,
  addGuidance,
  addLight,
  addUseSpot,
  paintWalledArea,
  px,
  rect
} from './common'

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
 * - a waystone (`AllPlayersTravel`) whose destinations unlock per act (G6, G7);
 * - the act entrance (`exit_hole`), the way forward.
 *
 * The layout is fixed: it never grows with the number of acts or floors
 * (CLAUDE.md invariant 10). Pure, no RNG.
 */

export const TOWN_RETURN_START = 'town-return'
export const FROM_START = 'from_start'
export const FROM_ACT = 'from_act'

export interface TownSpec {
  title: string
  text: string
  /** `.lang` reference for the respawn point (and revive button) */
  respawnName: string
  /** Run flag set on entry (the "find the town" mission) */
  reachedFlag: string
  questGiver: { unit: string; label: string; markWhileInactive: string }
  /**
   * `keeper`: the shopkeeper NPC behind the counter, whose dialog opens the same shop (M5: a bare stall wasn't obvious).
   * `tiers`: stock shops lowest first, each unlocked by a Run flag (null = from the start); the stall opens the highest unlocked.
   */
  shop: { title: string; description: string; keeper: string; tiers: Array<{ shopId: string; flag: string | null }> }
  waystoneAgency: string
  entrance: ExitTarget & { label: string; resetLevel: boolean }
}

const W = 48
const H = 40
const T = {
  entrance: [24, 7],
  fromAct: [24, 10],
  waystone: [37, 9],
  shop: [11, 11],
  giver: [18, 19],
  well: [31, 20],
  townReturn: [24, 26],
  fromStart: [24, 34]
} as const
const at = (k: keyof typeof T): { x: number; y: number } => ({ x: px(T[k][0]), y: px(T[k][1]) })

const WALLS = 'hedge_trimmed'
const GROUND = 'tilesets/grass_1_default.tileset'
const PLAZA = 'tilesets/stone_cobble.tileset'
const COUNTER = 'doodads/generic/counter_wood.unit'
const WELL = 'doodads/generic/well.unit'
const OBELISK = 'doodads/generic/obelisk.unit'
const HOLE = 'doodads/generic/exit_hole.unit'

const WARM: [number, number, number, number] = [0.55, 0.42, 0.25, 0]
const COOL: [number, number, number, number] = [0.35, 0.4, 0.5, 0]

export function townSize(): { width: number; height: number } {
  return { width: W, height: H }
}

export function buildTown(spec: TownSpec): Hw2Level {
  const lvl = new Hw2Level('effects/env/outside.env')
  lvl.gameMode = { cls: 'WorldGameMode', defaultRegion: 'his_town_haart' }
  paintWalledArea(lvl, W, H, { floor: GROUND, walls: WALLS, inner: { tileset: PLAZA, tiles: rect(5, 5, W - 6, H - 5) } })

  // --- starts, respawn, guidance --------------------------------------------------
  const ret = at('townReturn')
  lvl.addScript('LevelStart', at('fromStart').x, at('fromStart').y, [], { label: 'new game' })
  lvl.addScript('LevelStart', at('fromStart').x, at('fromStart').y, [P.str('StartID', FROM_START)], { label: FROM_START })
  lvl.addScript('LevelStart', ret.x, ret.y, [P.str('StartID', TOWN_RETURN_START)], { label: TOWN_RETURN_START })
  lvl.addScript('LevelStart', at('fromAct').x, at('fromAct').y, [P.str('StartID', FROM_ACT)], { label: FROM_ACT })

  const entrance = at('entrance')
  const { entered } = addGuidance(
    lvl,
    { title: spec.title, text: spec.text, reveal: { x: px(W / 2), y: px(H / 2), radius: 1200 }, forward: entrance },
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
  const npc = lvl.addUnit(spec.questGiver.unit, giver.x, giver.y)
  addLight(lvl, giver.x, giver.y, WARM, 160)
  const marker = lvl.addScript('WaypointAdd', giver.x, giver.y - 32, [P.str('Sprite', WAYPOINT_NPC), P.ids('AttachTo', [npc.id])], {
    label: spec.questGiver.label
  })
  const markIf = lvl.addScript('CheckQuest', giver.x + 48, giver.y - 32, [
    P.str('QuestID', spec.questGiver.markWhileInactive),
    P.int('State', QUEST_INACTIVE),
    P.ids('OnTrue', [marker.id])
  ])
  lvl.link(entered, markIf)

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

  // --- the waystone: one object, one destination per checkpoint (unlocked by flags) ----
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
  lvl.addScript(
    'AllPlayersLevelExit',
    entrance.x + 48,
    entrance.y + 48,
    [
      P.ids('Areas', [holeSensor.id]),
      P.str('Level', spec.entrance.level),
      P.str('StartID', spec.entrance.startId),
      P.float('TimeTravelHours', 0),
      ...(spec.entrance.resetLevel ? [P.bool('ResetLevel', true)] : [])
    ],
    { label: spec.entrance.label }
  )
  const near = lvl.addCircleSensor(entrance.x, entrance.y, 56)
  const approach: Hw2Script = lvl.addScript('AreaTrigger', entrance.x + 96, entrance.y, [P.ids('Areas', [near.id])])
  const hint = lvl.addScript('ShowFloatingText', entrance.x, entrance.y - 24, [P.str('Text', spec.entrance.label), P.int('FloatingType', FLOAT_HINT)])
  lvl.link(approach, hint)

  // a lamp on each side of the arrival road
  for (const dx of [-3, 3]) addLight(lvl, at('fromStart').x + px(dx), at('fromStart').y, WARM, 160)
  return lvl
}
