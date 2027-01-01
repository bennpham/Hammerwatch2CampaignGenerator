import { Hw2Level, P } from '../hw2/model'
import type { Hw2Script } from '../hw2/model'
import type { BossDef, BossEventSpawn, BossSetup } from '../catalog/bosses'
import type { ActTheme } from '../catalog/themes'
import type { ExitTarget } from './caveFloor'
import { CHANGE_SET, CHANGE_SUBTRACT, COMPARE_EQUAL, EVENT_CREATED_CHARACTER, FLAG_LEVEL, FLAG_RUN, QUEST_FINISHED, TOGGLE_ENABLE, WAYPOINT_FORWARD, addGuidance, addLight, px } from './common'
import type { Point } from './common'
import { ARENA_H, ARENA_W, arenaLook } from '../catalog/arenas'
import { dressArena } from './arenaDressing'
import { addReinforcements } from './war'
import type { ArenaHelp } from './war'

/** total XP for level 50 (PlayerRecord.as: 1000 · L², cumulative), as the P2 probe gave */
const LEVEL_50_XP = 2401000

/**
 * A boss arena, built around the engine's lost-boss-bar-on-reload bug (E2):
 *
 * - it is only ever entered through an exit with `ResetLevel` (the floor
 *   above sets it), and `AllowSave f` like the official boss levels;
 * - there is no respawn point inside, so a wipe sends the party to town and
 *   the next attempt is a fresh fight;
 * - the stock boss is spawned by script when the party steps in (E1), so it
 *   never survives a reload. Unit events its official arena answers with
 *   spawns (Sinkage's reinforcements) are answered here the same way.
 *
 * When the boss dies (E3): a victory announcement, the act's boss quest
 * finished, a Run flag, and holes that open: home to town, and on an act
 * boss, onward into the next act. On the final boss, the victory popup
 * (hw2/victoryPopup.ts) comes first and the hole home after it, so nobody
 * can leave before seeing it.
 *
 * The room itself (its shape, ground and props) is the look of its main boss,
 * drawn by `dressArena` from its own seed. Pure.
 */

export const FROM_ACT_FLOOR = 'from_floor'

export interface BossArenaSpec {
  theme: ActTheme
  boss: { id: string; unit: string; name: string; events?: readonly BossEventSpawn[]; setup?: BossSetup }
  /** seeds the arena's dressing (ragged walls, scattered props), and nothing else */
  dressSeed: number
  /** more bosses at the same time (`bossesPerArena`, at most three): the arena is won when all are dead */
  companions?: readonly BossDef[]
  /**
   * companions take this team (`TeamOverride`), so they stand with the main boss and not against it;
   * without it every boss keeps its own team and fights the others too (total war)
   */
  companionTeam?: string
  /** total war: the kingdom's reinforcements */
  help?: ArenaHelp
  /** quest the kill finishes (it also has a kill mission; this makes sure); none in probes */
  quest?: string
  victoryFlag: string
  /** where the hole that opens after the fight leads home */
  home: ExitTarget
  /** an act boss: the hole into the next act, entered fresh (going down) */
  onward?: ExitTarget & { resetLevel: boolean }
  /** the campaign's last boss: the scenario's victory popup GUI to open; none on an act boss */
  victoryPopup?: string
  /** the optional slideshow before it: one GUI per slide, first to last */
  victorySlides?: readonly string[]
  announce: { title: string; text: string }
  fight: { title: string; text: string }
  victory: { title: string; text: string }
  /** a default LevelStart too, so the arena can be a start level (probes) */
  defaultStart?: boolean
  /** testing aid: a statue by the arrival point that kills the boss outright (the E6 probe's DamageUnits) */
  debugKill?: boolean
  /**
   * testing aid for start-level arenas (the boss probe): level 50 when a
   * character is created (GiveExperience, P2), and a statue that gives its
   * user `buff` (a long damage-taken ×0 buff the scenario ships: see
   * renderTestKitBuffs) and refills their potions. Not ToggleImmortality:
   * `Actor.SetImmortal` does nothing on players, only enemies implement it (B5).
   */
  testKit?: { buff: string }
}

