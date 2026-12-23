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
