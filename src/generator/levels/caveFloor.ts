import { Hw2Level, P } from '../hw2/model'
import type { Hw2Script } from '../hw2/model'
import { RANDOM_CAVE_EXIT_SETUP, roomPackSpots, roomQuestSpots, secondExitSpots } from '../catalog/randomCave'
import type { RoomSize, SecondExit } from '../catalog/randomCave'
import type { FloorTheme, Tier } from '../catalog/themes'
import { FLAG_RUN, addFinishQuest, addFirstQuestStart, addGuidance } from './common'
import type { Guidance, Point } from './common'
import { addFloorSideQuest } from './sideQuests'
import { MAX_FLOOR_FRONTS, addFront, spreadFronts } from './war'
import type { WarSpec } from './war'
import { MAIN_PACKS_MS, MIX_RADIUS, addMixAreas, mixAreas } from './mixed'
import type { MixArea, MixSpec, PackSpot } from './mixed'
import type { FloorSideQuest } from './sideQuests'

/**
 * One act floor on the game's own random-cave system, ported from the
 * archived `floors/randomCaveFloor.ts` (a parameterised copy of the stock
 * chained caves `blackbarrow/cave_a → cave_a_2 → cave_a_3`). The level holds
 * no tiles or walls of its own:
 *
 * - `SpawnPrefab` of ONE room (`levels/_random/<set>/<size>/…pfb`), chosen by
 *   the generator rather than by the stock `PrefabPicker`, so it knows where
 *   the room's deeper exits are;
 * - `GlobalEvent theme_*` and `tier_*`, `PlaceEnemies{Race}`, loot and secrets;
 * - the main exits (at the arrival point, from `randomcave_exit_setup.pfb`)
 *   retargeted to `up`;
 * - the deeper exit: the chosen one is revealed with an `ExecuteScriptsRanged`
 *   on its `show_secondary_exit` link (falling back to the stock random
 *   reveal if that finds nothing) and every `secondary_entrance_exit` is
 *   retargeted to `down`, with `ResetLevel` when `down` is a boss arena;
 * - the lever gates of a prison floor opened on arrival;
 * - guidance: announcement, minimap reveal, and the waypoint on that exit's
 *   door.
 */

export interface ExitTarget {
  level: string
  startId: string
}

export interface CaveFloorSpec {
  theme: FloorTheme
  /** room prefab path */
  room: string
  size: RoomSize
  /** the deeper exit to reveal (one of the room's) */
  exit: SecondExit
  tier: Tier
  race: string
  /** chance the room's reward and secret spots fire at all (stock: 0.75) */
  lootChance: number
  /**
   * where the main exits at the arrival point lead; null leaves them shut (the
   * prison-escape start, which has no way back up)
   */
  up: ExitTarget | null
  down: ExitTarget & { resetLevel?: boolean }
  /** a campaign's start level: a default LevelStart on the stock arrival point, and the first main quest */
  start?: { firstQuest: string }
  /** Run flags set on every entry (act reached) */
  setFlags: string[]
  /** quests finished on entry if they aren't yet: the town quest on act 1's way in, for a party that walked past the giver */
  finishQuests?: readonly string[]
  /** hunts and finds with their target on this floor */
  sideQuests?: readonly FloorSideQuest[]
  /** total war: fronts on the room's free quest spots */
  war?: WarSpec
  /** mixed enemies: other races among the packs */
  mix?: MixSpec
  announce: { title: string; text: string }
}

/** Stock caps per size on how many reward / secret spots fire (`MinMaxRandomCount`). */
export const LOOT_CAPS: Record<RoomSize, { rewards: number; secrets: number }> = {
  small: { rewards: 1, secrets: 1 },
  medium: { rewards: 3, secrets: 2 },
  large: { rewards: 5, secrets: 3 }
}

/** How far from a `show_secondary_exit` link the ranged reveal reaches; rooms keep their exits far apart. */
const REVEAL_RADIUS = 40
/** Minimap reveal around the room origin: the biggest stock rooms stay within ~1500 px. */
const REVEAL_MINIMAP = 3000
/**
 * When the lever gates open, after `_autostart` (500 ms): the pieces spawn from
 * 25 ms on, and swap their unneeded key doors for plain ones at 1100 ms.
 */
const GATES_DELAY = 700