const W = ARENA_W
const H = ARENA_H
const BOSS_AT = { x: px(W / 2), y: px(13) }
const HOME_AT = { x: px(W / 2 - 4), y: px(24) }
const ONWARD_AT = { x: px(W / 2 + 4), y: px(24) }
const ARRIVE_AT = { x: px(W / 2), y: px(H - 5) }
/** the testing statues; their room is kept in every arena, so a debug build looks the same */
const KIT_STATUE_AT = { x: ARRIVE_AT.x - px(8), y: ARRIVE_AT.y - px(2) }
const KILL_STATUE_AT = { x: ARRIVE_AT.x + px(8), y: ARRIVE_AT.y - px(2) }
/** the party crosses this line to start the fight */
const FIGHT_LINE_Y = px(H - 14)
const VICTORY_POPUP_DELAY_MS = 1500
const VICTORY_SLIDE_GAP_MS = 100
const HOLES_DELAY_MS = 1500
/** after the final boss: later than the popup, which freezes the controls until it is closed */
const FINAL_HOLE_DELAY_MS = 3000

const LEGION_DELAY_MS = 1500
const LEGION_WAVE_GAP_MS = 2500

/**
 * Archibald's legion, cut down from his arena (`_boss_archibald_repeat.lvl`: 128 soldiers
 * in formations, spawned by timers, a kill counter, then `archibald_yield`). He can't
 * yield here: his yield state (and his soldiers') checks for the official level paths.
 * So waves of his soldiers come in turn, one `Variable` counting each wave down
 * (`UnitDestroyedTrigger` fires per unit), and when the last wave falls he fades out and
 * the victory runs. Without formation markers his soldiers leave their ARCHIBALD start
 * state after 2 s and fight as plain empire troops.
 */
function addLegion(
  lvl: Hw2Level,
  stepIn: Hw2Script,
  commander: Hw2Script,
  waves: NonNullable<BossSetup['legion']>,
  delayMs: number
): { end: Hw2Script; spawners: Hw2Script[] } {
  const x0 = px(4)
  const left = lvl.addScript('Variable', x0, px(2), [P.int('Value', 0)], { label: 'legion left' })
  const end = lvl.addScript('ScriptLink', x0 + 32, px(2), [], { triggerTimes: 1, label: 'legion beaten' })
  const yieldText = lvl.addScript('AnnounceText', x0 + 64, px(2), [P.str('Title', 'The legion is broken'), P.str('Text', 'Their commander yields.')])
  const fade = lvl.addScript('DestroyUnitsFadeout', x0 + 96, px(2), [P.int('FadeTime', 2000), P.sources('#Units', [[commander.id, 'AllSpawned']])])
  lvl.link(end, yieldText)
  lvl.link(end, fade)

  const spawners: Hw2Script[] = []
  const starts = waves.map((_, w) => lvl.addScript('ScriptLink', x0, px(4 + w * 3), [], { triggerTimes: 1, label: `wave ${w + 1}` }))
  waves.forEach((wave, w) => {
    const y = px(4 + w * 3)
    const start = starts[w]
    const total = wave.reduce((n, g) => n + g.count, 0)
    const set = lvl.addScript('ChangeVariables', x0 + 32, y, [P.int('Function', CHANGE_SET), P.int('Value', total), P.ids('Variables', [left.id])])
    const told = lvl.addScript('AnnounceText', x0 + 64, y, [P.str('Title', `Wave ${w + 1} of ${waves.length}`), P.str('Text', w === waves.length - 1 ? 'The last of the legion!' : 'The legion advances.')])
    lvl.link(start, set)
    lvl.link(start, told)
    // in rows across the hall, between the commander and the party
    const units = wave.flatMap((g) => Array.from({ length: g.count }, () => g.unit))
    const perRow = 6
    const mine = units.map((unit, i) => {
      const row = Math.floor(i / perRow)
      const inRow = Math.min(perRow, units.length - row * perRow)
      const col = i % perRow
      const x = px(W / 2) + Math.round((col - (inRow - 1) / 2) * 56)
      const s = lvl.addScript('SpawnUnit', x, px(16) + row * 40, [P.str('UnitType', unit)])
      lvl.link(start, s, 100 + 60 * i)
      return s
    })
    spawners.push(...mine)
    const fell = lvl.addScript('UnitDestroyedTrigger', x0 + 96, y, [P.sources('#Units', mine.map((s) => [s.id, 'AllSpawned']))], { label: `wave ${w + 1} falls` })
    const down = lvl.addScript('ChangeVariables', x0 + 128, y, [P.int('Function', CHANGE_SUBTRACT), P.int('Value', 1), P.ids('Variables', [left.id])])
    // a breath before the next wave; none before the end
    let next = end
    if (w + 1 < waves.length) {
      next = lvl.addScript('ScriptLink', x0 + 192, y, [], { label: 'breather' })
      lvl.link(next, starts[w + 1], LEGION_WAVE_GAP_MS)
    }
    const check = lvl.addScript('CheckVariables', x0 + 160, y, [P.int('Function', COMPARE_EQUAL), P.int('Value', 0), P.ids('Variable', [left.id]), P.ids('OnTrue', [next.id])])
    lvl.link(fell, down)
    lvl.link(down, check)
  })
  lvl.link(stepIn, starts[0], delayMs)
  return { end, spawners }
}

