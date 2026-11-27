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
 */

export type BossStatus = 'in-game' | 'assumed' | 'broken'

export interface BossEventSpawn {
  /** `UnitEventTrigger.EventName` raised by the boss */
  event: string
  unit: string
  count: number
}

export interface BossDef {
  id: string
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
}

const boss = (id: string, name: string, called: string, unit: string, hp: number, status: BossStatus, row: string, events?: BossEventSpawn[]): BossDef =>
  events === undefined ? { id, name, called, unit, hp, status, row } : { id, name, called, unit, hp, status, row, events }

export const BOSSES: readonly BossDef[] = [
  // `_boss_sinkage.lvl` answers summon_reinforcements with six pirate_raider_sinkage
  boss('sinkage', 'Commodore Sinkage', 'Commodore Sinkage', 'actors/bosses/commodore_sinkage/boss_sinkage.unit', 1200, 'assumed', 'B1', [
    { event: 'summon_reinforcements', unit: 'actors/humans/pirates/pirate_raider_sinkage.unit', count: 6 }
  ]),
  boss('barrington', 'Barrington', 'Barrington', 'actors/bosses/barrington/boss_barrington.unit', 6000, 'assumed', 'B2'),
  boss('shock_widow', 'Shock Widow', 'the Shock Widow', 'actors/bosses/shock_widow/boss_shock_widow.unit', 15000, 'in-game', 'E1'),
  boss('dace', 'Dace Arden', 'Dace Arden', 'actors/bosses/dace_arden/boss_dace_arden.unit', 15000, 'assumed', 'B3'),
  boss('malgar', 'Malgar', 'Malgar', 'actors/bosses/malgar/boss_malgar.unit', 18000, 'assumed', 'B4'),
  boss('judge', 'Judge Supreme', 'the Judge Supreme', 'actors/bosses/judge_supreme/boss_judge.unit', 35000, 'assumed', 'B5'),
  boss('blight', 'Blight the Horrible', 'Blight the Horrible', 'actors/bosses/blight_the_horrible/boss_blight.unit', 50000, 'assumed', 'B6'),
  boss('doombringer', 'Doombringer', 'the Doombringer', 'actors/bosses/doombringer/boss_doombringer.unit', 60000, 'assumed', 'B7'),
  boss('archibald', 'Archibald Steelwill', 'Archibald Steelwill', 'actors/bosses/archibald_steelwill/boss_brother.unit', 100000, 'assumed', 'B8')
]

export function bossById(id: string): BossDef | undefined {
  return BOSSES.find((b) => b.id === id)
}
