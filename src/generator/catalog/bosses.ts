/**
 * The stock bosses, weakest first by hit points (`HP_BOSS_*` in
 * `actors/_actor_stats.inc`; Archibald's unit sets 100000 itself) [VERIFIED].
 * Their official arenas range from a few spawns (Shock Widow, Sinkage) to
 * heavy scripting (Judge's pillars, Dace's bells, Barrington's levers,
 * Archibald's formations, Malgar's duplicates and glyphs). Whether each one
 * fights properly in a bare, generated arena is a VERIFICATION row: E1 for
 * the Widow, B1–B8 for the rest, probed by `hw2cg_probe_bosses`.
 *
 * `events`: unit events the boss raises that its official arena answers with
 * spawns. The generated arena answers them the same way.
 *
 * `setup`: the part of its official arena (`levels/boss_repeat/_boss_*_repeat.lvl`)
 * a boss can't fight without, read from its state machine
 * (`StateActorBehavior.as`: every 150–300 ms the first state whose transitions
 * pass is chosen; a state with `state-charges 0` can be stayed in, not entered).
 * Ideas from the AE generator's HW2 boss port (HammerwatchAERogueLikeDungeonGenerator,
 * `custom/hw2/bosses.ts`), where the same bosses stalled the same way.
 */

export type BossStatus = 'in-game' | 'assumed' | 'broken'

export interface BossEventSpawn {
  /** `UnitEventTrigger.EventName` raised by the boss */
  event: string
  unit: string
  count: number
}

export interface BossSetup {
  /** `CreateBossBar` portrait, for a boss whose unit has no `bossbar` block (Judge) */
  bar?: string
  /** `GlobalEventRanged` its arena sends once it is spawned (Blight's `event_intro`) */
  events?: ReadonlyArray<{ event: string; radius: number }>
  /** a `PathNode` loop with this comment, for a `PatrolMovement` state (Malgar's `malgar_wp`) */
  patrol?: string
  /**
   * Doombringer: perched on the arena's west wall (`west_side`, past his intro
   * with `doombringer_introduced`), and his take-off answered with a short
   * flight that lands him back on his perch
   */
  perch?: 'west'
  /**
   * Archibald: he stands immortal at the back while waves of his soldiers attack; when the
   * last wave falls he yields (fades out) and the victory runs
   */
  legion?: ReadonlyArray<ReadonlyArray<{ unit: string; count: number }>>
}

export interface BossDef {
  id: string
  /** its `actor_teams.sval` team: bosses of different teams fight each other (total war) */
  team: string
  /** as a name: "Shock Widow", "Commodore Sinkage" */
  name: string
  /** in running text: "the Shock Widow", "Commodore Sinkage" */
  called: string
  unit: string
  hp: number
  status: BossStatus
  /** the VERIFICATION row that settles `status` */
  row: string
  events?: BossEventSpawn[]
  setup?: BossSetup
}

const boss = (
  id: string,
  team: string,
  name: string,
  called: string,
  unit: string,
  hp: number,
  status: BossStatus,
  row: string,
  more: { events?: BossEventSpawn[]; setup?: BossSetup } = {}
): BossDef => ({ id, team, name, called, unit, hp, status, row, ...more })

