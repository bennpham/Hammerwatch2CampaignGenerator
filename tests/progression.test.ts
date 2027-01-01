import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, ENDGAME_START, generateCampaign } from '../src/generator'
import type { CampaignParameters, GeneratedFile } from '../src/generator'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level, Hw2Script } from '../src/generator/hw2/model'
import { enemyScalePatches, floatLiteral, ENEMY_AMOUNT_LINE, ENEMY_CAP_LINE, ENEMY_HP_LINE, XP_SCALE_LINE, xpScalePatch, xpToReachLevel } from '../src/generator/hw2/progression'
import { applyInstallPatches, newestUnpackedAssets } from '../src/main/packer'
import { HW2_ROOT, assetFile } from './hw2Install'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 2, floorsPerAct: 2, start: 'road', actZones: false, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}

function file(files: GeneratedFile[], path: string): string {
  const f = files.find((x) => x.path === path)
  if (f === undefined) throw new Error(`no ${path}`)
  return f.content
}

const levels = (files: GeneratedFile[]): Array<{ path: string; level: Hw2Level }> =>
  files.filter((f) => f.path.endsWith('.lvl')).map((f) => ({ path: f.path, level: readLevel(f.content).level }))

const str = (s: Hw2Script, name: string): string | undefined => {
  const p = s.params.find((x) => x.name === name)
  return p?.kind === 'string' ? p.value : undefined
}
const num = (s: Hw2Script, name: string): number | undefined => {
  const p = s.params.find((x) => x.name === name)
  return p?.kind === 'int' || p?.kind === 'float' ? p.value : undefined
}

const KIT = 'hw2cg_42_start_kit'

