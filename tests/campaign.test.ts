import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, FLOOR_THEMES, generateCampaign } from '../src/generator'
import type { CampaignParameters, GeneratedFile } from '../src/generator'
import { checkScenario, exitTargets, levelStarts, questOrderProblems } from '../src/generator/check'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level, Hw2Script } from '../src/generator/hw2/model'
import { roomExits } from '../src/generator/catalog/randomCave'
import { bossById } from '../src/generator/catalog/bosses'
import { floorTheme } from '../src/generator/catalog/themes'
import { buildBossArena, renderTestKitBuffs } from '../src/generator/levels/bossArena'

/** The M1/M2 layout (the road start, no act zones) unless a test asks otherwise; outdoor.test.ts covers the rest. */
function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}

function file(files: GeneratedFile[], path: string): string {
  const f = files.find((x) => x.path === path)
  if (f === undefined) throw new Error(`no ${path}`)
  return f.content
}

function lvl(files: GeneratedFile[], name: string): Hw2Level {
  return readLevel(file(files, `levels/hw2cg_42/${name}.lvl`)).level
}

function scripts(l: Hw2Level, cls: string): Hw2Script[] {
  return l.scripts.filter((s) => s.cls === cls)
}

function str(s: Hw2Script, name: string): string | undefined {
  const p = s.params.find((x) => x.name === name)
  return p?.kind === 'string' ? p.value : undefined
}

function num(s: Hw2Script, name: string): number | undefined {
  const p = s.params.find((x) => x.name === name)
  return p?.kind === 'int' || p?.kind === 'float' ? p.value : undefined
}

describe('prison lever gates', () => {
  const opens = (l: Hw2Level) => scripts(l, 'ExecuteScriptsGlobal').filter((s) => str(s, 'Type') === 'GlobalEventTrigger')

  it('open on arrival on prison floors only, after the pieces have spawned', () => {
    const levels = (theme: string) =>
      gen({ acts: 1, floorsPerAct: 2, theme })
        .files.filter((f) => /\.lvl$/.test(f.path))
        .map((f) => readLevel(f.content).level)
    const prison = levels('prison').filter((l) => opens(l).length > 0)
    expect(prison).toHaveLength(2)
    for (const l of prison) {
      expect(opens(l).map((s) => str(s, 'ScriptComment'))).toEqual(['on', 'left'])
      const autostart = scripts(l, 'GlobalEventTrigger').find((s) => s.connections.some(([to]) => to === opens(l)[0].id))!
      expect(str(autostart, 'EventName')).toBe('_autostart')
      for (const s of opens(l)) expect(autostart.connections).toContainEqual([s.id, 700])
    }
    for (const l of levels('cave_light')) expect(opens(l)).toEqual([])
  })
})

