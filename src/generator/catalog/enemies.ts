/**
 * Enemy races in words, and each race's leader for a hunt side quest: the
 * strongest kind its packs use (tagged `superior` in its unit file, else
 * `elite`; a test checks the units). Allied races are never picked, so they
 * are not listed.
 */
export interface RaceInfo {
  /** as in "Kill 20 …" */
  plural: string
  leader: string
  /** mid-sentence, with its article: "the pirate captain"; with "Slay " in front it fits a 30-character title */
  leaderName: string
}

/** Each race's `actor_teams.sval` team: races of one team never fight each other (a test checks the units). */
export const RACE_TEAM: Readonly<Record<string, string>> = {
  archon: 'archons', beetle: 'beetles', beetle_black: 'beetles', beetle_frost: 'beetles', boar: 'boars', corsair: 'pirates', empire: 'empire', empire_guard: 'empire', horde: 'horde', kingdom: 'player', maggot: 'maggots',
  pirate: 'pirates', rotten: 'rotten', shambler: 'shamblers', spider: 'spiders', thief: 'thieves', troll: 'trolls', wasp: 'wasps', wasp_expert: 'wasps', wolf_black: 'wolves', wolf_demon: 'wolves', wolf_grey: 'wolves'
}

/** Whether two races fight each other: different teams, and not the dead among themselves (`rotten` leaves the `horde` alone). */
export function atWar(a: string, b: string): boolean {
  const dead = (r: string): boolean => RACE_TEAM[r] === 'horde' || RACE_TEAM[r] === 'rotten'
  return RACE_TEAM[a] !== RACE_TEAM[b] && !(dead(a) && dead(b))
}

/**
 * Mixed enemies: who shares a place with whom, always within one tier. Where the official levels mix
 * (pirates and beetles in the hideout, wolves and beetles in their cave, thieves and maggots in the sewers, the
 * dead and spiders in the maze, trolls with shamblers and wolves in the hollows), as they do.
 */
export const RACE_COMPANY: Readonly<Record<string, readonly string[]>> = {
  beetle: ['pirate', 'wolf_grey'], pirate: ['beetle', 'wolf_grey'], wolf_grey: ['beetle', 'pirate'],
  beetle_black: ['maggot', 'wolf_black', 'thief'], beetle_frost: ['wolf_black', 'boar'], boar: ['wasp', 'wolf_black'], maggot: ['thief', 'beetle_black', 'wasp'],
  thief: ['maggot', 'wasp', 'boar', 'wolf_black'], wasp: ['boar', 'maggot', 'thief'], wolf_black: ['boar', 'beetle_black', 'beetle_frost', 'thief'],
  corsair: ['empire_guard', 'wasp_expert'], empire_guard: ['corsair', 'wolf_demon'], horde: ['spider', 'wolf_demon'], shambler: ['troll', 'spider', 'wasp_expert'],
  spider: ['horde', 'shambler', 'troll'], troll: ['shambler', 'wolf_demon', 'spider'], wasp_expert: ['shambler', 'wolf_demon', 'corsair'], wolf_demon: ['troll', 'horde', 'wasp_expert'],
  archon: ['rotten', 'empire'], empire: ['archon', 'rotten'], rotten: ['archon', 'empire']
}

export const RACE_INFO: Readonly<Record<string, RaceInfo>> = {
  archon: { plural: 'archons', leader: 'actors/undead/archons/archon_advocate.unit', leaderName: 'the archon advocate' },
  beetle: { plural: 'green beetles', leader: 'actors/beasts/beetles/beetle_green_massive.unit', leaderName: 'the great green beetle' },
  beetle_black: { plural: 'black beetles', leader: 'actors/beasts/beetles/beetle_black_massive.unit', leaderName: 'the great black beetle' },
  beetle_frost: { plural: 'frost beetles', leader: 'actors/beasts/beetles/beetle_frost_massive.unit', leaderName: 'the great frost beetle' },
  boar: { plural: 'boars', leader: 'actors/beasts/boars/boar_warthog.unit', leaderName: 'the old warthog' },
  corsair: { plural: 'corsairs', leader: 'actors/humans/pirates/corsair_captain.unit', leaderName: 'the corsair captain' },
  empire: { plural: 'empire soldiers', leader: 'actors/humans/empire/empire_templar.unit', leaderName: 'the empire templar' },
  empire_guard: { plural: 'empire guards', leader: 'actors/humans/empire/empire_sage_elite.unit', leaderName: 'the empire battle sage' },
  horde: { plural: 'risen dead', leader: 'actors/undead/horde/horde_guard.unit', leaderName: 'the undead guardian' },
  maggot: { plural: 'maggots', leader: 'actors/beasts/maggots/maggot_devour.unit', leaderName: 'the devourer maggot' },
  pirate: { plural: 'pirates', leader: 'actors/humans/pirates/pirate_captain.unit', leaderName: 'the pirate captain' },
  rotten: { plural: 'rotten soldiers', leader: 'actors/undead/rotten/rotten_templar.unit', leaderName: 'the rotten templar' },
  shambler: { plural: 'shamblers', leader: 'actors/beasts/shamblers/shambler_big.unit', leaderName: 'the great shambler' },
  spider: { plural: 'spiders', leader: 'actors/beasts/spiders/spider_black_elite.unit', leaderName: 'the elder black spider' },
  thief: { plural: 'thieves', leader: 'actors/humans/thieves/thief_chieftain.unit', leaderName: 'the thief chieftain' },
  troll: { plural: 'trolls', leader: 'actors/beasts/trolls/troll_ruler.unit', leaderName: 'the troll ruler' },
  wasp: { plural: 'wasps', leader: 'actors/beasts/wasps/red_jacket.unit', leaderName: 'the red hornet' },
  wasp_expert: { plural: 'wasps', leader: 'actors/beasts/wasps/black_jacket.unit', leaderName: 'the black hornet' },
  wolf_black: { plural: 'black wolves', leader: 'actors/beasts/wolves/wolf_worg.unit', leaderName: 'the worg' },
  wolf_demon: { plural: 'demon wolves', leader: 'actors/beasts/wolves/wolf_worg_demon.unit', leaderName: 'the demon worg' },
  wolf_grey: { plural: 'grey wolves', leader: 'actors/beasts/wolves/wolf_grey_elite.unit', leaderName: 'the grey pack leader' }
}