describe('progression options', () => {
  it('emit nothing at the defaults: no patch, no kit quest, no kit trigger, stock quest XP', () => {
    const r = gen()
    expect(r.patches.filter((p) => p.kind !== 'town')).toEqual([])
    expect(r.files.some((f) => f.path.startsWith('scripts/'))).toBe(false)
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    expect(inc).not.toContain(KIT)
    expect(inc).not.toContain('SetRepeatRewardFlag')
    expect(inc).toContain('AddRewardExperience(500);')
    expect(inc).toContain('AddRewardExperience(2000);')
    for (const l of levels(r.files)) expect(l.level.scripts.some((s) => str(s, 'QuestID') === KIT), l.path).toBe(false)
    expect(r.summary.progression).toEqual({ xpMultiplier: 1, startKit: null })
    expect(file(r.files, 'info.xml')).not.toMatch(/XP ×|New characters start/)
  })

  it('XP ×N: an install-time Player.as patch, never a shipped game file, and quest XP scaled by N', () => {
    const r = gen({ xpMultiplier: 2.5 })
    expect(r.patches.filter((p) => p.kind !== 'town')).toEqual([
      { file: 'scripts/Data/Player.as', find: 'const float XPScale = 1.0f;', replace: 'const float XPScale = 2.5f;', note: expect.any(String) }
    ])
    // invariant 8: the generator hands back the edit, not the file
    expect(r.files.some((f) => f.path.startsWith('scripts/'))).toBe(false)
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    expect(inc).toContain('AddRewardExperience(1250);') // town 500
    expect(inc).toContain('AddRewardExperience(2500);') // act 1 1000
    expect(inc).toContain('AddRewardExperience(5000);') // act 2 2000
    // the levels don't change with the XP rate
    expect(file(r.files, 'levels/hw2cg_42/act1_floor1.lvl')).toBe(file(gen().files, 'levels/hw2cg_42/act1_floor1.lvl'))
    expect(r.summary.progression.xpMultiplier).toBe(2.5)
  })

  it('writes the XPScale literal as an AngelScript float', () => {
    expect(floatLiteral(2)).toBe('2.0f')
    expect(floatLiteral(1.5)).toBe('1.5f')
    expect(floatLiteral(0.75)).toBe('0.75f')
    expect(floatLiteral(20)).toBe('20.0f')
    expect(xpScalePatch(1)).toBeNull()
    expect(xpScalePatch(3)!.replace).toBe('const float XPScale = 3.0f;')
  })

  it('uses the verified curve: 1000·(N-1)² XP to reach level N', () => {
    expect(xpToReachLevel(1)).toBe(0)
    expect(xpToReachLevel(2)).toBe(1000)
    expect(xpToReachLevel(5)).toBe(16000)
    expect(xpToReachLevel(30)).toBe(841000)
    expect(xpToReachLevel(50)).toBe(2401000)
  })

  it('start options: a hidden kit quest whose rewards sit behind a character flag, finished on every created character in every level', () => {
    const r = gen({ startLevel: 15, startTier: 'expert', startGold: 5000, xpMultiplier: 3 })
    const inc = file(r.files, 'tweak/quests/hw2cg_42.inc')
    const kit = inc.slice(inc.indexOf(`\tCreateQuest("${KIT}"`))
    expect(kit.split('\n').filter((l) => /^\t\w/.test(l))).toEqual([
      `\tCreateQuest("${KIT}", ".hw2cg_42.quest.kit.name", ".hw2cg_42.quest.kit.detail");`,
      '\tSetHidden(true);',
      '\tSetTurnIn(false);',
      // exact, not ×3: quest XP bypasses the multiplier
      '\tAddRewardExperience(196000);',
      '\tAddRewardTierUpgrade("expert");',
      '\tAddRewardGold(5000);',
      '\tSetRepeatRewardFlag("hw2cg_42_start_kit_given");'
    ])
    // the kit is the last quest, so the repeat-reward object it leaves active catches nothing else
    expect(kit.match(/CreateQuest|CreateDialog/g)).toHaveLength(1)
    expect(file(r.files, 'hw2cg_42.lang')).toContain('name="hw2cg_42.quest.kit.name"')

    const all = levels(r.files)
    expect(all).toHaveLength(2 + 4 + 2)
    for (const { path, level } of all) {
      const sets = level.scripts.filter((s) => s.cls === 'SetQuest' && str(s, 'QuestID') === KIT)
      expect(sets.map((s) => num(s, 'State')), path).toEqual([3, 0])
      const [finish, reset] = sets
      const trigger = level.scripts.find((s) => s.cls === 'GameEventTrigger' && s.label === 'start kit')!
      expect(num(trigger, 'Event')).toBe(10)
      expect(trigger.connections).toEqual([[reset.id, 0]])
      expect(reset.connections).toEqual([[finish.id, 100]])
    }
    expect(r.summary.progression.startKit).toEqual({ level: 15, tier: 'expert', gold: 5000, gear: 'none', hidden: false })
    expect(file(r.files, 'info.xml')).toContain('New characters start with level 15, expert, 5000 gold.')
  })

  it('gives the party the Hookshot in every level, but only if it has none (flooded prison pieces need it)', () => {
    const all = levels(gen().files)
    expect(all).toHaveLength(2 + 4 + 2)
    for (const { path, level } of all) {
      const give = level.scripts.filter((s) => s.cls === 'GivePlayerItem')
      expect(give.map((s) => str(s, 'Item')), path).toEqual(['hookpoint'])
      const check = level.scripts.find((s) => s.cls === 'CheckPlayerItem')!
      expect(str(check, 'Item')).toBe('hookpoint')
      expect(check.params.find((p) => p.name === 'OnFalse')!.value).toEqual([give[0].id])
      expect(check.params.some((p) => p.name === 'OnTrue')).toBe(false)
      // on entering the level and on a created character; nothing gives it unchecked
      const into = (id: number) => level.scripts.filter((s) => s.connections.some(([to]) => to === id))
      expect(into(check.id).map((s) => num(s, 'Event')).sort((a, b) => a! - b!), path).toEqual([9, 10].sort((a, b) => a - b))
      expect(into(give[0].id), path).toEqual([])
    }
  })

  it('a kit with only some options grants only those', () => {
    const inc = file(gen({ startGold: 750 }).files, 'tweak/quests/hw2cg_42.inc')
    const kit = inc.slice(inc.indexOf(`\tCreateQuest("${KIT}"`))
    expect(kit).toContain('AddRewardGold(750);')
    expect(kit).not.toContain('AddRewardExperience')
    expect(kit).not.toContain('AddRewardTierUpgrade')
    expect(kit).not.toContain('AddRewardEquipment')
  })

  it('start gear is one piece per slot at the start tier, two accessories', () => {
    // hunts pay in gear too
    const inc = file(gen({ startGear: 'rare', startTier: 'adept', sideQuests: 'none' }).files, 'tweak/quests/hw2cg_42.inc')
    const gear = inc.split('\n').filter((l) => l.includes('AddRewardEquipment')).map((l) => l.trim())
    expect(gear).toEqual(
      ['main', 'offhand', 'head', 'chest', 'hands', 'feet', 'accessory', 'accessory'].map((s) => `AddRewardEquipment("${s}", "rare", "adept");`)
    )
    // before the repeat-reward flag: the gear is a first-time reward, given once
    expect(inc.lastIndexOf('AddRewardEquipment')).toBeLessThan(inc.indexOf('SetRepeatRewardFlag'))
    // gear alone is a kit
    expect(file(gen({ startGear: 'common' }).files, 'tweak/quests/hw2cg_42.inc')).toContain(`CreateQuest("${KIT}"`)
  })

  it('the Endgame start preset is level 50, master and generous gold', () => {
    expect(ENDGAME_START).toEqual({ startLevel: 50, startTier: 'master', startGold: 100000, startGear: 'epic' })
    const inc = file(gen({ ...ENDGAME_START }).files, 'tweak/quests/hw2cg_42.inc')
    expect(inc).toContain('AddRewardExperience(2401000);')
    expect(inc).toContain('AddRewardTierUpgrade("master");')
    expect(inc).toContain('AddRewardGold(100000);')
    expect(inc).toContain('AddRewardEquipment("main", "epic", "master");')
  })

  it('stays deterministic with every option set', () => {
    const p = { xpMultiplier: 1.5, ...ENDGAME_START }
    const a = gen(p, 9)
    const b = gen(p, 9)
    expect(a.files).toEqual(b.files)
    expect(a.patches).toEqual(b.patches)
    // the dungeon follows the start tier (firstActTier 'start'); pinned to apprentice,
    // it doesn't depend on the progression options at all
    expect(a.summary.acts.every((x) => x.tier === 'master')).toBe(true)
    expect(gen({ ...p, firstActTier: 'apprentice' }, 9).summary.acts).toEqual(gen({}, 9).summary.acts)
  })

  it('rejects bad values instead of crashing', () => {
    for (const bad of [
      { xpMultiplier: 0 },
      { xpMultiplier: 0.4 },
      { xpMultiplier: 21 },
      { xpMultiplier: 1.234 },
      { xpMultiplier: Number.NaN },
      { enemyHealth: 0.4 },
      { enemyHealth: 5.5 },
      { enemyCount: 0.5 },
      { enemyCount: 3.5 },
      { startLevel: 0 },
      { startLevel: 51 },
      { startLevel: 2.5 },
      { startTier: 'legend' as never },
      { startGold: -1 },
      { startGold: 1_000_001 },
      { startGold: 10.5 },
      { startGear: 'mythic' as never }
    ]) {
      const r = generateCampaign({ ...DEFAULT_PARAMETERS, ...bad }, 1)
      expect(r.ok, JSON.stringify(bad)).toBe(false)
    }
    for (const good of [{ xpMultiplier: 0.5 }, { xpMultiplier: 20 }, { xpMultiplier: 1.25 }, { startLevel: 50 }, { startGold: 1_000_000 }]) {
      expect(generateCampaign({ ...DEFAULT_PARAMETERS, ...good }, 1).ok, JSON.stringify(good)).toBe(true)
    }
  })
})