/** Doombringer's perch: against the west wall (his body is a circle of radius 48), facing in */
const PERCH_WEST = { x: px(4) + 8, y: px(18) }

/** the scenario file the test kit's buff lives in, and its name there */
export const TEST_KIT_BUFF = 'invulnerable'
export function testKitBuffPath(file: string): string {
  return `${file}:${TEST_KIT_BUFF}`
}

/**
 * The test kit's buff file: the shape of the stock `potion_archibald` buff
 * (`tweak/buffs/buffs_potions.sval`: damage taken ×0, the barrier effect, a HUD
 * icon) lasting 30 minutes instead of 3 seconds. `LoadActorBuff` reads any
 * `path:name` SValue resource (ActorBuff.as), as Judge's arena loads one from
 * `actors/…`.
 */
export function renderTestKitBuffs(): string {
  return [
    '<svals>',
    `\t<dict name="${TEST_KIT_BUFF}">`,
    '\t\t<int name="duration">1800000</int>',
    '\t\t<bool name="debuff">false</bool>',
    '\t\t<array name="hud">',
    '\t\t\t<string>gui/icons.png</string>',
    '\t\t\t<int>100</int><vec4>220 66 14 14</vec4>',
    '\t\t</array>',
    '\t\t<string name="fx">effects/player/invulnerable_barrier.effect</string>',
    '\t\t<dict name="modifier">',
    '\t\t\t<string name="class">Modifiers::Armor</string>',
    '\t\t\t<float name="dmg-taken-mul">0</float>',
    '\t\t</dict>',
    '\t</dict>',
    '</svals>',
    ''
  ].join('\n')
}

/**
 * A loop of `PathNode`s with `comment`, for a boss whose `PatrolMovement`
 * walks its arena's nodes (Malgar: 28 `malgar_wp` in `_boss_malgar_repeat.lvl`).
 * Twelve on an ellipse around the middle of the hall, each pointing on.
 */
function addPatrolLoop(lvl: Hw2Level, comment: string): void {
  const centre = { x: px(W / 2), y: px(18) }
  const nodes = Array.from({ length: 12 }, (_, i) => {
    const a = (2 * Math.PI * i) / 12
    return lvl.addScript('PathNode', Math.round(centre.x + 200 * Math.cos(a)), Math.round(centre.y + 140 * Math.sin(a)), [], { label: comment })
  })
  nodes.forEach((n, i) => n.params.push(P.ids('NextNode', [nodes[(i + 1) % nodes.length].id])))
}

/**
 * Doombringer, as his arena (`_boss_doombringer_repeat.lvl`) runs him, cut to one perch:
 * - `doombringer_introduced` ends his intro (immortal, flying high on `flying_high_wp`),
 *   and `west_side` perches him facing east: every attack of his fires into an arc facing in;
 * - his take-off skills raise `event_take_flight` and force `state_flying_transition`
 *   (immortal, flying to `flying_transition_wp`): answered with the flag `flying`;
 * - arriving, he raises `flying_transition` (ranged 500): answered with `landing`, so
 *   `state_landing` flies him to `landing_wp`, on his perch, where his landing skill fires;
 * - it raises `event_landed` and sets `state_west`: both flags cleared.
 * His arena's high and low flights, bombs and side swaps are left out.
 */
