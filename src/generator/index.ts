import { floorLinks, planCampaign, TOWN_SHOP } from './campaign'
import type { CampaignPlan } from './campaign'
import { START_FROM_ABOVE } from './catalog/randomCave'
import { shopRef } from './catalog/assets'
import { checkScenario } from './check'
import type { LevelFile } from './check'
import { validateParameters } from './config/parameters'
import type { CampaignParameters } from './config/parameters'
import type { GeneratedFile } from './files'
import { renderLevel } from './hw2/levelWriter'
import { scenarioLogoBase64 } from './hw2/logo'
import { renderInfoXml } from './hw2/scenario'
import { LangTable, QuestScript, questConditional, renderNpcUnit, renderQuestMas, renderTravelSval } from './hw2/textFiles'
import type { TravelAgency } from './hw2/textFiles'
import { buildBossArena } from './levels/bossArena'
import { buildCaveFloor } from './levels/caveFloor'
import { buildStartZone } from './levels/startZone'
import { buildTown, FROM_START, TOWN_RETURN_START } from './levels/town'

export type { CampaignParameters } from './config/parameters'
export type { GeneratedFile } from './files'
export { DEFAULT_PARAMETERS, LIMITS, validateParameters } from './config/parameters'
export { FLOOR_THEMES } from './catalog/themes'
export { scenarioIdFor } from './campaign'

export interface CampaignSummary {
  town: string
  questGiver: string
  act: string
  theme: string
  race: string
  boss: string
  floors: Array<{ index: number; room: string; size: string; exit: string }>
}

export type GenerateResult =
  | { ok: true; scenarioId: string; seed: number; files: GeneratedFile[]; summary: CampaignSummary }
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

  const problems = checkScenario(out.levels, {
    ownFiles: out.files.map((f) => f.path),
    langKeys: out.lang.keys(),
    travel: out.travel.map((a) => ({ id: a.id, destinations: a.destinations.map((d) => ({ level: d.level, spawnId: d.spawnId })) })),
    startLevels: [plan.paths.start]
  })
  problems.push(...missingLangRefs(out.files, out.lang.keys(), plan.id))
  if (problems.length > 0) return { ok: false, errors: problems.map((p) => `internal: ${p}`) }

  return {
    ok: true,
    scenarioId: plan.id,
    seed: s,
    files: out.files,
    summary: {
      town: plan.townName,
      questGiver: plan.giverName,
      act: plan.act.name,
      theme: plan.act.theme.id,
      race: plan.act.race,
      boss: plan.boss.name,
      floors: plan.floors.map((f) => ({ index: f.index, room: f.room, size: f.size, exit: f.exit.dir }))
    }
  }
}

interface BuiltFiles {
  files: GeneratedFile[]
  levels: LevelFile[]
  lang: LangTable
  travel: TravelAgency[]
}