export function buildCaveFloor(spec: CaveFloorSpec): Hw2Level {
  const lvl = new Hw2Level(spec.theme.environment)
  lvl.gameMode = { cls: 'DungeonGameMode', defaultRegion: spec.theme.region }
  const on = onEvent(lvl)

  // --- startup chain (level_setup.pfb fires these events in order) ---------
  // the room ships wall torches; stock random caves remove them (lit by the env)
  const autostart = on('_autostart', 0, -48)
  const noTorches = lvl.addScript('DestroyUnitsRange', 0, 16, [P.str('UnitType', 'doodads/lamps/torch_default.unit'), P.int('Radius', 4000)], {
    label: 'notorches'
  })
  lvl.link(autostart, noTorches)

  const theme = lvl.addScript('GlobalEvent', 384, -512, [P.str('EventName', spec.theme.themeEvent)], { label: spec.theme.themeEvent })
  lvl.link(on('start_theme', 384, -608), theme)
  const areas = floorMixAreas(
    spec,
    roomPackSpots(spec.room).map((s) => ({ x: s.x, y: s.y, radius: Math.max(s.reach + 16, MIX_RADIUS) }))
  )
  const enemies = addTierAndEnemies(lvl, spec.tier, spec.race, areas.length > 0)

  // --- the room ---------------------------------------------------------------
  const sizeLink = lvl.addScript('ScriptLink', 0, 176, [], { executeOnStart: true, label: spec.size })
  const spawnRoom = lvl.addScript('SpawnPrefab', 0, 0, [P.str('Prefab', spec.room)], { label: spec.size })
  lvl.link(sizeLink, spawnRoom)

  // --- loot & secrets: enabled once the room exists
  addLoot(lvl, spec.size, spec.lootChance, spawnRoom)

  openLeverGates(lvl, spec.theme, autostart)

  // --- main exits (arrival point): enable all four, point them back up -------
  if (spec.up !== null) addMainExits(lvl, spec.up, on)
  if (spec.start !== undefined) {
    // randomcave_exit_setup.pfb's own LevelStart (random-instance) is at its origin, which is ours
    lvl.addScript('LevelStart', 0, 0, [], { label: 'new game' })
    addFirstQuestStart(lvl, spec.start.firstQuest, { x: -480, y: 96 })
  }

  // --- the deeper exit: reveal the chosen one, point every one down ------------
  addDeeperExit(lvl, spec)

  // --- guidance and progress flags ---------------------------------------------
  const spots = secondExitSpots(spec.exit)
  const fronts = addFloorGoals(lvl, spec, {
    reveal: { x: 0, y: 0, radius: REVEAL_MINIMAP },
    forward: { x: spots.door[0], y: spots.door[1] },
    spots: roomQuestSpots(spec.room)
  })
  addMixAreas(lvl, enemies, 0, areas, fronts)

  lvl.prefabs.push({ path: LEVEL_SETUP, x: 0, y: -544 }, { path: RANDOM_CAVE_EXIT_SETUP, x: 0, y: 0 })
  return lvl
}

/** Fires the events below in order; its nodes reach triggers within 12 px, so those have fixed places. */
export const LEVEL_SETUP = 'prefabs/system/level_setup.pfb'

/** Adds a listener for an event of `level_setup.pfb`. */
export function onEvent(lvl: Hw2Level): (event: string, x: number, y: number) => Hw2Script {
  return (event, x, y) => lvl.addScript('GlobalEventTrigger', x, y, [P.str('EventName', event)], { label: event })
}

/** Where a floor's other races stand: away from a hunt's quarry. */
export function floorMixAreas(spec: Pick<CaveFloorSpec, 'mix' | 'sideQuests'>, spots: readonly PackSpot[]): MixArea[] {
  return spec.mix === undefined ? [] : mixAreas(spec.mix, spots, (spec.sideQuests ?? []).filter((q) => q.kind === 'hunt').map((q) => q.at))
}

/** The floor's tier (loot tables listen for it) and its race in every `EnemyPlacement`, or (`mixed`) in those the other races leave. Returns what starts the enemies. */
export function addTierAndEnemies(lvl: Hw2Level, tierId: Tier, race: string, mixed = false): Hw2Script {
  const on = onEvent(lvl)
  const tier = lvl.addScript('GlobalEvent', -128, -512, [P.str('EventName', `tier_${tierId}`)], { label: `tier_${tierId}` })
  lvl.link(on('start_variation', -128, -608), tier)
  const place = lvl.addScript('PlaceEnemies', -384, -512, [P.int('Radius', 9999), P.str('Race', race)])
  const start = on('start_enemies', -384, -608)
  lvl.link(start, place, mixed ? MAIN_PACKS_MS : 0)
  return start
}

