import { actDescent, actEntrance, actTownPath, firstActTierOf, floorLinks, onwardFrom, openedFlag, planCampaign, startTierOf, TOWN_SHOP } from './campaign'
import type { ActPlan, CampaignPlan } from './campaign'
import { START_FROM_ABOVE, START_FROM_BELOW } from './catalog/randomCave'
import { Rand } from './core/rand'
import type { Hw2Level } from './hw2/model'
import { buildOutdoorZone, ZONE_FROM_ABOVE, ZONE_FROM_BELOW } from './levels/outdoorZone'
import type { OutdoorZoneSpec } from './levels/outdoorZone'
import { BIOMES } from './outdoor/biomes'
import { shopRef } from './catalog/assets'
import { stockTown } from './catalog/stockTowns'
import { checkScenario, questOrderProblems } from './check'
import type { LevelFile } from './check'
import { LOOT_CHANCE, validateParameters } from './config/parameters'
import type { CampaignParameters } from './config/parameters'
import type { GeneratedFile, InstallPatch, TownImport } from './files'
import { renderLevel } from './hw2/levelWriter'
import { scenarioLogoBase64 } from './hw2/logo'
import { enemyScalePatches, scaledQuestXp, xpScalePatch, xpToReachLevel } from './hw2/progression'
import { renderInfoXml } from './hw2/scenario'
import { LangTable, QuestScript, flagConditional, questConditional, renderNpcUnit, renderQuestMas, renderTravelSval } from './hw2/textFiles'
import type { TravelAgency } from './hw2/textFiles'
import { buildBossArena } from './levels/bossArena'
import { renderVictoryPopup, renderVictorySlide } from './hw2/victoryPopup'
import { buildFloor } from './levels/builtFloor'
import { buildCaveFloor } from './levels/caveFloor'
import { addHookshot, addOpening, addStartKit } from './levels/common'
import { addLateGear } from './levels/stash'
import { ROUTE_OPENING } from './catalog/hw2Route'
import { gearCaches, gearFoundFlag, gearQuest, isExile } from './exile'
import { actTownLayout } from './levels/actTown'
import { buildStartZone } from './levels/startZone'
import { buildTown, FROM_ACT, FROM_START, SQUARE_TOWN, TOWN_RETURN_START, townSpots } from './levels/town'
import type { TownSpec } from './levels/town'
import { ARENA_HELP, FRONT_ALLIES } from './levels/war'
import type { WarSpec } from './levels/war'
import type { MixSpec } from './levels/mixed'
import { RAID_ALLIES } from './levels/siege'
import type { Raid } from './levels/siege'
import { fireUnit, renderFireFiles } from './hw2/fireFiles'
import { floorTheme } from './catalog/themes'
import type { Tier } from './catalog/themes'
import { TRAINER_BODY, questShopFile, questShops, renderQuestShops, writeTrainer } from './townServices'
import { floorSideQuests, sideQuestTitle, writeTownsfolk } from './sideQuests'

export type { CampaignParameters } from './config/parameters'
export type { GeneratedFile, InstallPatch, TownImport } from './files'
export { DEFAULT_PARAMETERS, ENDGAME_START, LIMITS, MULTIPLIER_RANGES, validateParameters } from './config/parameters'
export type { MultiplierOption } from './config/parameters'
export { DEFAULT_PRESET, PRESETS, PRESET_GROUPS, presetById } from './config/presets'
export type { Preset, PresetGroup } from './config/presets'
export { CHOICES, LIST_OPTIONS } from './config/choices'
export type { Choice, ListOption } from './config/choices'
export { parseParameters, renderParameters } from './config/parametersFile'
export { scenarioIdFor } from './campaign'

export interface CampaignSummary {
  /** how the campaign opens, and the start zone's biome */
  start: { kind: string; biome: string | null }
  town: string
  /** what the town is built from: `square`, or a stock town's id */
  townLook: string
  questGiver: string
  acts: Array<{
    number: number
    name: string
    theme: string
    tier: string
    race: string
    boss: string
    /** the bosses who share its arena */
    companions: string[]
    /** total war: the race that drops into the act's packs, or null */
    invaders: string | null
    /** mixed enemies: the other races among its packs */
    mixed: string[]
    /** the outdoor zone's biome, or null */
    zone: string | null
    /** hub model B: the name of the act's own town, or null */
    town: string | null
    /** the townsfolk's optional jobs, as the quest log names them */
    sideQuests: string[]
    floors: Array<{ depth: number; room: string; size: string; exit: string; checkpoint: boolean }>
  }>
  progression: {
    /** kill XP ×N through the install-time `Player.as` patch; quest XP scaled by the generator */
    xpMultiplier: number
    /** the start kit each new character gets once; null when there is none */
    startKit: { level: number; tier: string; gold: number; gear: string; /** the gear and gold are hidden in town */ hidden: boolean } | null
  }
}

/**
 * `patches` are base-game files to override with a small edit, applied by the
 * installer to the user's own copy (CLAUDE.md invariant 8). Empty by default.
 */
export type GenerateResult =
  | { ok: true; scenarioId: string; seed: number; files: GeneratedFile[]; patches: InstallPatch[]; summary: CampaignSummary }
  | { ok: false; errors: string[] }

/**
 * Generate a whole campaign. Pure and deterministic: the same parameters and
 * seed give byte-identical files. With no seed one is drawn. Bad parameters
 * return `{ok:false}`; a structural problem in the output is a generator bug
 * and is returned the same way, never shipped.
 */