function addPerch(lvl: Hw2Level, stepIn: Hw2Script, perch: Point): void {
  const flag = (x: number, y: number, name: string, on: boolean): Hw2Script =>
    lvl.addScript('SetFlag', x, y, [P.str('Flag', name), P.int('State', on ? FLAG_LEVEL : 0)], { label: `${name} ${on ? 'on' : 'off'}` })
  const intro = flag(perch.x, perch.y - 96, 'doombringer_introduced', true)
  const side = flag(perch.x + 32, perch.y - 96, 'west_side', true)
  lvl.link(stepIn, intro)
  lvl.link(stepIn, side)

  const up = { x: perch.x + px(6), y: perch.y - px(9) }
  lvl.addScript('PathNode', up.x, up.y, [], { label: 'flying_transition_wp' })
  lvl.addScript('PathNode', perch.x, perch.y, [], { label: 'landing_wp' })

  const on = (x: number, y: number, event: string, then: Hw2Script[]): void => {
    const heard = lvl.addScript('GlobalEventTrigger', x, y, [P.str('EventName', event)], { label: event })
    for (const s of then) lvl.link(heard, s)
  }
  on(perch.x + 64, perch.y + 64, 'event_take_flight', [flag(perch.x + 96, perch.y + 64, 'flying', true)])
  on(up.x, up.y + 32, 'flying_transition', [flag(up.x + 32, up.y + 32, 'landing', true)])
  on(perch.x + 64, perch.y + 128, 'event_landed', [flag(perch.x + 96, perch.y + 128, 'flying', false), flag(perch.x + 128, perch.y + 128, 'landing', false)])
}

/** where companions stand, clear of the main boss; the last one is for a main boss on the west perch */
const COMPANION_AT = {
  east: { x: px(29), y: px(15) },
  west: { x: px(11), y: px(13) },
  south: { x: px(W / 2), y: px(21) }
}

/** One more boss: spawned, set up and answered like the main one. Returns its spawner. */
function addCompanion(lvl: Hw2Level, stepIn: Hw2Script, b: BossDef, at: Point, delayMs: number, team: string | undefined): Hw2Script {
  const own = team === undefined ? [] : [P.str('UnitProperties', `TeamOverride=${team}`)]
  const spawn = lvl.addScript('SpawnUnit', at.x, at.y, [P.str('UnitType', b.unit), ...own], { label: b.name })
  lvl.link(stepIn, spawn, delayMs)
  if (b.setup?.bar !== undefined) {
    const bar = lvl.addScript('CreateBossBar', at.x - 32, at.y, [
      P.str('Portrait', b.setup.bar),
      P.int('SortOrder', -1),
      P.str('Style', 'gui/bossbar/default_boss_bar.gui'),
      P.sources('#Actors', [[spawn.id, 'LastSpawned']])
    ])
    lvl.link(stepIn, bar, delayMs + 100)
  }
  for (const ev of b.setup?.events ?? []) {
    const send = lvl.addScript('GlobalEventRanged', at.x, at.y + 16, [P.str('EventName', ev.event), P.bool('AlertUnits', true), P.int('Radius', ev.radius)], { label: ev.event })
    lvl.link(stepIn, send, delayMs + 1000)
    lvl.link(stepIn, send, delayMs + 3000)
  }
  if (b.setup?.patrol !== undefined) addPatrolLoop(lvl, b.setup.patrol)
  for (const [n, ev] of (b.events ?? []).entries()) {
    const heard = lvl.addScript('UnitEventTrigger', at.x + 32, at.y - 48 * (n + 1), [P.str('EventName', ev.event), P.sources('#Units', [[spawn.id, 'LastSpawned']])], { label: ev.event })
    for (let i = 0; i < ev.count; i++) {
      // round the middle of the hall, where there is room on every side
      const a = (2 * Math.PI * i) / ev.count
      const s = lvl.addScript('SpawnUnit', Math.round(BOSS_AT.x + 160 * Math.cos(a)), Math.round(BOSS_AT.y + 112 + 96 * Math.sin(a)), [P.str('UnitType', ev.unit), ...own])
      lvl.link(heard, s, 30 * i)
    }
  }
  return spawn
}