describe('generateCampaign', () => {
  it('is deterministic per seed', () => {
    expect(gen({}, 7).files).toEqual(gen({}, 7).files)
    expect(gen({}, 7).files).not.toEqual(gen({}, 8).files)
  })

  it('writes the files, all namespaced, and never info.sval', () => {
    const paths = gen({ acts: 1, floorsPerAct: 2 }).files.map((f) => f.path)
    expect(paths).toEqual([
      'info.xml',
      'logos.png',
      'hw2cg_42.lang',
      'tweak/quests/hw2cg_42.mas',
      'tweak/quests/hw2cg_42.inc',
      'tweak/hw2cg_42_travel.sval',
      'actors/npcs/hw2cg_42_giver.unit',
      'actors/npcs/hw2cg_42_keeper.unit',
      'actors/npcs/hw2cg_42_folk1.unit',
      'actors/npcs/hw2cg_42_folk2.unit',
      'actors/npcs/hw2cg_42_folk3.unit',
      'gui/hw2cg_42_victory.gui',
      'levels/hw2cg_42/start.lvl',
      'levels/hw2cg_42/town.lvl',
      'levels/hw2cg_42/act1_floor1.lvl',
      'levels/hw2cg_42/act1_floor2.lvl',
      'levels/hw2cg_42/act1_boss.lvl'
    ])
    expect(paths).not.toContain('info.sval')
    // four acts of three floors: 12 floors and 4 arenas besides the start and the town
    expect(gen().files.filter((f) => f.path.endsWith('.lvl'))).toHaveLength(2 + 12 + 4)
  })

  it('passes the scenario checks for many seeds, themes and shapes', () => {
    for (const theme of ['random', ...FLOOR_THEMES.map((t) => t.id)]) {
      for (const [acts, floorsPerAct, checkpointEvery] of [
        [1, 1, 1],
        [1, 5, 2],
        [4, 3, 3],
        [8, 2, 6]
      ]) {
        for (const seed of [0, 99, 2 ** 31 - 1]) {
          const r = generateCampaign({ ...DEFAULT_PARAMETERS, theme, acts, floorsPerAct, checkpointEvery }, seed)
          expect(r.ok, `${theme}/${acts}x${floorsPerAct} seed ${seed}: ${r.ok ? '' : r.errors.join('\n')}`).toBe(true)
          if (!r.ok) continue
          const levels = r.files.filter((f) => f.path.endsWith('.lvl')).map((f) => ({ path: f.path, level: readLevel(f.content).level }))
          // the re-read files pass too (no problem hides in the writer)
          expect(checkScenario(levels, { ownFiles: r.files.map((f) => f.path) })).toEqual([])
        }
      }
    }
    // 60+ campaigns: over the default 30 s while the game is running
  }, 120_000)

  it('defaults to 8 players and forced persistent characters', () => {
    const info = file(gen().files, 'info.xml')
    expect(info).toContain('<players min="1" max="8" />')
    expect(info).toContain('<modifier forced="true" id="PERSISTENT_CHARS" />')
    expect(info).not.toContain('Rogue-like')
    expect(file(gen({ persistentCharacters: false }).files, 'info.xml')).not.toContain('PERSISTENT_CHARS')
    expect(file(gen({ maxPlayers: 16 }).files, 'info.xml')).toContain('max="16"')
  })

  it('chains start → town → floors → arena → next act, with a hole home from every arena', () => {
    const r = gen({ acts: 2, floorsPerAct: 2 })
    const t = (name: string) => exitTargets(lvl(r.files, name)).map((x) => [x.level.replace('levels/hw2cg_42/', ''), x.startId])
    expect(t('start')).toEqual([['town.lvl', 'from_start']])
    expect(t('town')).toEqual([['act1_floor1.lvl', 'random-instance'], ['act2_floor1.lvl', 'random-instance']])
    expect(t('act1_floor1')).toEqual([
      ['town.lvl', 'from_act'],
      ['act1_floor2.lvl', 'random-instance']
    ])
    expect(t('act1_floor2')).toEqual([
      ['act1_floor1.lvl', 'random_secondary-instance'],
      ['act1_boss.lvl', 'from_floor']
    ])
    expect(t('act1_boss')).toEqual([
      ['town.lvl', 'town-return'],
      ['act2_floor1.lvl', 'random-instance']
    ])
    expect(t('act2_floor1')).toEqual([
      ['town.lvl', 'from_act'],
      ['act2_floor2.lvl', 'random-instance']
    ])
    expect(t('act2_boss')).toEqual([['town.lvl', 'town-return']])
    expect(scripts(lvl(r.files, 'act1_boss'), 'OpenPopupWindow')).toEqual([])
    expect(scripts(lvl(r.files, 'act2_boss'), 'OpenPopupWindow')).toHaveLength(1)
    expect(scripts(lvl(r.files, 'town'), 'AllPlayersTravel').map((s) => str(s, 'TravelAgencyID'))).toEqual(['hw2cg_42_waystone'])
  })

  it('spaces checkpoints along the descent, never at depth 1, and lists each at the waystone with the acts', () => {
    const cps = (p: Partial<CampaignParameters>) =>
      gen(p).summary.acts.flatMap((a) => a.floors.filter((f) => f.checkpoint).map((f) => f.depth))
    expect(cps({ acts: 4, floorsPerAct: 3, checkpointEvery: 3 })).toEqual([4, 7, 10])
    expect(cps({ acts: 2, floorsPerAct: 3, checkpointEvery: 2 })).toEqual([3, 5])
    expect(cps({ acts: 2, floorsPerAct: 3, checkpointEvery: 6 })).toEqual([])
    expect(cps({ acts: 2, floorsPerAct: 3, checkpointEvery: 6, checkpointBeforeBoss: true })).toEqual([3, 6])
    const r = gen({ acts: 4, floorsPerAct: 3, checkpointEvery: 3 })
    const travel = file(r.files, 'tweak/hw2cg_42_travel.sval')
    // acts 2, 3 and 4 open with depths 4, 7 and 10: each listed once, as the act
    const flags = [...travel.matchAll(/<s>flag<\/s><s>is<\/s><s>([^<]+)<\/s>/g)].map((m) => m[1])
    expect(flags).toEqual(['hw2cg_42_act1_reached', 'hw2cg_42_act1_cleared', 'hw2cg_42_act2_cleared', 'hw2cg_42_act3_cleared'])
    expect(travel.match(/<bool name="reset-level">true<\/bool>/g)).toHaveLength(4)
    // a checkpoint further into an act has an entry of its own
    const mid = file(gen({ acts: 2, floorsPerAct: 3, checkpointEvery: 2 }).files, 'tweak/hw2cg_42_travel.sval')
    expect([...mid.matchAll(/<s>is<\/s><s>([^<]+)<\/s>/g)].map((m) => m[1])).toEqual(['hw2cg_42_act1_reached', 'hw2cg_42_cp3', 'hw2cg_42_act1_cleared', 'hw2cg_42_cp5'])
    // the checkpoint floor sets its flag on entry and says so
    const cp = lvl(r.files, 'act2_floor1')
    expect(scripts(cp, 'SetFlag').map((s) => str(s, 'Flag'))).toEqual(['hw2cg_42_act2_reached', 'hw2cg_42_cp4'])
    expect(str(scripts(cp, 'AnnounceText')[0], 'Text')).toContain('Checkpoint')
    expect(file(gen({ freshFloors: false }).files, 'tweak/hw2cg_42_travel.sval')).not.toContain('reset-level')
  })

  it('never sends the party back through a finished act (hw2cg_71)', () => {
    const r = gen({ acts: 3, floorsPerAct: 1 })
    // no checkpoint floors past the acts' own, and the waystone still lists every act
    expect(file(r.files, 'tweak/hw2cg_42_travel.sval').match(/<string name="level">/g)).toHaveLength(3)
    // the boss's death, not the next act's arrival, sets the flag that opens it
    for (const n of [1, 2]) {
      const arena = lvl(r.files, `act${n}_boss`)
      expect(scripts(arena, 'SetFlag').map((s) => str(s, 'Flag'))).toContain(`hw2cg_42_act${n}_cleared`)
    }
    // run the town's entry checks with these flags set: which exits are left enabled?
    const open = (flags: string[]): string[] => {
      const town = lvl(r.files, 'town')
      const byId = new Map(town.scripts.map((s) => [s.id, s]))
      const ids = (s: Hw2Script, name: string): number[] => (s.params.find((p) => p.name === name)?.value as number[] | undefined) ?? []
      const enabled = new Map(town.scripts.map((s) => [s.id, s.enabled]))
      const run = (id: number): void => {
        const s = byId.get(id)!
        if (s.cls === 'CheckFlag') ids(s, flags.includes(str(s, 'Flag')!) ? 'OnTrue' : 'OnFalse').forEach(run)
        if (s.cls === 'ToggleScripts') for (const t of ids(s, 'Scripts')) enabled.set(t, num(s, 'State') === 1)
      }
      for (const t of scripts(town, 'GameEventTrigger')) if (t.label === 'guidance') for (const [id] of t.connections) run(id)
      const on = town.scripts.filter((s) => enabled.get(s.id))
      const exits = on.filter((s) => s.cls === 'AllPlayersLevelExit').map((s) => str(s, 'Level')!.replace(/^.*\//, ''))
      // the floating label always agrees with the exit
      expect(on.filter((s) => s.cls === 'ShowFloatingText')).toHaveLength(1)
      return exits
    }
    const [c1, c2, won] = ['hw2cg_42_act1_cleared', 'hw2cg_42_act2_cleared', 'hw2cg_42_victory']
    expect(open([])).toEqual(['act1_floor1.lvl'])
    expect(open(['hw2cg_42_act1_reached'])).toEqual(['act1_floor1.lvl'])
    expect(open([c1])).toEqual(['act2_floor1.lvl'])
    expect(open([c1, c2])).toEqual(['act3_floor1.lvl'])
    expect(open([c1, c2, won])).toEqual(['act3_floor1.lvl'])
  })

  it('enters floors fresh going down and never going up', () => {
    const resetsOf = (l: Hw2Level): boolean => scripts(l, 'SetScriptParamBool').some((s) => str(s, 'Param') === 'ResetLevel')
    const r = gen({ acts: 2, floorsPerAct: 2 })
    // every deeper exit resets (the last one into the arena always); the up exits are plain SetScriptParamStrings
    for (const name of ['act1_floor1', 'act1_floor2', 'act2_floor1', 'act2_floor2']) expect(resetsOf(lvl(r.files, name)), name).toBe(true)
    const holeIn = scripts(lvl(r.files, 'town'), 'AllPlayersLevelExit')[0]
    expect(holeIn.params.some((p) => p.name === 'ResetLevel')).toBe(true)
    const onward = scripts(lvl(r.files, 'act1_boss'), 'AllPlayersLevelExit').find((s) => str(s, 'Level')!.includes('act2'))!
    expect(onward.params.some((p) => p.name === 'ResetLevel')).toBe(true)
    const home = scripts(lvl(r.files, 'act1_boss'), 'AllPlayersLevelExit').find((s) => str(s, 'Level')!.includes('town'))!
    expect(home.params.some((p) => p.name === 'ResetLevel')).toBe(false)
    // off: only the arenas reset
    const off = gen({ acts: 2, floorsPerAct: 2, freshFloors: false })
    expect(resetsOf(lvl(off.files, 'act1_floor1'))).toBe(false)
    expect(resetsOf(lvl(off.files, 'act1_floor2'))).toBe(true)
  })

  it('gives each boss the part of its official arena it cannot fight without', () => {
    const arena = (id: string): Hw2Level =>
      buildBossArena({
        theme: floorTheme('cave_light')!,
        boss: bossById(id)!,
        victoryFlag: 'v',
        home: { level: 'levels/x/town.lvl', startId: 'back' },
        announce: { title: 't', text: 't' },
        fight: { title: 't', text: 't' },
        victory: { title: 't', text: 't' },
        testKit: { buff: 'tweak/x_testkit.sval:invulnerable' }
      })
    const spawnOf = (l: Hw2Level): Hw2Script => l.scripts.find((s) => s.cls === 'SpawnUnit' && str(s, 'UnitType')!.includes('/bosses/'))!
    // Judge: a boss bar on the spawned boss
    const judge = arena('judge')
    const bar = judge.scripts.find((s) => s.cls === 'CreateBossBar')!
    expect(bar.params.find((p) => p.name === '#Actors')!.value).toEqual([[spawnOf(judge).id, 'LastSpawned']])
    // Blight: event_intro, ranged, after the spawn
    const intro = arena('blight').scripts.find((s) => s.cls === 'GlobalEventRanged')!
    expect(str(intro, 'EventName')).toBe('event_intro')
    // Malgar: a closed loop of malgar_wp nodes
    const nodes = arena('malgar').scripts.filter((s) => s.cls === 'PathNode')
    expect(nodes.length).toBe(12)
    expect(nodes.every((n) => n.label === 'malgar_wp')).toBe(true)
    const next = new Set(nodes.map((n) => (n.params.find((p) => p.name === 'NextNode')!.value as number[])[0]))
    expect(next).toEqual(new Set(nodes.map((n) => n.id)))
    // Doombringer: introduced and perched west before he spawns, landing node on the perch
    const doom = arena('doombringer')
    const flags = doom.scripts.filter((s) => s.cls === 'SetFlag').map((s) => str(s, 'Flag'))
    expect(flags).toEqual(expect.arrayContaining(['doombringer_introduced', 'west_side', 'flying', 'landing']))
    const landing = doom.scripts.find((s) => s.label === 'landing_wp')!
    expect([landing.x, landing.y]).toEqual([spawnOf(doom).x, spawnOf(doom).y])
    // Archibald: waves counted down, each start fired by the last wave's check, and the
    // legion's end fades him out and wins (the debug statue ends it too)
    const arch = arena('archibald')
    const starts = arch.scripts.filter((s) => s.cls === 'ScriptLink' && /^wave \d$/.test(s.label ?? ''))
    expect(starts.length).toBe(4)
    const checks = arch.scripts.filter((s) => s.cls === 'CheckVariables')
    expect(checks.length).toBe(4)
    const byId = new Map(arch.scripts.map((s) => [s.id, s]))
    const onTrue = (c: Hw2Script): Hw2Script => byId.get((c.params.find((p) => p.name === 'OnTrue')!.value as number[])[0])!
    for (let w = 0; w < 3; w++) {
      const gap = onTrue(checks[w])
      expect(gap.connections.map((c) => c[0])).toEqual([starts[w + 1].id])
    }
    const end = onTrue(checks[3])
    expect(end.label).toBe('legion beaten')
    const won = arch.scripts.find((s) => s.label === 'won')!
    expect(end.connections.map((c) => c[0])).toContain(won.id)
    const spawnedSoldiers = arch.scripts.filter((s) => s.cls === 'SpawnUnit' && str(s, 'UnitType')!.includes('_archibald.unit'))
    expect(spawnedSoldiers.length).toBe(30)
    // nobody without a setup gets one
    expect(arena('sinkage').scripts.some((s) => ['CreateBossBar', 'GlobalEventRanged', 'PathNode'].includes(s.cls))).toBe(false)
    // the test kit buffs its user instead of ToggleImmortality, which players ignore
    expect(judge.scripts.some((s) => s.cls === 'ToggleImmortality')).toBe(false)
    expect(judge.scripts.find((s) => s.cls === 'DamageUnits' && str(s, 'Buff') !== undefined)).toBeDefined()
    expect(renderTestKitBuffs()).toContain('<float name="dmg-taken-mul">0</float>')
  })

  it('tiers the party up: act 1 in town, the next act from each boss, a late joiner to its act', () => {
    const inc = (p: Partial<CampaignParameters> = {}): string => file(gen(p).files, 'tweak/quests/hw2cg_42.inc')
    const quest = (text: string, id: string): string => {
      const from = text.indexOf(`\tCreateQuest("${id}"`)
      const to = text.indexOf('\tCreateQuest(', from + 1)
      return text.slice(from, to < 0 ? undefined : to)
    }
    // the default ladder: apprentice, adept, expert, master; act 1 is apprentice, so town gives none
    const d = inc()
    expect(quest(d, 'hw2cg_42_mq_town')).not.toContain('AddRewardTierUpgrade')
    expect(quest(d, 'hw2cg_42_mq_act1_boss')).toContain('AddRewardTierUpgrade("adept");')
    expect(quest(d, 'hw2cg_42_mq_act2_boss')).toContain('AddRewardTierUpgrade("expert");')
    expect(quest(d, 'hw2cg_42_mq_act3_boss')).toContain('AddRewardTierUpgrade("master");')
    expect(quest(d, 'hw2cg_42_mq_act4_boss')).not.toContain('AddRewardTierUpgrade')
    // a late joiner's catch-up quest per act above apprentice, cycled in that act's levels only
    expect(quest(d, 'hw2cg_42_tier_act1')).toBe('')
    expect(quest(d, 'hw2cg_42_tier_act3')).toContain('AddRewardTierUpgrade("expert");')
    const r = gen()
    const cycled = (name: string): string[] =>
      scripts(lvl(r.files, name), 'SetQuest')
        .map((s) => str(s, 'QuestID')!)
        .filter((q) => q.includes('_tier_act'))
    expect(new Set(cycled('act3_floor1'))).toEqual(new Set(['hw2cg_42_tier_act3']))
    expect(new Set(cycled('act3_boss'))).toEqual(new Set(['hw2cg_42_tier_act3']))
    expect(cycled('act1_floor1')).toEqual([])
    expect(cycled('town')).toEqual([])
    // a strong first act: everyone is raised on reaching the town
    expect(quest(inc({ firstActTier: 'expert' }), 'hw2cg_42_mq_town')).toContain('AddRewardTierUpgrade("expert");')
    // all master (an Endgame start): no boss tier-ups, nothing to catch up past the town
    const m = inc({ startTier: 'master' })
    expect(quest(m, 'hw2cg_42_mq_act1_boss')).not.toContain('AddRewardTierUpgrade')
    // off: no tier rewards outside the start kit
    expect(inc({ tierUps: false, firstActTier: 'expert' })).not.toContain('AddRewardTierUpgrade')
  })

  it('raises the tier across the acts and climbs the boss ladder to the strongest', () => {
    const acts = gen({ acts: 4 }).summary.acts
    expect(acts.map((a) => a.tier)).toEqual(['apprentice', 'adept', 'expert', 'master'])
    expect(acts[0].boss).toBe('Commodore Sinkage')
    expect(acts[3].boss).toBe('Archibald Steelwill')
    expect(gen({ acts: 1 }).summary.acts.map((a) => a.tier)).toEqual(['apprentice'])
    const two = gen({ acts: 2 }).summary.acts
    expect(two.map((a) => a.tier)).toEqual(['apprentice', 'master'])
    // the first act's enemies follow the start tier by default, or a tier of their own
    expect(gen({ acts: 4, startTier: 'master' }).summary.acts.map((a) => a.tier)).toEqual(['master', 'master', 'master', 'master'])
    expect(gen({ acts: 3, startTier: 'adept' }).summary.acts.map((a) => a.tier)).toEqual(['adept', 'expert', 'master'])
    expect(gen({ acts: 4, startTier: 'master', firstActTier: 'apprentice' }).summary.acts.map((a) => a.tier)).toEqual(['apprentice', 'adept', 'expert', 'master'])
    expect(generateCampaign({ ...DEFAULT_PARAMETERS, firstActTier: 'legend' as never }, 1).ok).toBe(false)
    // no act repeats the look of the one before it
    const looks = gen({ acts: 8 }).summary.acts.map((a) => a.theme)
    for (let i = 1; i < looks.length; i++) expect(looks[i]).not.toBe(looks[i - 1])
  })

  it('gives every level an announcement that fits, a minimap reveal and a ping waypoint', () => {
    const r = gen()
    for (const name of ['start', 'town', 'act1_floor1', 'act1_floor2', 'act1_boss']) {
      const l = lvl(r.files, name)
      const ann = scripts(l, 'AnnounceText')[0]
      expect(str(ann, 'Title')!.length, name).toBeLessThanOrEqual(30)
      expect(str(ann, 'Text')!.length, name).toBeLessThanOrEqual(50)
      expect(scripts(l, 'ExploreMinimap'), name).toHaveLength(1)
      expect(scripts(l, 'WaypointAdd').some((w) => str(w, 'Sprite') === 'waypoint-player-ping'), name).toBe(true)
    }
  })

  it('puts the floor waypoint on the exit it reveals', () => {
    const r = gen()
    const f1 = lvl(r.files, 'act1_floor1')
    const room = str(scripts(f1, 'SpawnPrefab')[0], 'Prefab')!
    const reveal = scripts(f1, 'ExecuteScriptsRanged')[0]
    const way = scripts(f1, 'WaypointAdd')[0]
    const exits = roomExits(room)
    // the reveal sits on the exit's link (offset from its origin), the waypoint by its door
    expect(exits.some((e) => Math.abs(e.x - way.x) <= 16 && Math.abs(e.y - way.y) <= 16)).toBe(true)
    expect(Math.hypot(reveal.x - way.x, reveal.y - way.y)).toBeLessThan(220)
    expect(str(reveal, 'ScriptComment')).toBe('show_secondary_exit')
  })

  it('has a Town respawn point named by a .lang key, and none outside town', () => {
    const r = gen()
    const respawns = r.files
      .filter((f) => f.path.endsWith('.lvl'))
      .flatMap((f) => scripts(readLevel(f.content).level, 'SetRespawnPoint').map((s) => ({ path: f.path, s })))
    expect(respawns).toHaveLength(1)
    expect(respawns[0].path).toBe('levels/hw2cg_42/town.lvl')
    expect(num(respawns[0].s, 'SpawnpointType')).toBe(1)
    const name = str(respawns[0].s, 'Name')!
    expect(name).toBe('.hw2cg_42.location.town')
    expect(file(r.files, 'hw2cg_42.lang')).toContain('<string name="hw2cg_42.location.town">')
  })

  it('builds the boss arena to survive the boss-bar bug: reset entry, no save, spawn on step-in', () => {
    const r = gen({ acts: 1, floorsPerAct: 2 })
    const arena = lvl(r.files, 'act1_boss')
    expect(arena.gameMode?.allowSave).toBe(false)
    expect(levelStarts(arena)).toEqual(new Set(['from_floor']))
    const f2 = lvl(r.files, 'act1_floor2')
    const reset = scripts(f2, 'SetScriptParamBool')
    expect(reset.map((s) => str(s, 'Param'))).toEqual(['ResetLevel'])
    const step = scripts(arena, 'AreaTrigger')[0]
    const spawn = scripts(arena, 'SpawnUnit').find((s) => str(s, 'UnitType')!.startsWith('actors/bosses/'))!
    expect(spawn.executeOnStart).toBe(false)
    expect(step.connections.map(([id]) => id)).toContain(spawn.id)
    const popup = scripts(arena, 'OpenPopupWindow')[0]
    // our own popup, in the plain PopupWindow: the stock one's buttons crash without a slideshow window
    expect(str(popup, 'Filename')).toBe('gui/hw2cg_42_victory.gui')
    expect(str(popup, 'Class')).toBeUndefined()
    const gui = file(r.files, 'gui/hw2cg_42_victory.gui')
    expect([...gui.matchAll(/func="([^"]+)"/g)].map((m) => m[1])).toEqual(['close'])
    // every text it shows is in the .lang file that ships
    const texts = [...gui.matchAll(/text="\.([^"]+)"/g)].map((m) => m[1])
    expect(texts).toHaveLength(5)
    for (const t of texts) expect(file(r.files, 'hw2cg_42.lang')).toContain(`<string name="${t}">`)
    // it opens before the hole home does, so nobody can leave without seeing it
    const won = arena.scripts.find((s) => s.label === 'won')!
    const delayTo = (id: number): number => won.connections.find(([to]) => to === id)![1]
    const hole = scripts(arena, 'ToggleScripts').find((s) => delayTo(s.id) !== undefined)!
    expect(delayTo(popup.id)).toBeLessThan(delayTo(hole.id))
  })

  it('starts the main quest on a new character and on entry, and chains the giver prompts', () => {
    const r = gen()
    const start = lvl(r.files, 'start')
    const created = scripts(start, 'GameEventTrigger').find((s) => num(s, 'Event') === 10)!
    const check = scripts(start, 'CheckQuest')[0]
    expect(created.connections.map(([id]) => id)).toEqual([check.id])
    expect(str(check, 'QuestID')).toBe('hw2cg_42_mq_town')
    expect(num(check, 'State')).toBe(0)
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    // one prompt per quest, in chain order, then the talk lines: after the victory, and until then
    const giver = inc.split('\tCreateDialog(').find((d) => d.startsWith('"hw2cg_42_giver"'))!
    const prompts = [...giver.matchAll(/^\t(AddQuestPrompt|AddTimedPrompt)\("([^"]*)"\);/gm)]
    expect(prompts.map((m) => `${m[1]}:${m[2]}`)).toEqual(['AddQuestPrompt:hw2cg_42_mq_town', 'AddQuestPrompt:hw2cg_42_mq_act1', 'AddTimedPrompt:', 'AddTimedPrompt:'])
    expect(inc).toContain('AddConditional("<s>quest</s><s>not finished</s><s>hw2cg_42_mq_town</s>");')
    expect(inc).toContain('AddRewardQuest("hw2cg_42_mq_act1_boss");')
    // handing in the town quest starts act 1 (nothing to accept), and act 1's way in finishes it for a party that skipped the giver
    expect(inc).toContain('AddRewardQuest("hw2cg_42_mq_act1");')
    const finishesTown = (name: string) => scripts(lvl(r.files, name), 'SetQuest').some((s) => str(s, 'QuestID') === 'hw2cg_42_mq_town' && num(s, 'State') === 3)
    expect(finishesTown('act1_floor1')).toBe(true)
    expect(finishesTown('act1_floor2')).toBe(false)
    expect(inc).not.toContain('<s>time</s>')
    const mas = file(r.files, 'tweak/quests/hw2cg_42.mas')
    expect(mas).toContain('%include "tweak/quests/hw2cg_42.inc"')
    expect(mas).toContain('GenerateFiles("temp/hw2cg_42_quests.sval", "temp/hw2cg_42_dialog.sval");')
    const npc = file(r.files, 'actors/npcs/hw2cg_42_giver.unit')
    expect(npc).toContain('<f>0</f><s>temp/hw2cg_42_dialog.sval:hw2cg_42_giver</s>')
    expect(npc.match(/<f>/g)).toHaveLength(2)
  })

  it('places the road enemies from an on-start link, not from _autostart (no level_setup.pfb there)', () => {
    const start = lvl(gen().files, 'start')
    const place = scripts(start, 'PlaceEnemies')[0]
    const link = start.scripts.find((s) => s.connections.some(([id]) => id === place.id))!
    expect(link.cls).toBe('ScriptLink')
    expect(link.executeOnStart).toBe(true)
    expect(scripts(start, 'EnemyPlacement')).toHaveLength(2)
    expect(start.prefabs).toEqual([])
  })

  it('puts a shopkeeper behind the stall; both sell better stock as acts are reached', () => {
    const r = gen({ acts: 4 })
    const town = lvl(r.files, 'town')
    expect(town.units.some((u) => u.path === 'actors/npcs/hw2cg_42_keeper.unit')).toBe(true)
    expect(file(r.files, 'actors/npcs/hw2cg_42_keeper.unit')).toContain('temp/hw2cg_42_dialog.sval:hw2cg_42_keeper')
    // the stall: one ShopArea per tier, the chain's head checks the highest tier first
    const tiers = ['donnie_shop', 'donnie_shop2', 'lannern_shop', 'axiana_shop2'].map((s) => `tweak/shop/shops.sval:${s}`)
    expect(scripts(town, 'ShopArea').map((s) => str(s, 'Shop'))).toEqual(tiers)
    const checks = scripts(town, 'CheckFlag').filter((s) => !s.label?.startsWith('hole'))
    expect(checks.map((s) => str(s, 'Flag'))).toEqual(['hw2cg_42_act2_reached', 'hw2cg_42_act3_reached', 'hw2cg_42_act4_reached'])
    const use = scripts(town, 'UseTrigger').find((s) => s.label === 'Armory')!
    expect(use.connections.map(([id]) => id)).toEqual([checks[2].id])
    // the keeper: highest tier's prompt first, each behind its act flag, the lowest unconditional
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    const keeper = inc.slice(inc.indexOf('CreateDialog("hw2cg_42_keeper"'), inc.indexOf('CreateQuest('))
    expect([...keeper.matchAll(/AddShopPrompt\("tweak\/shop\/shops\.sval:(\w+)"\)/g)].map((m) => m[1])).toEqual(['axiana_shop2', 'lannern_shop', 'donnie_shop2', 'donnie_shop'])
    expect(keeper.match(/AddConditional/g)).toHaveLength(3)
  })

  it('adds the debug kill statue only when asked, without changing the campaign', () => {
    const plain = gen()
    const debug = gen({ debugTools: true })
    expect(scripts(lvl(plain.files, 'act1_boss'), 'DamageUnits')).toEqual([])
    const kill = scripts(lvl(debug.files, 'act1_boss'), 'DamageUnits')
    expect(kill).toHaveLength(1)
    expect(file(debug.files, 'info.xml')).toContain('#42 (debug)')
    expect(debug.summary).toEqual(plain.summary)
    expect(file(debug.files, 'levels/hw2cg_42/act1_floor1.lvl')).toBe(file(plain.files, 'levels/hw2cg_42/act1_floor1.lvl'))
  })

  it('rejects bad parameters instead of crashing', () => {
    for (const bad of [{ maxPlayers: 0 }, { maxPlayers: 17 }, { floorsPerAct: 0 }, { floorsPerAct: 1.5 }, { theme: 'lava' }, { name: ' ' }, { lootChance: 2 }]) {
      const r = generateCampaign({ ...DEFAULT_PARAMETERS, ...bad }, 1)
      expect(r.ok, JSON.stringify(bad)).toBe(false)
    }
    expect(generateCampaign(DEFAULT_PARAMETERS, -1).ok).toBe(false)
    expect(generateCampaign(DEFAULT_PARAMETERS, 1.5).ok).toBe(false)
  })
})

describe('quest order', () => {
  it('creates every quest before the quest that gives it: the game resolves rewards while loading (Z11)', () => {
    const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 4, floorsPerAct: 1 }, 42)
    if (!r.ok) throw new Error(r.errors.join('\n'))
    const inc = r.files.find((f) => f.path === 'tweak/quests/hw2cg_42.inc')!.content
    expect(questOrderProblems(inc)).toEqual([])
    // the whole chain is there: town → act 1 → its boss → act 2 → …
    expect([...inc.matchAll(/AddRewardQuest\("hw2cg_42_([^"]+)"\)/g)].map((m) => m[1]).sort()).toEqual(
      ['mq_act1', 'mq_act1_boss', 'mq_act2', 'mq_act2_boss', 'mq_act3', 'mq_act3_boss', 'mq_act4', 'mq_act4_boss'].sort()
    )
    expect(questOrderProblems('\tCreateQuest("a", "", "");\n\tAddRewardQuest("b");\n\tCreateQuest("b", "", "");\n')).toEqual(['AddRewardQuest names quest "b" before it is created'])
  })
})