export function generateCampaign(params: CampaignParameters, seed?: number): GenerateResult {
  const valid = validateParameters(params)
  if (!valid.ok) return valid
  const s = seed ?? Math.floor(Math.random() * 2 ** 31)
  if (!Number.isInteger(s) || s < 0 || s >= 2 ** 31) return { ok: false, errors: [`seed must be a whole number from 0 to ${2 ** 31 - 1} (got ${s})`] }

  const plan = planCampaign(params, s)
  const out = buildFiles(plan, params)
  if (out.problems.length > 0) return { ok: false, errors: out.problems.map((p) => `internal: ${p}`) }

  const problems = checkScenario(out.levels, {
    ownFiles: out.files.map((f) => f.path),
    langKeys: out.lang.keys(),
    travel: out.travel.map((a) => ({ id: a.id, destinations: a.destinations.map((d) => ({ level: d.level, spawnId: d.spawnId })) })),
    startLevels: [plan.paths.start]
  })
  // the keys the shipped file defines, not the table's: a key added after the file was rendered is missing in the game
  const langFile = out.files.find((f) => f.path.endsWith('.lang'))!.content
  const shipped = [...langFile.matchAll(/<string name="([^"]+)">/g)].map((m) => m[1])
  problems.push(...missingLangRefs(out.files, shipped, plan.id))
  for (const f of out.files) if (f.path.endsWith('.inc')) problems.push(...questOrderProblems(f.content).map((p) => `${f.path}: ${p}`))
  if (problems.length > 0) return { ok: false, errors: problems.map((p) => `internal: ${p}`) }

  const xpPatch = xpScalePatch(params.xpMultiplier)
  return {
    ok: true,
    scenarioId: plan.id,
    seed: s,
    files: out.files,
    patches: [...(xpPatch === null ? [] : [xpPatch]), ...enemyScalePatches(params.enemyHealth, params.enemyCount), ...out.towns],
    summary: {
      start: { kind: plan.start.kind, biome: plan.start.biome },
      town: plan.townName,
      townLook: plan.town,
      questGiver: plan.giverName,
      acts: plan.acts.map((a) => ({
        number: a.number,
        name: a.name,
        theme: a.theme.id,
        tier: a.tier,
        race: a.race,
        boss: a.boss.name,
        companions: a.companions.map((b) => b.name),
        invaders: a.invaders,
        mixed: a.mixed,
        zone: a.zone?.biome ?? null,
        town: a.town?.name ?? null,
        sideQuests: plan.folk.flatMap((f) => f.quests.filter((q) => q.act === a.number).map((q) => `${sideQuestTitle(plan, q)} (${f.name})`)),
        floors: a.floors.map((f) => ({
          depth: f.depth,
          room: f.ground.kind === 'room' ? f.ground.room : `${a.theme.id}, ${f.ground.layout.rooms.length} rooms`,
          size: f.size,
          exit: f.ground.kind === 'room' ? f.ground.exit.dir : 'north',
          checkpoint: f.checkpoint !== null
        }))
      })),
      progression: {
        xpMultiplier: params.xpMultiplier,
        startKit: hasStartKit(params) ? { level: params.startLevel, tier: params.startTier, gold: params.startGold, gear: params.startGear, hidden: isExile(params) } : null
      }
    }
  }
}

/** Whether new characters get a start kit (any start option above the stock level 1, apprentice, 0 gold). */
/** Acts whose levels catch a late joiner up to their tier: above apprentice, with tier-ups on. */
function tierCatchUps(params: CampaignParameters, acts: CampaignPlan['acts']): CampaignPlan['acts'] {
  return params.tierUps ? acts.filter((a) => a.tier !== 'apprentice') : []
}

export function hasStartKit(params: CampaignParameters): boolean {
  return params.startLevel > 1 || params.startTier !== 'apprentice' || params.startGold > 0 || params.startGear !== 'none'
}

/** `Equipment::ParseItemSlot` names (Equipment.as): one piece per slot, two accessories */
export const START_GEAR_SLOTS = ['main', 'offhand', 'head', 'chest', 'hands', 'feet', 'accessory', 'accessory'] as const