export const BOSSES: readonly BossDef[] = [
  // `_boss_sinkage.lvl` answers summon_reinforcements with six pirate_raider_sinkage
  boss('sinkage', 'pirates', 'Commodore Sinkage', 'Commodore Sinkage', 'actors/bosses/commodore_sinkage/boss_sinkage.unit', 1200, 'in-game', 'B1', {
    events: [{ event: 'summon_reinforcements', unit: 'actors/humans/pirates/pirate_raider_sinkage.unit', count: 6 }]
  }),
  boss('barrington', 'thieves', 'Barrington', 'Barrington', 'actors/bosses/barrington/boss_barrington.unit', 6000, 'in-game', 'B2'),
  boss('shock_widow', 'spiders', 'Shock Widow', 'the Shock Widow', 'actors/bosses/shock_widow/boss_shock_widow.unit', 15000, 'in-game', 'E1'),
  boss('dace', 'horde', 'Dace Arden', 'Dace Arden', 'actors/bosses/dace_arden/boss_dace_arden.unit', 15000, 'in-game', 'B3'),
  // close in and he drops into state_patrol: untargetable, walking the malgar_wp nodes
  // his arena lays out (28 in a loop); with none he stood frozen and unhittable (B4)
  boss('malgar', 'horde', 'Malgar', 'Malgar', 'actors/bosses/malgar/boss_malgar.unit', 18000, 'in-game', 'B4', { setup: { patrol: 'malgar_wp' } }),
  // his unit has no bossbar block: his arena raises CreateBossBar (B5: no health shown)
  boss('judge', 'archons', 'Judge Supreme', 'the Judge Supreme', 'actors/bosses/judge_supreme/boss_judge.unit', 35000, 'in-game', 'B5', {
    setup: { bar: 'gui/bossbar/portraits.sval:judge' }
  }),
  // state_start is immortal until event_intro re-arms skill_sphere_stop_intro (his
  // arena sends it, radius 360). His later sphere ends by itself: only his arena
  // sets the flag event_sphere that holds it (B6: invincible without the event)
  boss('blight', 'rotten', 'Blight the Horrible', 'Blight the Horrible', 'actors/bosses/blight_the_horrible/boss_blight.unit', 50000, 'in-game', 'B6', {
    setup: { events: [{ event: 'event_intro', radius: 360 }] }
  }),
  // state_intro (immortal, flying high) holds until doombringer_introduced (B7: a
  // silhouette that never came down)
  boss('doombringer', 'dragon', 'Doombringer', 'the Doombringer', 'actors/bosses/doombringer/boss_doombringer.unit', 60000, 'in-game', 'B7', {
    setup: { perch: 'west' }
  }),
  // his fight is the soldier formations his arena spawns until he yields (196 nodes; B8:
  // a bare arena gave nothing to fight). He stays immortal (state_waypoints) and can't
  // yield outside the official level paths, so the arena runs a legion of waves and then
  // fades him out. 30 soldiers in four waves here; his arena counts 128 in formations.
  boss('archibald', 'empire', 'Archibald Steelwill', 'Archibald Steelwill', 'actors/bosses/archibald_steelwill/boss_brother.unit', 100000, 'in-game', 'B8', {
    setup: {
      legion: [
        [{ unit: 'actors/humans/empire/empire_footman_archibald.unit', count: 6 }],
        [
          { unit: 'actors/humans/empire/empire_defender_archibald.unit', count: 4 },
          { unit: 'actors/humans/empire/empire_sentry_archibald.unit', count: 2 }
        ],
        [
          { unit: 'actors/humans/empire/empire_footman_archibald.unit', count: 4 },
          { unit: 'actors/humans/empire/empire_sentry_archibald.unit', count: 2 },
          { unit: 'actors/humans/empire/empire_warlock_archibald.unit', count: 2 }
        ],
        [
          { unit: 'actors/humans/empire/empire_defender_archibald.unit', count: 4 },
          { unit: 'actors/humans/empire/empire_footman_archibald.unit', count: 2 },
          { unit: 'actors/humans/empire/empire_sentry_archibald.unit', count: 2 },
          { unit: 'actors/humans/empire/empire_warlock_archibald.unit', count: 2 }
        ]
      ]
    }
  })
]

/**
 * Bosses that can join another's fight: not the Doombringer (his perch takes
 * the west wall and his flags the level) nor Archibald (he never dies, his
 * legion's end is the victory).
 */
export const COMPANIONS: readonly BossDef[] = BOSSES.filter((b) => b.status !== 'broken' && b.setup?.perch === undefined && b.setup?.legion === undefined)

export function bossById(id: string): BossDef | undefined {
  return BOSSES.find((b) => b.id === id)
}