/** Some of the floor's reward and secret spots, as many as the stock caps for its size allow, on start_items / start_option. */
export function addLoot(lvl: Hw2Level, size: RoomSize, chance: number, room: Hw2Script): void {
  const on = onEvent(lvl)
  const caps = LOOT_CAPS[size]
  const rewardSpots = lvl.addScript(
    'QueryWorldScriptsRange',
    -544,
    -512,
    [P.int('Radius', 9999), P.str('ScriptComment', 'spawn_level_random_reward'), P.bool('RequireComment', true), P.str('Type', 'ScriptLink')],
    { label: 'spawn_level_random_reward' }
  )
  const secretSpots = lvl.addScript(
    'QueryWorldScriptsRange',
    224,
    -512,
    [P.int('Radius', 9999), P.str('ScriptComment', 'prefab_secret'), P.bool('RequireComment', true), P.str('Type', 'GlobalEventTrigger')],
    { label: 'prefab_secret' }
  )
  const rewardCount = lvl.addScript('MinMaxRandomCount', -512, -576, [
    P.int('MinNumToExecute', 0),
    P.int('MaxNumToExecute', caps.rewards),
    P.target('#ToExecute', rewardSpots.id, 'Query')
  ])
  const secretCount = lvl.addScript('MinMaxRandomCount', 256, -576, [
    P.int('MinNumToExecute', 0),
    P.int('MaxNumToExecute', caps.secrets),
    P.target('#ToExecute', secretSpots.id, 'Query')
  ])
  const rewardChance = lvl.addScript('RandomChance', -512, -608, [P.float('ChanceToExecute', chance), P.ids('OnTrue', [rewardCount.id])], {
    enabled: false
  })
  const secretChance = lvl.addScript('RandomChance', 256, -608, [P.float('ChanceToExecute', chance), P.ids('OnTrue', [secretCount.id])], {
    enabled: false
  })
  const enableLoot = lvl.addScript('ToggleScripts', 176, 0, [P.ids('Scripts', [rewardChance.id, secretChance.id])], { label: size[0] })
  lvl.link(room, enableLoot)
  lvl.link(on('start_items', -640, -608), rewardChance)
  lvl.link(on('start_option', 128, -608), secretChance)
}

/** What a party is to do on a floor: the announcement and the way on, progress flags, side-quest targets, fronts. Returns the packs that total war fills a second time. */
export function addFloorGoals(
  lvl: Hw2Level,
  spec: Pick<CaveFloorSpec, 'announce' | 'setFlags' | 'finishQuests' | 'sideQuests' | 'war'>,
  at: { reveal: Guidance['reveal']; forward: Point; spots: readonly Point[] }
): Hw2Script[] {
  const { entered } = addGuidance(lvl, { title: spec.announce.title, text: spec.announce.text, reveal: at.reveal, forward: at.forward }, { x: -304, y: 96 })
  let y = 144
  for (const flag of spec.setFlags) {
    const set = lvl.addScript('SetFlag', -272, y, [P.str('Flag', flag), P.int('State', FLAG_RUN)], { label: flag })
    lvl.link(entered, set)
    y += 48
  }
  for (const quest of spec.finishQuests ?? []) {
    lvl.link(entered, addFinishQuest(lvl, quest, { x: -272, y }))
    y += 48
  }

  for (const q of spec.sideQuests ?? []) addFloorSideQuest(lvl, q, entered)
  const fronts: Hw2Script[] = []
  if (spec.war !== undefined) {
    const taken = (spec.sideQuests ?? []).map((q) => q.at)
    const free = at.spots.filter((s) => !taken.some((t) => t.x === s.x && t.y === s.y))
    for (const pack of spreadFronts(free, MAX_FLOOR_FRONTS)) {
      fronts.push(lvl.addScript('EnemyPlacement', pack.x, pack.y, [P.int('Spread', 24), P.str('Type', 'few')], { label: 'front: pack' }))
      addFront(lvl, pack, spec.war)
    }
  }
  return fronts
}

/**
 * Opens every lever gate. The game draws the pieces at run time, so a party can
 * arrive facing only shut gates whose levers are behind bars (hw2cg_81). This
 * runs the pieces' own listeners, which lead to nothing but `DoorHelper`s
 * without a key (a test checks the game files); key doors stay locked.
 */
function openLeverGates(lvl: Hw2Level, theme: FloorTheme, autostart: Hw2Script): void {
  theme.gateEvents.forEach((event, i) => {
    const open = lvl.addScript(
      'ExecuteScriptsGlobal',
      64 + 64 * i,
      -48,
      [P.str('Type', 'GlobalEventTrigger'), P.str('ScriptComment', event)],
      { label: `open lever gates: ${event}` }
    )
    lvl.link(autostart, open, GATES_DELAY)
  })
}