interface BuiltFiles {
  /** stock towns for the installer to build */
  towns: TownImport[]
  /** levels the generator couldn't build (an outdoor zone out of attempts) */
  problems: string[]
  files: GeneratedFile[]
  levels: LevelFile[]
  lang: LangTable
  travel: TravelAgency[]
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** the other races of an act on one of its levels (0: the zone, then the floors); undefined without any */
const mixOf = (plan: CampaignPlan, a: ActPlan, level: number): MixSpec | undefined => (a.mixed.length === 0 ? undefined : { races: a.mixed, seed: (plan.seed ^ Math.imul(64 * a.number + level, 0x5bd1e995)) >>> 1 })

/** what a level of `tier` needs to be a battlefield; undefined when there is no total war */
const warOf = (invaders: string | null, tier: Tier): WarSpec | undefined => (invaders === null ? undefined : { invaders, allies: FRONT_ALLIES[tier] })
const actLabel = (a: ActPlan): string => `Act ${a.number}: ${a.name}`

function buildFiles(plan: CampaignPlan, params: CampaignParameters): BuiltFiles {
  const { id, townName, giverName, acts } = plan
  const first = acts[0]
  const last = acts[acts.length - 1]
  const L = new LangTable()
  const k = (key: string, text: string): string => L.add(`${id}.${key}`, text)
  const townKey = k('location.town', townName)
  const stock = stockTown(plan.town)
  const layout = stock?.layout ?? SQUARE_TOWN
  // the exile: the start gear and gold, hidden in town (exile.ts)
  const caches = gearCaches(id, params)

  // --- the quest giver: one prompt at a time (G1) ----------------------------------------
  const dialogFile = `temp/${id}_dialog.sval`
  const giverDialog = `${id}_giver`
  const keeperDialog = `${id}_keeper`
  const q = new QuestScript()
  q.comment(`${giverName}: always there (one hour-0 Dialog entry). A dialog shows only its FIRST`)
  q.comment('showable prompt (G1), so the main quests are chained with "quest not finished".')
  q.call('CreateDialog', giverDialog, k('npc.giver.name', giverName)).blank()
  q.call('AddQuestPrompt', plan.quests.town)
  q.call('AddConditional', questConditional('not finished', plan.quests.town))
  q.call('SetText', k('giver.town.intro', `Welcome to ${townName}, traveller.`))
  q.call('SetActiveText', k('giver.town.active', `You found ${townName}. Come, talk to me.`))
  q.call('SetFinishedText', k('giver.town.complete', `${params.burningTown ? `${townName} burns, and you came anyway. Good. They climb out of the hole faster than we can put out the fires.` : plan.hw2Route ? `So you got out. Good. I was a king once, and I mean to be one again. ${townName} hides me, but it can't win this for me. You can.` : `Welcome to ${townName}. We need help: something stirs below the town.`}${caches.length > 0 ? ' When you were banished, we hid your gear all over town. Get it back before you go down.' : ''}`))
  q.call('SetAfterText', k('giver.town.after', 'Talk to me again.')).blank()
  q.call('AddQuestPrompt', first.quests.reach)
  q.call('AddConditional', questConditional('not finished', first.quests.reach))
  q.call(
    'SetText',
    k('giver.act1.intro', `${params.totalWar ? 'The depths of hell have risen, and everyone fights everyone. The kingdom\'s soldiers are on your side. ' : ''}${first.story?.brief ?? `Evil gathers beneath ${townName}, ${acts.length === 1 ? 'in' : 'starting with'} ${first.name}.`} The hole ${layout.wayWords} leads ${first.story !== null ? 'there' : 'down'}.`)
  )
  q.call('SetActiveText', k('giver.act1.active', `The way down is the hole ${layout.wayWords}.`))
  q.call('SetFinishedText', k('giver.act1.complete', `You found the way into ${first.name}.`))
  q.call('SetAfterText', k('giver.act1.after', plan.hw2Route ? 'That is the first step on the road to my throne.' : `${capitalize(last.boss.called)} waits at the very bottom.`)).blank()
  q.call('AddTimedPrompt', '')
  q.call('AddConditional', flagConditional(plan.flags.victory))
  q.call('SetIcon', 'talk')
  q.call('SetText', k('giver.victory', `You did it! ${capitalize(last.boss.called)} is dead${plan.hw2Route ? ', and I can go home' : ` and ${townName} is safe`}. The waystone is yours if you want another fight.`))
  // the official route: the king on the furthest open act, latest first
  for (const a of [...acts.slice(1)].reverse()) {
    if (a.story === null) continue
    q.call('AddTimedPrompt', '')
    q.call('AddConditional', flagConditional(openedFlag(plan, a)))
    q.call('SetIcon', 'talk')
    q.call('SetText', k(`giver.act${a.number}.brief`, a.story.brief))
  }
  q.call('AddTimedPrompt', '')
  q.call('SetIcon', 'talk')
  q.call('SetText', k('giver.talk', `Go on. The hole leads to the furthest act you have opened, and the waystone to any ${params.hub === 'acts' ? 'town' : 'act'} or checkpoint you have reached.${params.sideQuests === 'none' ? '' : ' Folk in town have jobs for you, too.'}`)).blank()

  // --- the shopkeeper: the stall's stock, highest act reached first (G1: first showable prompt) ----
  q.comment(`${TOWN_SHOP.keeperName}: stands behind the stall and opens its shop; better stock as acts are reached.`)
  q.call('CreateDialog', keeperDialog, k('npc.keeper.name', TOWN_SHOP.keeperName))
  // hub model B: every town stocks its own act's tier
  const allTiers = shopTierList(plan)
  const shopTiers = params.hub === 'acts' ? allTiers.slice(0, 1) : allTiers
  for (const tier of [...shopTiers].reverse()) {
    q.call('AddShopPrompt', shopRef(tier.shopId))
    if (tier.flag !== null) q.call('AddConditional', flagConditional(tier.flag))
    q.call('SetText', k(`keeper.greet.${tier.tier}`, `${TOWN_SHOP.description}, for anyone headed below.`))
    q.call('SetShopDescription', k(`keeper.shop.${tier.tier}`, `${TOWN_SHOP.title}: ${tier.tier} stock`))
  }
  for (const a of acts) {
    if (a.town === null) continue
    q.call('CreateDialog', `${keeperDialog}_act${a.number}`, k('npc.keeper.name', TOWN_SHOP.keeperName))
    q.call('AddShopPrompt', shopRef(TOWN_SHOP.byTier[a.tier]))
    q.call('SetText', k(`keeper.greet.${a.tier}`, `${TOWN_SHOP.description}, for anyone headed below.`))
    q.call('SetShopDescription', k(`keeper.shop.${a.tier}`, `${TOWN_SHOP.title}: ${a.tier} stock`))
  }
  q.blank()

  // --- main quests -----------------------------------------------------------------------
  // Last quest first: `AddRewardQuest` looks its quest up while the file loads, so that quest must
  // already be created (`tweak/quests/world.mas`). Otherwise finishing the giving quest crashes the
  // game's script halfway, and it can be accepted and paid again (Z11; `questOrderProblems` checks it).
  for (const a of [...acts].reverse()) {
    const n = a.number
    q.comment(`Act ${n}: reached (no hand-in, no walk back), then its boss; each reward starts the next quest.`)
    q.call(
      'CreateQuest',
      a.quests.boss,
      k(`quest.act${n}boss.name`, `Slay ${a.boss.called}`),
      k(`quest.act${n}boss.detail`, `Find the lair of ${a.boss.called} at the bottom of ${a.name} and slay it.`)
    )
    q.call('SetObjectiveDescription', k(`quest.act${n}boss.objective`, `Find and slay ${a.boss.called}`))
    q.call('AddMissionKillEnemyUnit', a.boss.unit, 1, k(`quest.act${n}boss.mission`, `Slay ${a.boss.called}`))
    for (const b of a.companions) q.call('AddMissionKillEnemyUnit', b.unit, 1, k(`quest.act${n}boss.${b.id}`, `Slay ${b.called}`))
    q.call('SetTurnIn', false)
    q.call('AddRewardGold', 2000 * n)
    const next = acts[n]
    if (params.tierUps && next !== undefined && next.tier !== a.tier) q.call('AddRewardTierUpgrade', next.tier)
    if (next !== undefined) q.call('AddRewardQuest', next.quests.reach)
    q.call('CreateQuest', a.quests.reach, k(`quest.act${n}.name`, actLabel(a)), k(`quest.act${n}.detail`, a.story?.brief ?? `Descend into ${a.name}.`))
    q.call('SetObjectiveDescription', k(`quest.act${n}.objective`, `Descend into ${a.name}`))
    q.call('AddMissionFlag', a.reachedFlag, k(`quest.act${n}.mission`, `Reach ${a.name}`))
    q.call('SetTurnIn', false)
    q.call('AddRewardExperience', scaledQuestXp(1000 * n, params.xpMultiplier))
    q.call('AddRewardQuest', a.quests.boss)
    q.blank()
  }
  q.comment('1. Find the town: started on a new game, solved on entering the town, handed in to the giver.')
  q.call('CreateQuest', plan.quests.town, k('quest.town.name', `Find ${townName}`), k('quest.town.detail', `Follow the road into ${townName} and talk to ${giverName}.`))
  q.call('SetObjectiveDescription', k('quest.town.objective', `Reach ${townName}, then talk to ${giverName}`))
  q.call('AddMissionFlag', plan.flags.townReached, k('quest.town.mission', `Reach ${townName}`))
  // the XP multiplier's Player.as patch reaches kill XP only (progression.md), so quest XP is scaled here
  q.call('AddRewardExperience', scaledQuestXp(500, params.xpMultiplier))
  // tier-ups: GiveTier only raises, and a finished quest rewards every machine's own character
  if (params.tierUps && acts[0].tier !== 'apprentice') q.call('AddRewardTierUpgrade', acts[0].tier)
  q.call('AddRewardQuest', first.quests.reach)
  q.blank()

  // --- tier catch-up: a character created inside an act (a late joiner) gets the act's tier ---
  for (const a of tierCatchUps(params, acts)) {
    q.comment(`Act ${a.number} tier catch-up: hidden, force-finished on a character created in the act; GiveTier only raises.`)
    q.call('CreateQuest', a.quests.tier, k(`quest.act${a.number}tier.name`, `Trained for ${a.name}`), k(`quest.act${a.number}tier.detail`, `Ready for ${a.tier} foes.`))
    q.call('SetHidden', true)
    q.call('SetTurnIn', false)
    q.call('AddRewardTierUpgrade', a.tier)
    q.blank()
  }

  // --- the townsfolk: side quests and chatter --------------------------------------------------
  const folkDialog = (f: { key: string }): string => `${id}_${f.key}`
  const folkUnit = (f: { key: string }): string => `actors/npcs/${id}_${f.key}.unit`
  writeTownsfolk(q, plan, folkDialog, k, params.xpMultiplier, params.questShops)
  const trainerUnit = `actors/npcs/${id}_trainer.unit`
  const trainerDialog = `${id}_trainer`
  if (params.trainer) writeTrainer(q, trainerDialog, k('npc.trainer.name', 'Trainer'), k)

  // --- the start kit: once per character, on creation (DESIGN.md, Progression options) -------------
  const kit = hasStartKit(params)
  if (kit) {
    q.comment('Start kit: hidden, no missions; force-finished on every created character (addStartKit in each level).')
    q.comment('Its rewards sit behind a repeat-reward flag, a character flag: each character gets them once.')
    q.call('CreateQuest', plan.quests.kit, k('quest.kit.name', `Provisions from ${townName}`), k('quest.kit.detail', `${townName} equips you for the road ahead.`))
    q.call('SetHidden', true)
    q.call('SetTurnIn', false)
    // exact, never scaled: quest XP bypasses the XP multiplier
    if (params.startLevel > 1) q.call('AddRewardExperience', xpToReachLevel(params.startLevel))
    if (params.startTier !== 'apprentice') q.call('AddRewardTierUpgrade', params.startTier)
    if (params.startGold > 0 && !isExile(params)) q.call('AddRewardGold', params.startGold)
    if (params.startGear !== 'none' && !isExile(params)) for (const slot of START_GEAR_SLOTS) q.call('AddRewardEquipment', slot, params.startGear, params.startTier)
    q.comment('Rewards after this line are the repeat rewards: none.')
    q.call('SetRepeatRewardFlag', plan.flags.startKit)
    q.blank()
  }

  // --- the exile: the start gear and gold, hidden in town (exile.ts) ------------------------------
  if (caches.length > 0) {
    q.comment('The gear hidden in town: one visible quest counts the caches, and a hidden one per cache pays like the start kit.')
    q.call('CreateQuest', gearQuest(id), k('quest.gear.name', 'What they took from you'), k('quest.gear.detail', `When they banished you, somebody in ${townName} hid your gear. Get it back.`))
    q.call('SetObjectiveDescription', k('quest.gear.objective', `Find your gear in ${townName}`))
    caches.forEach((c, i) => q.call('AddMissionFlag', c.foundFlag, k(`quest.gear.mission${i + 1}`, c.name)))
    q.call('SetTurnIn', false)
    q.blank()
    caches.forEach((c, i) => {
      q.call('CreateQuest', c.questId, k(`quest.gear${i + 1}.name`, c.name), k(`quest.gear${i + 1}.detail`, `Hidden for you in ${townName}.`))
      q.call('SetHidden', true)
      q.call('SetTurnIn', false)
      if (c.gold > 0) q.call('AddRewardGold', c.gold)
      for (const slot of c.slots) q.call('AddRewardEquipment', slot, params.startGear, params.startTier)
      q.comment('Rewards after this line are the repeat rewards: none.')
      q.call('SetRepeatRewardFlag', c.givenFlag)
      q.blank()
    })
  }

  // --- the waystone: every act opened so far, then the act's checkpoint floors ---------------
  // Hub model B: a waystone in every town, listing the other towns in place of the act entrances.
  const waystone = (agency: string, title: string, here: string): TravelAgency => ({
    id: agency,
    title,
    destinations: acts.flatMap((a) => {
      const way = actDescent(plan, a)
      const town = actTownPath(plan, a)
      const act =
        params.hub === 'single'
          ? [{ name: k(`travel.act${a.number}`, actLabel(a)), level: way.level, spawnId: way.startId, price: 0, time: 0, flag: openedFlag(plan, a), resetLevel: way.resetLevel }]
          : town === here
            ? []
            : [
                {
                  name: k(`travel.town${a.number}`, `${a.town?.name ?? townName} (act ${a.number})`),
                  level: town,
                  spawnId: TOWN_RETURN_START,
                  price: 0,
                  time: 0,
                  flag: a.town === null ? plan.flags.townReached : openedFlag(plan, a),
                  resetLevel: false
                }
              ]
      return [
        ...act,
        // a checkpoint on the act's own entrance is already listed (model B: it's the act town's hole)
        ...a.floors
          .filter((f) => f.checkpoint !== null && f.path !== way.level)
          .map((f) => ({
            name: k(`travel.cp${f.depth}`, `${actLabel(a)}, depth ${f.index}`),
            level: f.path,
            spawnId: START_FROM_ABOVE,
            price: 0,
            time: 0,
            flag: f.checkpoint!,
            resetLevel: plan.freshFloors
          }))
      ]
    })
  })
  const travel: TravelAgency[] = [
    waystone(plan.waystone, k('travel.title', `${townName} Waystone`), plan.paths.town),
    ...acts.flatMap((a) => (a.town === null ? [] : [waystone(a.town.waystone, k(`travel.title${a.number}`, `${a.town.name} Waystone`), a.town.path)]))
  ]

  // --- levels ------------------------------------------------------------------------------
  const giverUnit = `actors/npcs/${id}_giver.unit`
  const keeperUnit = `actors/npcs/${id}_keeper.unit`
  const keeperUnitOf = (a: ActPlan): string => `actors/npcs/${id}_keeper_act${a.number}.unit`
  const victoryGui = `gui/${id}_victory.gui`
  const slides = params.victorySlides ? victorySlides(plan, params) : []
  const openingGui = `gui/${id}_opening.gui`
  const slideGui = (i: number): string => `gui/${id}_victory_${i + 1}.gui`
  const levels: LevelFile[] = []
  // outdoor zones draw from their own seeded stream, in level order (campaign.ts, zoneSeed)
  const zoneRand = new Rand(plan.zoneSeed)
  const problems: string[] = []
  const zone = (path: string, spec: OutdoorZoneSpec): Hw2Level => {
    const z = buildOutdoorZone(zoneRand, { size: params.zoneSize, tier: firstActTierOf(params), ...spec })
    if (z !== null) return z.level
    problems.push(`${path}: no outdoor zone after every attempt`)
    return buildStartZone({ title: '', text: '', firstQuest: plan.quests.town, exit: { level: plan.paths.town, startId: FROM_START }, race: plan.roadRace })
  }
  levels.push(...startLevels(plan, params, zone))
  // the holes of a town: down into its own act, then (once open) on to each later act's entrance
  const waysFrom = (from: ActPlan): TownSpec['entrances'] =>
    acts
      .filter((a) => a.number >= from.number)
      .map((a) => ({ ...(a === from ? actDescent(plan, a) : actEntrance(plan, a)), label: actLabel(a), flag: a === from ? null : openedFlag(plan, a) }))
  // a burning town is raided once per act: with a town per act, each by its own act's enemies
  const raid = (a: ActPlan, openFlag: string | null): Raid => ({ race: a.race, openFlag, doneFlag: `${id}_raid${a.number}`, allies: RAID_ALLIES[a.tier] })
  // the first raid waits until the party has its gear back
  const mainRaids = (params.hub === 'acts' ? acts.slice(0, 1) : acts).map((a) => raid(a, a === first ? (caches.length > 0 ? gearFoundFlag(id) : null) : openedFlag(plan, a)))
  const townsfolk: TownSpec['folk'] = plan.folk.map((f) => ({
    unit: folkUnit(f),
    name: f.name,
    jobs: [...f.quests].reverse().map((j) => ({ questId: j.questId, openFlag: j.act > 1 ? openedFlag(plan, acts[j.act - 1]) : null }))
  }))
  levels.push({
    path: plan.paths.town,
    level: buildTown({
      title: townName,
      text: `Talk to ${giverName}. ${layout.wayText}`,
      respawnName: townKey,
      reachedFlag: plan.flags.townReached,
      questGiver: { unit: giverUnit, label: giverName, markWhileInactive: first.quests.reach },
      shop: { title: TOWN_SHOP.title, description: TOWN_SHOP.description, keeper: keeperUnit, tiers: shopTiers.map((t) => ({ shopId: t.shopId, flag: t.flag })) },
      waystoneAgency: plan.waystone,
      trainer: params.trainer ? trainerUnit : undefined,
      folk: townsfolk,
      entrances: waysFrom(first),
      ...(caches.length > 0 ? { stash: { questId: gearQuest(id), caches, foundFlag: gearFoundFlag(id) } } : {}),
      ...(params.burningTown ? { raids: mainRaids, fire: fireUnit(id) } : {})
    }, layout)
  })
  for (const a of acts) {
    if (a.town !== null) {
      const small = actTownLayout(BIOMES[a.zone?.biome ?? 'highlands'])
      levels.push({
        path: a.town.path,
        level: buildTown(
          {
            title: a.town.name,
            text: `Rest and restock. ${small.wayText}`,
            respawnName: k(`location.town${a.number}`, a.town.name),
            reachedFlag: a.town.reachedFlag,
            questGiver: { unit: giverUnit, label: giverName, markWhileInactive: null },
            shop: { title: TOWN_SHOP.title, description: TOWN_SHOP.description, keeper: keeperUnitOf(a), tiers: [{ shopId: TOWN_SHOP.byTier[a.tier], flag: null }] },
            waystoneAgency: a.town.waystone,
            trainer: params.trainer ? trainerUnit : undefined,
            folk: townsfolk,
            entrances: waysFrom(a),
            ...(params.burningTown ? { raids: [raid(a, null)], fire: fireUnit(id) } : {})
          },
          small
        )
      })
    }
    if (a.zone !== null) {
      levels.push({
        path: a.zone.path,
        level: zone(a.zone.path, {
          biome: BIOMES[a.zone.biome],
          arrival: 'cave',
          exit: 'cave',
          target: { level: a.floors[0].path, startId: START_FROM_ABOVE, resetLevel: plan.freshFloors },
          back: { level: actTownPath(plan, a), startId: FROM_ACT },
          arrivalStartId: ZONE_FROM_ABOVE,
          exitStartId: ZONE_FROM_BELOW,
          setFlags: [a.reachedFlag],
          finishQuests: a.number === 1 ? [plan.quests.town] : [],
          title: a.name,
          text: `Find the cave mouth into ${a.name}.`,
          race: a.race,
          tier: a.tier,
          war: warOf(a.invaders, a.tier),
          mix: mixOf(plan, a, 0),
          packs: 4,
          packType: 'several',
          ...(params.openWorld ? { open: { foundFlag: `${id}_act${a.number}_way` } } : {})
        })
      })
    }
    a.floors.forEach((f, i) => {
      const links = floorLinks(plan, a, i)
      const lastOfAct = i === a.floors.length - 1
      const flags = [...(i === 0 ? [a.reachedFlag] : []), ...(f.checkpoint !== null ? [f.checkpoint] : [])]
      const where = `Act ${a.number}, depth ${f.index} of ${a.floors.length}.`
      const spec = {
        tier: a.tier,
        race: a.race,
        lootChance: lastOfAct ? 1 : LOOT_CHANCE[params.lootAmount],
        up: links.up,
        down: links.down,
        setFlags: flags,
        // act 1's way in, when it has no zone
        finishQuests: a.number === 1 && i === 0 && a.zone === null ? [plan.quests.town] : [],
        sideQuests: floorSideQuests(plan.folk, a, i),
        war: warOf(a.invaders, a.tier),
        mix: mixOf(plan, a, f.index),
        announce: { title: a.name, text: f.checkpoint !== null ? `${where} Checkpoint!` : lastOfAct ? `${where} The lair is below.` : where }
      }
      const g = f.ground
      levels.push({
        path: f.path,
        level:
          g.kind === 'built'
            ? buildFloor({ ...spec, look: g.look, layout: g.layout, dressSeed: g.dressSeed })
            : buildCaveFloor({ ...spec, theme: g.theme, room: g.room, size: f.size, exit: g.exit })
      })
    })
    const onward = onwardFrom(plan, a)
    const final = onward === null
    const nextAct = acts[a.number]
    levels.push({
      path: a.arena,
      level: buildBossArena({
        theme: a.theme,
        boss: a.boss,
        dressSeed: (plan.zoneSeed ^ Math.imul(a.number, 0x9e3779b1)) >>> 0,
        companions: a.companions,
        companionTeam: params.totalWar ? undefined : a.boss.team,
        help: params.totalWar ? ARENA_HELP[a.tier] : undefined,
        quest: a.quests.boss,
        victoryFlag: a.clearedFlag,
        home: { level: actTownPath(plan, a), startId: TOWN_RETURN_START },
        onward: onward ?? undefined,
        victoryPopup: final ? victoryGui : undefined,
        victorySlides: final ? slides.map((_, i) => slideGui(i)) : undefined,
        announce: { title: `${a.boss.name}'s Lair`, text: `Step forward to face ${a.boss.called}.` },
        fight: a.companions.length > 0 ? { title: `${a.boss.name} and ${a.companions.length} more`, text: params.totalWar ? 'They fight each other, too. Slay them all!' : 'Slay them all!' } : { title: a.boss.name, text: a.boss.setup?.legion !== undefined ? `Break ${a.boss.called}'s legion!` : `Slay ${a.boss.called}!` },
        victory: final
          ? { title: 'Victory!', text: `${capitalize(a.boss.called)} is slain. You won!` }
          : { title: `Act ${a.number} cleared`, text: a.story?.found ?? `Onward to ${nextAct!.name}.` },
        debugKill: params.debugTools
      })
    })
  }

  if (params.dayNight === 'off') for (const l of levels) if (l.level.environment === 'effects/env/outside.env') l.level.environment = 'effects/env/_day.env'
  for (const l of levels) addHookshot(l.level, { x: 32, y: 96 })
  if (params.victorySlides) addOpening(levels.find((l) => l.path === plan.paths.start)!.level, openingGui, `${id}_opening`, { x: 32, y: 160 })
  // a late joiner creates its character wherever the party is, so the kit trigger is in every level
  if (kit) for (const l of levels) addStartKit(l.level, plan.quests.kit, { x: 32, y: 32 })
  for (const l of levels) addLateGear(l.level, caches, { x: 32, y: 192 })
  for (const a of tierCatchUps(params, acts)) {
    const mine = new Set([...a.floors.map((f) => f.path), a.arena, ...(a.zone !== null ? [a.zone.path] : []), ...(a.town !== null ? [a.town.path] : [])])
    for (const l of levels) if (mine.has(l.path)) addStartKit(l.level, a.quests.tier, { x: 32, y: 64 }, 'tier catch-up')
  }

  // --- files -------------------------------------------------------------------------------
  // every `.lang` key must be added before `L.render()` below
  const victoryPopup = renderVictoryPopup({
    title: k('victory.title', 'Victory!'),
    lines: [
      k('victory.slain', `${capitalize(last.boss.called)} is slain.`),
      k('victory.safe', `${townName} is safe. You won the campaign!`),
      k('victory.next', 'Take the hole back to town, or quit from the menu.')
    ],
    button: k('victory.button', 'Continue')
  })
  const victorySlideFiles = slides.map((s, i) => ({
    path: slideGui(i),
    content: renderVictorySlide({ title: k(`victory.slide${i + 1}.title`, s.title), text: k(`victory.slide${i + 1}.text`, s.text), button: k('victory.next_slide', 'Next') })
  }))
  if (params.victorySlides) {
    victorySlideFiles.push({
      path: openingGui,
      content: renderVictorySlide({ title: k('opening.title', 'How it begins'), text: k('opening.text', openingText(plan, params)), button: k('opening.button', 'Begin') })
    })
  }
  const incPath = `tweak/quests/${id}.inc`
  const files: GeneratedFile[] = [
    {
      path: 'info.xml',
      content: renderInfoXml({
        name: `${params.name} #${plan.seed}${params.debugTools ? ' (debug)' : ''}`,
        description:
          `${START_TEXT[plan.start.kind].blurb(townName)} ${acts.length} act${acts.length === 1 ? '' : 's'} of ${params.floorsPerAct} floor${params.floorsPerAct === 1 ? '' : 's'}, ` +
          `${first.tier} to ${last.tier}, down to ${last.boss.called}.${params.totalWar ? ' Total war: everyone fights everyone.' : ''}${params.burningTown ? ' The town is burning.' : ''}${progressionBlurb(params)} Seed ${plan.seed}.`,
        tags: ['Campaign'],
        starts: [{ name: START_TEXT[plan.start.kind].name(townName), level: plan.paths.start }],
        persistentCharacters: params.persistentCharacters,
        maxPlayers: params.maxPlayers
      })
    },
    { path: 'logos.png', content: scenarioLogoBase64(plan.seed), encoding: 'base64' },
    { path: `${id}.lang`, content: L.render() },
    { path: `tweak/quests/${id}.mas`, content: renderQuestMas(incPath, `temp/${id}_quests.sval`, dialogFile) },
    { path: incPath, content: q.render() },
    { path: `tweak/${id}_travel.sval`, content: renderTravelSval(travel) },
    { path: giverUnit, content: renderNpcUnit({ displayName: giverName, dialog: `${dialogFile}:${giverDialog}`, body: plan.giverBody }) },
    { path: keeperUnit, content: renderNpcUnit({ displayName: TOWN_SHOP.keeperName, dialog: `${dialogFile}:${keeperDialog}`, body: plan.keeperBody }) },
    ...acts
      .filter((a) => a.town !== null)
      .map((a) => ({ path: keeperUnitOf(a), content: renderNpcUnit({ displayName: TOWN_SHOP.keeperName, dialog: `${dialogFile}:${keeperDialog}_act${a.number}`, body: plan.keeperBody }) })),
    ...plan.folk.map((f) => ({ path: folkUnit(f), content: renderNpcUnit({ displayName: f.name, dialog: `${dialogFile}:${folkDialog(f)}`, body: f.body }) })),
    ...(params.trainer ? [{ path: trainerUnit, content: renderNpcUnit({ displayName: 'Trainer', dialog: `${dialogFile}:${trainerDialog}`, body: TRAINER_BODY }) }] : []),
    ...(params.questShops ? [{ path: questShopFile(id), content: renderQuestShops(questShops(plan)) }] : []),
    {
      path: victoryGui,
      content: victoryPopup
    },
    ...victorySlideFiles,
    ...(params.burningTown ? renderFireFiles(id) : []),
    ...levels.map((l) => ({ path: l.path, content: renderLevel(l.level) }))
  ]
  const towns: TownImport[] = []
  if (stock !== undefined && layout.area !== null) {
    const overlay = files.find((f) => f.path === plan.paths.town)!.content
    towns.push({ kind: 'town', file: plan.paths.town, source: stock.source, area: layout.area, overlay, ...(params.burningTown ? { burn: { clear: townSpots(layout, caches.length > 0), fire: fireUnit(id) } } : {}), note: `the scenery of ${stock.label}, from your own levels/${stock.source}` })
  }
  return { problems, files, levels, lang: L, travel, towns }
}

const listed = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** The optional opening screen: where the party finds itself, and where to go. The black screen covers the level's own announcement. */
function openingText(plan: CampaignPlan, params: CampaignParameters): string {
  const { townName, giverName } = plan
  const robbed = isExile(params)
  return `${robbed ? EXILE_OPENING[plan.start.kind] : plan.hw2Route && plan.start.kind === 'escape' ? ROUTE_OPENING : START_TEXT[plan.start.kind].opening} ${params.burningTown ? `Smoke rises over ${townName}.` : `${townName} is in trouble.`} Find your way there and ask for ${giverName}.${robbed ? ' Somebody in town kept your gear.' : ''}`
}

/** The optional victory slideshow's story: what the party went through, and what comes after. How it began is told at the start. */
function victorySlides(plan: CampaignPlan, params: CampaignParameters): Array<{ title: string; text: string }> {
  const { acts, townName, folk } = plan
  const slain = acts.flatMap((a) => [a.boss, ...a.companions]).filter((b, i, all) => all.indexOf(b) === i)
  return [
    { title: plan.hw2Route ? 'The road to the throne' : 'The way down', text: `You fought your way through ${listed(acts.map((a) => a.name))}. ${capitalize(listed(slain.map((b) => b.called)))} fell to you.` },
    {
      title: 'What comes after',
      text: `${plan.hw2Route ? 'The king goes home, and nobody asks who sat on his throne before. ' : ''}${params.totalWar ? 'The kingdom buries its dead, and the earth is quiet again. ' : ''}${folk.length > 0 ? `${listed(folk.map((f) => f.name))} will tell your story in ${townName} for years.` : `They will tell your story in ${townName} for years.`}`
    }
  ]
}

/** The opening for an exile (exile.ts), who has nothing left. */
const EXILE_OPENING: Record<CampaignPlan['start']['kind'], string> = {
  road: 'They took everything you had and banished you. Today you walk back.',
  beach: 'They took everything you had and shipped you off. The ship went down in a storm, and the sea brought you back.',
  escape: 'They took everything you had and threw you in a cell below the ground. Today you break out.',
  desert: 'They took everything you had and left you in the desert. Today you walk back.'
}

/** The lobby's start name, the description's opening line and the opening screen's, per start. */
const START_TEXT: Record<CampaignPlan['start']['kind'], { name: (town: string) => string; blurb: (town: string) => string; opening: string }> = {
  road: { name: (t) => `The road to ${t}`, blurb: (t) => `Start on the road to ${t}.`, opening: 'You have been on the road for days.' },
  beach: { name: (t) => `Shipwrecked near ${t}`, blurb: (t) => `Wash up on a beach near ${t}.`, opening: 'Your ship went down in a storm, and the sea left you on a strange beach.' },
  escape: { name: () => 'Escape from the cells', blurb: (t) => `Break out of a prison and find your way to ${t}.`, opening: 'You have sat in a prison below the ground for long enough. Today you break out.' },
  desert: { name: () => 'Lost in the desert', blurb: (t) => `Find your way out of the desert to ${t}.`, opening: 'You are lost in the desert, with an old road as your only guide.' }
}

/**
 * The level(s) a new game opens in (DESIGN.md, Start zones). Each ends at the
 * town's `FROM_START`, has the default LevelStart, and starts "Find <town>".
 */
function startLevels(plan: CampaignPlan, params: CampaignParameters, zone: (path: string, spec: OutdoorZoneSpec) => Hw2Level): LevelFile[] {
  const town = plan.townName
  const intoTown = { level: plan.paths.town, startId: FROM_START }
  const common = { arrivalStartId: 'arrival', defaultStart: true, firstQuest: plan.quests.town, race: plan.roadRace, tier: startTierOf(params), war: warOf(plan.roadInvaders, startTierOf(params)), packs: 3, packType: 'few' }
  const { start } = plan
  switch (start.kind) {
    case 'road':
      return [
        {
          path: plan.paths.start,
          level: buildStartZone({
            title: `The Road to ${town}`,
            text: `Follow the road north into ${town}.`,
            firstQuest: plan.quests.town,
            exit: intoTown,
            race: plan.roadRace,
            war: warOf(plan.roadInvaders, startTierOf(params))
          })
        }
      ]
    case 'beach':
      return [
        {
          path: plan.paths.start,
          level: zone(plan.paths.start, {
            ...common,
            biome: BIOMES.coast,
            arrival: 'beach',
            exit: 'neck',
            target: intoTown,
            wreck: true,
            title: 'Shipwrecked!',
            text: `Follow the trail inland to ${town}.`
          })
        }
      ]
    case 'desert':
      return [
        {
          path: plan.paths.start,
          level: zone(plan.paths.start, {
            ...common,
            biome: BIOMES.desert,
            arrival: 'neck',
            exit: 'neck',
            target: intoTown,
            oasis: true,
            title: 'Lost in the Sands',
            text: `Follow the old road north to ${town}.`
          })
        }
      ]
    case 'escape': {
      const esc = start.escape!
      const prison = floorTheme('prison')!
      return [
        {
          path: plan.paths.start,
          level: buildCaveFloor({
            theme: prison,
            room: esc.room,
            size: esc.size,
            exit: esc.exit,
            tier: startTierOf(params),
            race: plan.roadRace,
            war: warOf(plan.roadInvaders, startTierOf(params)),
            lootChance: LOOT_CHANCE[params.lootAmount],
            up: null,
            down: { level: esc.surface, startId: ZONE_FROM_ABOVE },
            setFlags: [],
            start: { firstQuest: plan.quests.town },
            announce: { title: 'Escape!', text: 'Find the way out of the cells.' }
          })
        },
        {
          path: esc.surface,
          level: zone(esc.surface, {
            ...common,
            defaultStart: false,
            firstQuest: undefined,
            biome: BIOMES[start.biome!],
            arrival: 'cave',
            exit: 'neck',
            arrivalStartId: ZONE_FROM_ABOVE,
            back: { level: plan.paths.start, startId: START_FROM_BELOW },
            target: intoTown,
            title: 'Free at Last',
            text: `Follow the road north to ${town}.`
          })
        }
      ]
    }
  }
}

/** The scenario description's progression note: empty at the defaults. */
function progressionBlurb(params: CampaignParameters): string {
  const parts: string[] = []
  if (params.xpMultiplier !== 1) parts.push(` XP ×${params.xpMultiplier}.`)
  if (params.enemyHealth !== 1) parts.push(` Enemy health ×${params.enemyHealth}.`)
  if (params.enemyCount !== 1) parts.push(` Enemies ×${params.enemyCount}.`)
  if (hasStartKit(params)) {
    const kit = [
      ...(params.startLevel > 1 ? [`level ${params.startLevel}`] : []),
      ...(params.startTier !== 'apprentice' ? [params.startTier] : []),
      ...(params.startGold > 0 ? [`${params.startGold} gold`] : []),
      ...(params.startGear !== 'none' ? [`${params.startGear} gear`] : [])
    ]
    parts.push(` New characters start with ${kit.join(', ')}.${isExile(params) ? ' The gear and gold are hidden in town.' : ''}`)
  }
  return parts.join('')
}

/** The stall's stock per tier the campaign reaches, lowest first; each unlocked by the first act of that tier. */
function shopTierList(plan: CampaignPlan): Array<{ tier: string; shopId: string; flag: string | null }> {
  const out: Array<{ tier: string; shopId: string; flag: string | null }> = []
  for (const a of plan.acts) {
    if (out.some((t) => t.tier === a.tier)) continue
    out.push({ tier: a.tier, shopId: TOWN_SHOP.byTier[a.tier], flag: out.length === 0 ? null : a.reachedFlag })
  }
  return out
}

/** Every `.<id>.…` key a generated text file refers to must be in the `.lang` (else the game shows "?"). */
export function missingLangRefs(files: readonly GeneratedFile[], keys: readonly string[], id: string): string[] {
  const known = new Set(keys)
  const out: string[] = []
  const re = new RegExp(`[">]\\.(${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.[A-Za-z0-9_.]+)["<]`, 'g')
  for (const f of files) {
    if (f.encoding === 'base64' || f.path.endsWith('.lang')) continue
    for (const m of f.content.matchAll(re)) if (!known.has(m[1])) out.push(`${f.path}: unknown lang key .${m[1]}`)
  }
  return out
}