/**
 * The end of a fight with several bosses: a `Variable` counts them down
 * (as `addLegion` counts its waves), and at 0 the victory runs. Each boss
 * counts once, whatever reports it: its death, or for Archibald his legion's end.
 */
function addCountdown(lvl: Hw2Level, ends: ReadonlyArray<readonly Hw2Script[]>, won: Hw2Script): void {
  const at = { x: px(W / 2 + 4), y: px(2) }
  const left = lvl.addScript('Variable', at.x, at.y, [P.int('Value', ends.length)], { label: 'bosses left' })
  const down = lvl.addScript('ChangeVariables', at.x + 32, at.y, [P.int('Function', CHANGE_SUBTRACT), P.int('Value', 1), P.ids('Variables', [left.id])])
  const check = lvl.addScript('CheckVariables', at.x + 64, at.y, [P.int('Function', COMPARE_EQUAL), P.int('Value', 0), P.ids('Variable', [left.id]), P.ids('OnTrue', [won.id])])
  lvl.link(down, check)
  ends.forEach((reports, i) => {
    const fell = lvl.addScript('ScriptLink', at.x + 32 * i, at.y + 32, [], { triggerTimes: 1, label: `boss ${i + 1} falls` })
    for (const r of reports) lvl.link(r, fell)
    lvl.link(fell, down)
  })
}

export function arenaSize(): { width: number; height: number } {
  return { width: W, height: H }
}