/** The main exits at the arrival point: enabled (they start shut), and pointed at `up`. */
function addMainExits(lvl: Hw2Level, up: ExitTarget, on: (event: string, x: number, y: number) => Hw2Script): void {
  const enableAll = on('_autostart', 896, -608)
  for (const [dir, x, y] of [
    ['s', 960, -544],
    ['e', 832, -544],
    ['w', 832, -480],
    ['n', 960, -480]
  ] as const) {
    const ex = lvl.addScript('ExecuteScriptsGlobal', x, y, [P.str('ScriptComment', `level_exit_${dir}_enable`), P.str('Type', 'GlobalEventRanged')], {
      label: `level_exit_${dir}_enable`
    })
    lvl.link(enableAll, ex)
  }
  const mainExits = lvl.addScript('QueryWorldScriptsRange', -80, 0, [P.int('Radius', 9999), P.str('Type', 'AllPlayersLevelExit'), P.bool('IncludeDisabled', true)])
  const upLevel = lvl.addScript('SetScriptParamString', -208, -16, [P.str('Param', 'Level'), P.str('Value', up.level), P.target('#Scripts', mainExits.id, 'Query')], {
    label: 'exit out to level'
  })
  const upStart = lvl.addScript('SetScriptParamString', -208, 32, [P.str('Param', 'StartID'), P.str('Value', up.startId), P.target('#Scripts', mainExits.id, 'Query')], {
    label: 'exit out id'
  })
  const retarget = lvl.addScript('GameEventTrigger', -304, 16, [P.int('Event', 9)], { triggerTimes: 1 })
  lvl.link(retarget, upLevel)
  lvl.link(retarget, upStart)
}

/** The deeper exit: the chosen one revealed, every one pointed at `down`. */
function addDeeperExit(lvl: Hw2Level, spec: CaveFloorSpec): void {
  const spots = secondExitSpots(spec.exit)
  const showable = lvl.addScript('QueryWorldScriptsRange', 272, -128, [P.str('ScriptComment', 'show_secondary_exit'), P.bool('RequireComment', true), P.int('Radius', 9999)])
  const randomReveal = lvl.addScript('RandomCount', 272, -224, [P.target('#ToExecute', showable.id, 'Query')], { label: 'fallback: stock random reveal' })
  const reveal = lvl.addScript(
    'ExecuteScriptsRanged',
    spots.reveal[0],
    spots.reveal[1],
    [P.str('Type', 'ScriptLink'), P.str('ScriptComment', 'show_secondary_exit'), P.int('Radius', REVEAL_RADIUS), P.ids('OnExecutedNothing', [randomReveal.id])],
    { label: `reveal exit ${spec.exit.dir}` }
  )
  const downExits = lvl.addScript('QueryWorldScriptsRange', 352, -128, [P.str('ScriptComment', 'secondary_entrance_exit'), P.bool('RequireComment', true), P.int('Radius', 9999)])
  const downLevel = lvl.addScript('SetScriptParamString', 352, -272, [P.str('Value', spec.down.level), P.str('Param', 'Level'), P.target('#Scripts', downExits.id, 'Query')], {
    label: 'second level'
  })
  const downStart = lvl.addScript('SetScriptParamString', 352, -224, [P.str('Param', 'StartID'), P.str('Value', spec.down.startId), P.target('#Scripts', downExits.id, 'Query')], {
    label: 'start id of second level'
  })
  const randomContent = lvl.addScript('ScriptLink', 272, -272, [], { label: 'autoscript_random_content' })
  lvl.link(randomContent, reveal)
  lvl.link(randomContent, downLevel)
  lvl.link(randomContent, downStart)
  if (spec.down.resetLevel === true) {
    // a boss arena is always entered fresh: the boss never survives a reload (E2)
    const reset = lvl.addScript('SetScriptParamBool', 352, -176, [P.str('Param', 'ResetLevel'), P.bool('Value', true), P.target('#Scripts', downExits.id, 'Query')], {
      label: 'reset the arena'
    })
    lvl.link(randomContent, reset)
  }
  // fires every `autoscript_random_content` script: ours above and the room's own
  const runRandomContent = lvl.addScript('ExecuteScriptsGlobal', 400, -384, [P.str('ScriptComment', 'autoscript_random_content')])
  const kick = lvl.addScript('ScriptLink', 512, -384, [], { executeOnStart: true })
  lvl.link(kick, runRandomContent, 150)
}