describe('install-time patches', () => {
  const patch = xpScalePatch(2)!
  const fakeInstall = (files: Record<string, string>) => ({
    read: (p: string): string | null => files[p.replace(/\\/g, '/')] ?? null,
    list: (dir: string): string[] => (dir === 'G' ? ['unpacked_assets_99', 'unpacked_assets_137', 'scenarios'] : [])
  })

  it('patch the newest unpacked_assets copy into a scenario file at the same path', () => {
    const { read, list } = fakeInstall({
      'G/unpacked_assets_137/scripts/Data/Player.as': 'a\nconst float XPScale = 1.1f;\nconst float XPScale = 1.0f;\nb\n'
    })
    expect(newestUnpackedAssets('G', list)).toMatch(/unpacked_assets_137$/)
    const r = applyInstallPatches('G', [patch], read, list)
    expect(r).toEqual({ ok: true, files: [{ path: 'scripts/Data/Player.as', content: 'a\nconst float XPScale = 1.1f;\nconst float XPScale = 2.0f;\nb\n' }] })
  })

  it('scale the enemies, with every patch of one file in one file', () => {
    expect(enemyScalePatches(1, 1)).toEqual([])
    const { read, list } = fakeInstall({
      'G/unpacked_assets_137/scripts/Data/Misc.as': `${ENEMY_CAP_LINE}\n${ENEMY_HP_LINE}\n`,
      'G/unpacked_assets_137/scripts/WorldScript/Actors/PlaceEnemies.as': `${ENEMY_AMOUNT_LINE}\n`
    })
    expect(applyInstallPatches('G', enemyScalePatches(2, 1.5), read, list)).toEqual({
      ok: true,
      files: [
        { path: 'scripts/Data/Misc.as', content: 'const float EnemyPlacementAmountMaxMul = 2.0f;\nconst float EnemyHPMul = 2.0f;\n' },
        { path: 'scripts/WorldScript/Actors/PlaceEnemies.as', content: 'int num = int(Modifiers::lerp(scheme.m_amount, randf()) * 1.5f + 0.5f);\n' }
      ]
    })
    // the campaign's own files are the same: only the patches differ
    const plain = gen({}, 5)
    const scaled = gen({ enemyHealth: 2, enemyCount: 1.5 }, 5)
    expect(scaled.files.filter((f, i) => f.content !== plain.files[i].content).map((f) => f.path)).toEqual(['info.xml'])
    expect(scaled.patches.filter((p) => p.kind !== 'town').map((p) => p.file)).toEqual(['scripts/Data/Misc.as', 'scripts/Data/Misc.as', 'scripts/WorldScript/Actors/PlaceEnemies.as'])
  })

  it('refuse rather than ship a silent ×1: no install, no file, or a changed line', () => {
    expect(applyInstallPatches('G', [], () => null, () => []).ok).toBe(true)
    expect(applyInstallPatches('', [patch]).ok).toBe(false)
    const none = fakeInstall({})
    expect(applyInstallPatches('G', [patch], none.read, none.list).ok).toBe(false)
    const changed = fakeInstall({ 'G/unpacked_assets_137/scripts/Data/Player.as': 'const float XPScale = 1.2f;' })
    expect(applyInstallPatches('G', [patch], changed.read, changed.list).ok).toBe(false)
  })
})

describe.skipIf(HW2_ROOT === null)('the user install', () => {
  it('has the XPScale line exactly once in Player.as', () => {
    expect(assetFile('scripts/Data/Player.as').split(XP_SCALE_LINE)).toHaveLength(2)
  })

  it('has each enemy scaling line exactly once', () => {
    for (const line of [ENEMY_HP_LINE, ENEMY_CAP_LINE]) expect(assetFile('scripts/Data/Misc.as').split(line), line).toHaveLength(2)
    expect(assetFile('scripts/WorldScript/Actors/PlaceEnemies.as').split(ENEMY_AMOUNT_LINE)).toHaveLength(2)
  })
})