export function buildBossArena(spec: BossArenaSpec): Hw2Level {
  const lvl = new Hw2Level('effects/env/boss_challange.env')
  lvl.gameMode = { cls: 'DungeonGameMode', defaultRegion: spec.theme.region, allowSave: false }
  const look = arenaLook(spec.boss.id)
  if (look === undefined) throw new Error(`no arena look for boss ${spec.boss.id}`)
  const solid = dressArena(lvl, look, spec.dressSeed, [KIT_STATUE_AT, KILL_STATUE_AT])

  if (spec.defaultStart === true) lvl.addScript('LevelStart', ARRIVE_AT.x, ARRIVE_AT.y, [], { label: 'new game' })
  lvl.addScript('LevelStart', ARRIVE_AT.x, ARRIVE_AT.y, [P.str('StartID', FROM_ACT_FLOOR)], { label: FROM_ACT_FLOOR })

  const { waypoint } = addGuidance(
    lvl,
    {
      title: spec.announce.title,
      text: spec.announce.text,
      reveal: { x: px(W / 2), y: px(H / 2), radius: 1200 },
      forward: { x: px(W / 2), y: FIGHT_LINE_Y - px(4) }
    },
    { x: ARRIVE_AT.x - 160, y: ARRIVE_AT.y }
  )

  // --- the fight starts when the party steps in ---------------------------------------
  const line = lvl.addRectSensor(px(W / 2), FIGHT_LINE_Y, px(W - 8), px(2))
  const stepIn = lvl.addScript('AreaTrigger', px(W / 2) + 160, FIGHT_LINE_Y, [P.int('Event', 1), P.ids('Areas', [line.id])], {
    triggerTimes: 1,
    label: 'fight starts'
  })
  const setup = spec.boss.setup ?? {}
  const bossAt = setup.perch === 'west' ? PERCH_WEST : BOSS_AT
  // flags first: a boss picks its opening state as it spawns
  const spawnDelay = setup.perch !== undefined ? 100 : 0
  const spawn = lvl.addScript('SpawnUnit', bossAt.x, bossAt.y, [P.str('UnitType', spec.boss.unit)], { label: spec.boss.name })
  const fightText = lvl.addScript('AnnounceText', BOSS_AT.x + 32, BOSS_AT.y, [P.str('Title', spec.fight.title), P.str('Text', spec.fight.text)])
  if (setup.perch === 'west') addPerch(lvl, stepIn, bossAt)
  lvl.link(stepIn, spawn, spawnDelay)
  lvl.link(stepIn, fightText)
  if (setup.bar !== undefined) {
    const bar = lvl.addScript('CreateBossBar', BOSS_AT.x - 32, BOSS_AT.y, [
      P.str('Portrait', setup.bar),
      P.int('SortOrder', -1),
      P.str('Style', 'gui/bossbar/default_boss_bar.gui'),
      P.sources('#Actors', [[spawn.id, 'LastSpawned']])
    ])
    lvl.link(stepIn, bar, spawnDelay + 100)
  }
  // sent twice, as the AE port does: a second one is harmless (Blight's only re-arms a skill)
  for (const ev of setup.events ?? []) {
    const send = lvl.addScript('GlobalEventRanged', bossAt.x, bossAt.y + 16, [P.str('EventName', ev.event), P.bool('AlertUnits', true), P.int('Radius', ev.radius)], {
      label: ev.event
    })
    lvl.link(stepIn, send, spawnDelay + 1000)
    lvl.link(stepIn, send, spawnDelay + 3000)
  }
  if (setup.patrol !== undefined) addPatrolLoop(lvl, setup.patrol)
  const legion = setup.legion !== undefined ? addLegion(lvl, stepIn, spawn, setup.legion, spawnDelay + LEGION_DELAY_MS) : null
  if (waypoint !== null) {
    const drop = lvl.addScript('WaypointRemove', px(W / 2) + 192, FIGHT_LINE_Y, [P.ids('AddScripts', [waypoint.id])])
    lvl.link(stepIn, drop)
  }

  // the boss's own calls for help, answered as its official arena does
  let ey = BOSS_AT.y - 96
  for (const ev of spec.boss.events ?? []) {
    const heard = lvl.addScript('UnitEventTrigger', BOSS_AT.x - 160, ey, [P.str('EventName', ev.event), P.sources('#Units', [[spawn.id, 'LastSpawned']])], {
      label: ev.event
    })
    for (let i = 0; i < ev.count; i++) {
      // in a ring around the boss's start, as the stock arena scatters its raiders
      const a = (2 * Math.PI * i) / ev.count
      const s = lvl.addScript('SpawnUnit', Math.round(BOSS_AT.x + 160 * Math.cos(a)), Math.round(BOSS_AT.y + 112 + 96 * Math.sin(a)), [P.str('UnitType', ev.unit)])
      lvl.link(heard, s, 30 * i)
    }
    ey -= 48
  }

  // --- victory --------------------------------------------------------------------------
  const dead = lvl.addScript('UnitDestroyedTrigger', BOSS_AT.x + 64, BOSS_AT.y, [P.sources('#Units', [[spawn.id, 'LastSpawned']])], {
    triggerTimes: 1,
    label: 'boss dead'
  })
  // the victory, once: from the boss's death, or the end of its legion
  const won = lvl.addScript('ScriptLink', BOSS_AT.x + 64, BOSS_AT.y + 32, [], { triggerTimes: 1, label: 'won' })
  const others: Hw2Script[] = []
  if ((spec.companions ?? []).length === 0) {
    lvl.link(dead, won)
    if (legion !== null) lvl.link(legion.end, won)
  } else {
    const free = setup.perch === 'west' ? [BOSS_AT, COMPANION_AT.east, COMPANION_AT.south] : [COMPANION_AT.east, COMPANION_AT.west, COMPANION_AT.south]
    const ends: Hw2Script[][] = [legion === null ? [dead] : [dead, legion.end]]
    for (const [i, b] of spec.companions!.slice(0, free.length).entries()) {
      const other = addCompanion(lvl, stepIn, b, free[i], spawnDelay + 400 * (i + 1), spec.companionTeam)
      others.push(other)
      ends.push([lvl.addScript('UnitDestroyedTrigger', free[i].x + 64, free[i].y, [P.sources('#Units', [[other.id, 'LastSpawned']])], { triggerTimes: 1, label: `${b.name} dead` })])
    }
    addCountdown(lvl, ends, won)
  }
  if (spec.help !== undefined) addReinforcements(lvl, { x: ARRIVE_AT.x, y: px(H - 9) }, spec.help, stepIn, won)
  const win = lvl.addScript('AnnounceText', BOSS_AT.x + 96, BOSS_AT.y, [P.str('Title', spec.victory.title), P.str('Text', spec.victory.text)])
  lvl.link(won, win)
  if (spec.quest !== undefined) {
    const finish = lvl.addScript('SetQuest', BOSS_AT.x + 128, BOSS_AT.y, [P.str('QuestID', spec.quest), P.int('State', QUEST_FINISHED), P.bool('ForceSet', true)])
    lvl.link(won, finish)
  }
  const flag = lvl.addScript('SetFlag', BOSS_AT.x + 160, BOSS_AT.y, [P.str('Flag', spec.victoryFlag), P.int('State', FLAG_RUN)], { label: spec.victoryFlag })
  lvl.link(won, flag)

  // the holes: spawned and enabled only once the boss is dead
  const holesDelay = spec.victoryPopup === undefined ? HOLES_DELAY_MS : FINAL_HOLE_DELAY_MS
  const openHole = (at: { x: number; y: number }, target: ExitTarget, resetLevel: boolean, label: string): Hw2Script => {
    const sensor = lvl.addCircleSensor(at.x, at.y, 20)
    const params = [P.ids('Areas', [sensor.id]), P.str('Level', target.level), P.str('StartID', target.startId), P.float('TimeTravelHours', 0)]
    if (resetLevel) params.push(P.bool('ResetLevel', true))
    const exit = lvl.addScript('AllPlayersLevelExit', at.x + 48, at.y + 48, params, { enabled: false, label })
    const hole = lvl.addScript('SpawnUnit', at.x, at.y, [P.str('UnitType', 'doodads/generic/exit_hole.unit'), P.str('SceneName', 'hole_rope')], { label })
    const enable = lvl.addScript('ToggleScripts', at.x + 96, at.y + 48, [P.int('State', TOGGLE_ENABLE), P.ids('Scripts', [exit.id])])
    const hint = lvl.addScript('ShowFloatingText', at.x, at.y - 24, [P.str('Text', label), P.int('FloatingType', 10)])
    lvl.link(won, hole, holesDelay)
    lvl.link(won, enable, holesDelay)
    lvl.link(won, hint, holesDelay + 500)
    return exit
  }
  const homeAt = spec.onward === undefined ? { x: px(W / 2), y: HOME_AT.y } : HOME_AT
  openHole(homeAt, spec.home, false, 'To town')
  const markAt = spec.onward === undefined ? homeAt : ONWARD_AT
  if (spec.onward !== undefined) openHole(ONWARD_AT, spec.onward, spec.onward.resetLevel, 'Onward')
  const mark = lvl.addScript('WaypointAdd', markAt.x, markAt.y, [P.str('Sprite', WAYPOINT_FORWARD), P.bool('ShowDistance', true)], {
    label: 'way on'
  })
  lvl.link(won, mark, holesDelay)
  if (spec.victoryPopup !== undefined) {
    // no Class: the plain PopupWindow, whose `close` works without a parent window (EndPopupWindow's doesn't)
    const popup = lvl.addScript('OpenPopupWindow', BOSS_AT.x + 192, BOSS_AT.y, [P.str('Filename', spec.victoryPopup)], { label: 'victory popup' })
    lvl.link(won, popup, VICTORY_POPUP_DELAY_MS)
    // a window opened later lies on top, so the last slide opens first and closing one shows the next
    for (const [i, gui] of [...(spec.victorySlides ?? [])].reverse().entries()) {
      const slide = lvl.addScript('OpenPopupWindow', BOSS_AT.x + 192, BOSS_AT.y + 32 * (i + 1), [P.str('Filename', gui)], { label: 'victory slide' })
      lvl.link(won, slide, VICTORY_POPUP_DELAY_MS + VICTORY_SLIDE_GAP_MS * (i + 1))
    }
  }

  if (spec.testKit !== undefined) {
    const created = lvl.addScript('GameEventTrigger', ARRIVE_AT.x - 192, ARRIVE_AT.y + 48, [P.int('Event', EVENT_CREATED_CHARACTER)], { label: 'test kit: level 50' })
    const xp = lvl.addScript('GiveExperience', ARRIVE_AT.x - 160, ARRIVE_AT.y + 48, [P.int('Amount', LEVEL_50_XP)])
    lvl.link(created, xp)
    const at = KIT_STATUE_AT
    lvl.addUnit('doodads/generic/statue_armor.unit', at.x, at.y)
    const sensor = lvl.addCircleSensor(at.x, at.y + 16, 32)
    const use = lvl.addScript('UseTrigger', at.x + 32, at.y + 48, [P.ids('Areas', [sensor.id]), P.int('Icon', 1)], { label: 'test kit: invulnerable' })
    // DamageUnits with no damage only applies its Buff (DamageUnits.as ApplyDamage)
    const immortal = lvl.addScript('DamageUnits', at.x + 64, at.y + 48, [
      P.target('#Units', use.id, 'User'),
      P.int('Damage', 0),
      P.str('Buff', spec.testKit.buff),
      P.bool('CanKill', false)
    ])
    const refill = lvl.addScript('PotionRefill', at.x + 96, at.y + 48, [P.int('State', 1), P.target('#PlayerTarget', use.id, 'User')])
    const told = lvl.addScript('AnnounceText', at.x + 128, at.y + 48, [P.str('Title', 'Blessed'), P.str('Text', 'Invulnerable 30 min, potions full.')])
    lvl.link(use, immortal)
    lvl.link(use, refill)
    lvl.link(use, told)
  }

  if (spec.debugKill === true) {
    const at = KILL_STATUE_AT
    lvl.addUnit('doodads/generic/statue_angel.unit', at.x, at.y)
    const sensor = lvl.addCircleSensor(at.x, at.y + 16, 32)
    const use = lvl.addScript('UseTrigger', at.x + 32, at.y + 48, [P.ids('Areas', [sensor.id]), P.int('Icon', 1)], { label: 'debug: kill the boss' })
    const kill = lvl.addScript('DamageUnits', at.x + 64, at.y + 48, [
      P.sources('#Units', [spawn, ...others].map((s) => [s.id, 'AllSpawned'])),
      P.int('Damage', 1000000),
      P.int('PureDamage', 1000000),
      P.bool('CanKill', true),
      P.bool('TrueStrike', true)
    ])
    lvl.link(use, kill)
    // an immortal commander (Archibald) can't be killed: the statue ends his legion instead
    if (legion !== null) {
      lvl.link(use, legion.end)
      const rout = lvl.addScript('DestroyUnitsFadeout', at.x + 96, at.y + 48, [P.int('FadeTime', 500), P.sources('#Units', legion.spawners.map((s) => [s.id, 'AllSpawned']))])
      lvl.link(use, rout)
    }
  }

  addArenaLights(lvl, look.light, solid)
  return lvl
}

/** tiles between arena lights, both ways */
const LIGHT_STEP = 7
/**
 * Light the whole floor (play note 2026-12-14: the arenas were dark). Stock
 * arenas light their dark env with 20–30 `light_L` of about 300 px, 150–200 px
 * apart (Archibald's: size 300, colour 0.66/0.47/0.47); four corner lights of
 * 260 left the middle black. So: a grid 7 tiles (112 px) apart, size 320,
 * in the colour of the boss's look, none inside a wall.
 */
function addArenaLights(lvl: Hw2Level, color: readonly [number, number, number], solid: (x: number, y: number) => boolean): void {
  const at = (span: number) => {
    const k = Math.floor((span - 6) / LIGHT_STEP)
    const first = (span - k * LIGHT_STEP) / 2
    return Array.from({ length: k + 1 }, (_, i) => first + i * LIGHT_STEP)
  }
  for (const y of at(H)) {
    for (const x of at(W)) {
      if (solid(Math.floor(x), Math.floor(y))) continue
      addLight(lvl, px(x), px(y), [...color, 0], 320)
    }
  }
}