function buildFiles(plan: CampaignPlan, params: CampaignParameters): BuiltFiles {
  const { id, townName, giverName } = plan
  const act = plan.act
  const boss = plan.boss
  const L = new LangTable()
  const k = (key: string, text: string): string => L.add(`${id}.${key}`, text)

  // --- strings ------------------------------------------------------------------------
  const townKey = k('location.town', townName)
  const giverKey = k('npc.giver.name', giverName)
  const actLabel = `Act 1: ${act.name}`

  // --- quests and the quest giver's dialog -------------------------------------------------
  const dialogFile = `temp/${id}_dialog.sval`
  const dialogId = `${id}_giver`
  const q = new QuestScript()
  q.comment(`${giverName}: always there (one hour-0 Dialog entry). A dialog shows only its FIRST`)
  q.comment('showable prompt (G1), so the main quests are chained with "quest not finished".')
  q.call('CreateDialog', dialogId, giverKey).blank()
  q.call('AddQuestPrompt', plan.quests.town)
  q.call('AddConditional', questConditional('not finished', plan.quests.town))
  q.call('SetText', k('giver.town.intro', `Welcome to ${townName}, traveller.`))
  q.call('SetActiveText', k('giver.town.active', `You found ${townName}. Come, talk to me.`))
  q.call('SetFinishedText', k('giver.town.complete', `Welcome to ${townName}. We need help: something stirs below the town.`))
  q.call('SetAfterText', k('giver.town.after', 'Talk to me again.')).blank()
  q.call('AddQuestPrompt', plan.quests.descend)
  q.call('AddConditional', questConditional('not finished', plan.quests.descend))
  q.call('SetText', k('giver.act1.intro', `A beast lairs in ${act.name}, under ${townName}. The hole north of the plaza leads down. Find its lair.`))
  q.call('SetActiveText', k('giver.act1.active', 'The way down is the hole north of the plaza.'))
  q.call('SetFinishedText', k('giver.act1.complete', `You found the way into ${act.name}.`))
  q.call('SetAfterText', k('giver.act1.after', `The ${boss.name} waits at the bottom of ${act.name}.`)).blank()
  q.call('AddTimedPrompt', '')
  q.call('SetIcon', 'talk')
  q.call('SetText', k('giver.talk', `The ${boss.name} waits below. The waystone takes you back down.`)).blank()

  q.comment(`${TOWN_SHOP.keeperName}: stands behind the stall and opens the same shop, with the shop icon overhead.`)
  const keeperDialogId = `${id}_keeper`
  q.call('CreateDialog', keeperDialogId, k('npc.keeper.name', TOWN_SHOP.keeperName))
  q.call('AddShopPrompt', shopRef(TOWN_SHOP.id))
  q.call('SetText', k('keeper.greet', `${TOWN_SHOP.description}, for anyone headed below.`))
  q.call('SetShopDescription', k('keeper.shop', `${TOWN_SHOP.title}: ${TOWN_SHOP.description.toLowerCase()}`)).blank()

  q.comment('1. Find the town: started on a new game, solved on entering the town, handed in here.')
  q.call('CreateQuest', plan.quests.town, k('quest.town.name', `Find ${townName}`), k('quest.town.detail', `Follow the road into ${townName} and talk to ${giverName}.`))
  q.call('SetObjectiveDescription', k('quest.town.objective', `Reach ${townName}, then talk to ${giverName}`))
  q.call('AddMissionFlag', plan.flags.townReached, k('quest.town.mission', `Reach ${townName}`))
  q.call('AddRewardExperience', 500).blank()
  q.comment('2. Into the act: finished on arrival (no walk back), and its reward starts quest 3.')
  q.call('CreateQuest', plan.quests.descend, k('quest.act1.name', actLabel), k('quest.act1.detail', `Descend into ${act.name} through the hole north of the plaza.`))
  q.call('SetObjectiveDescription', k('quest.act1.objective', `Descend into ${act.name}`))
  q.call('AddMissionFlag', plan.flags.actReached, k('quest.act1.mission', `Reach ${act.name}`))
  q.call('SetTurnIn', false)
  q.call('AddRewardExperience', 1000)
  q.call('AddRewardQuest', plan.quests.boss).blank()
  q.comment('3. The act boss: finished by the kill (the arena also sets it, to be sure).')
  q.call('CreateQuest', plan.quests.boss, k('quest.act1boss.name', `Slay the ${boss.name}`), k('quest.act1boss.detail', `Find the ${boss.name}'s lair at the bottom of ${act.name} and slay it.`))
  q.call('SetObjectiveDescription', k('quest.act1boss.objective', `Find and slay the ${boss.name}`))
  q.call('AddMissionKillEnemyUnit', boss.unit, 1, k('quest.act1boss.mission', `Slay the ${boss.name}`))
  q.call('SetTurnIn', false)
  q.call('AddRewardGold', 2000)

  // --- the waystone ------------------------------------------------------------------------
  const travel: TravelAgency[] = [
    {
      id: plan.waystone,
      title: k('travel.title', `${townName} Waystone`),
      destinations: [{ name: k('travel.act1', actLabel), level: plan.floors[0].path, spawnId: START_FROM_ABOVE, price: 0, time: 0, flag: plan.flags.actReached }]
    }
  ]

  // --- levels ------------------------------------------------------------------------------
  const giverUnit = `actors/npcs/${id}_giver.unit`
  const keeperUnit = `actors/npcs/${id}_keeper.unit`
  const levels: LevelFile[] = []
  levels.push({
    path: plan.paths.start,
    level: buildStartZone({
      title: `The Road to ${townName}`,
      text: `Follow the road north into ${townName}.`,
      firstQuest: plan.quests.town,
      exit: { level: plan.paths.town, startId: FROM_START },
      race: plan.roadRace
    })
  })
  levels.push({
    path: plan.paths.town,
    level: buildTown({
      title: townName,
      text: `Talk to ${giverName}. The way down is north.`,
      respawnName: townKey,
      reachedFlag: plan.flags.townReached,
      questGiver: { unit: giverUnit, label: giverName, markWhileInactive: plan.quests.descend },
      shop: { ...TOWN_SHOP, keeper: keeperUnit },
      waystoneAgency: plan.waystone,
      entrance: { level: plan.floors[0].path, startId: START_FROM_ABOVE, label: actLabel }
    })
  })
  plan.floors.forEach((f, i) => {
    const links = floorLinks(plan, i)
    const last = i === plan.floors.length - 1
    levels.push({
      path: f.path,
      level: buildCaveFloor({
        theme: act.theme,
        room: f.room,
        size: f.size,
        exit: f.exit,
        tier: act.tier,
        race: act.race,
        lootChance: last ? 1 : params.lootChance,
        up: links.up,
        down: links.down,
        setFlags: i === 0 ? [plan.flags.actReached] : [],
        announce: {
          title: act.name,
          text: last ? `Depth ${f.index} of ${plan.floors.length}. The lair lies below.` : `Depth ${f.index} of ${plan.floors.length}. Find the way down.`
        }
      })
    })
  })
  levels.push({
    path: plan.paths.boss,
    level: buildBossArena({
      theme: act.theme,
      boss,
      quest: plan.quests.boss,
      victoryFlag: plan.flags.victory,
      home: { level: plan.paths.town, startId: TOWN_RETURN_START },
      final: true,
      announce: { title: `Lair of the ${boss.name}`, text: `Step forward to face the ${boss.name}.` },
      fight: { title: boss.name, text: `Slay the ${boss.name}!` },
      victory: { title: 'Victory!', text: `The ${boss.name} is slain. You won!` },
      debugKill: params.debugTools
    })
  })

  // --- files -------------------------------------------------------------------------------
  const incPath = `tweak/quests/${id}.inc`
  const files: GeneratedFile[] = [
    {
      path: 'info.xml',
      content: renderInfoXml({
        name: `${params.name} #${plan.seed}${params.debugTools ? ' (debug)' : ''}`,
        description: `Start on the road to ${townName}, then ${act.name} (${plan.floors.length} floors) and the ${boss.name}. Seed ${plan.seed}.`,
        tags: ['Campaign'],
        starts: [{ name: `The road to ${townName}`, level: plan.paths.start }],
        persistentCharacters: params.persistentCharacters,
        maxPlayers: params.maxPlayers
      })
    },
    { path: 'logos.png', content: scenarioLogoBase64(plan.seed), encoding: 'base64' },
    { path: `${id}.lang`, content: L.render() },
    { path: `tweak/quests/${id}.mas`, content: renderQuestMas(incPath, `temp/${id}_quests.sval`, dialogFile) },
    { path: incPath, content: q.render() },
    { path: `tweak/${id}_travel.sval`, content: renderTravelSval(travel) },
    { path: giverUnit, content: renderNpcUnit({ displayName: giverName, dialog: `${dialogFile}:${dialogId}`, body: plan.giverBody }) },
    { path: keeperUnit, content: renderNpcUnit({ displayName: TOWN_SHOP.keeperName, dialog: `${dialogFile}:${keeperDialogId}`, body: plan.keeperBody }) },
    ...levels.map((l) => ({ path: l.path, content: renderLevel(l.level) }))
  ]
  return { files, levels, lang: L, travel }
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

