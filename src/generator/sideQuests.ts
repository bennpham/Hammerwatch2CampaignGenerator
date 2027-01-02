import { Rand } from './core/rand'
import { hw2AssetExists } from './catalog/assets'
import { RACE_INFO } from './catalog/enemies'
import { roomQuestSpots } from './catalog/randomCave'
import {
  CHATTER_AFTER_BOSS,
  CHATTER_START,
  CHATTER_VICTORY,
  FOLK_NAMES,
  FOLK_ROLES,
  JOB_TEXTS,
  LOST_THINGS,
  SIDE_QUEST_KINDS,
  fillLine
} from './catalog/townsfolk'
import type { SideQuestKind } from './catalog/townsfolk'
import type { ActPlan, CampaignPlan } from './campaign'
import { openedFlag } from './campaign'
import type { SideQuestDensity } from './config/parameters'
import { scaledQuestXp } from './hw2/progression'
import { flagConditional, npcTextures, questConditional } from './hw2/textFiles'
import type { QuestScript } from './hw2/textFiles'
import { questShopFile, questShopName, questShopOffers } from './townServices'
import type { FloorSideQuest } from './levels/sideQuests'
import { MIX_SHARE } from './levels/mixed'

/**
 * Side quests and the townsfolk who give them (DESIGN.md, Quests).
 *
 * - Every town has the same three townsfolk, one per kind of job: kills
 *   (N of the act's race), a hunt (the race's leader, marked on a floor) and
 *   a find (a lost thing, marked on a floor). `few` gives each act one job,
 *   `some` one of each kind.
 * - A job is offered once its act is open, and pays out where it is done (no
 *   hand-in, no walk back), once. It never blocks anything, and an unfinished
 *   one waits behind the newer act's.
 * - With nothing to offer they chat: lines drawn per campaign, one of them
 *   rolled by the game at each talk, and a new set once a boss has fallen.
 *
 * Drawn from a `Rand` of its own, so nothing here shifts the rest of the plan.
 */

export interface SideQuest {
  kind: SideQuestKind
  act: number
  questId: string
  /** hunts and finds: the Run flag their target sets */
  flag: string
  /** kills: how many */
  count: number
  /** "the pirate captain", "the lucky helmet"; empty for kills */
  target: string
  /** the leader's or the thing's unit, or the race's units for kills */
  units: readonly string[]
  /** hunts and finds: the floor's index in its act, and the spot */
  place: { floor: number; x: number; y: number } | null
  offer: string
  active: string
  /** hunts: the equipment slot of the reward */
  rewardSlot: string
}

export interface Townsperson {
  kind: SideQuestKind
  name: string
  body: string
  /** `actors/npcs/` unit and dialog suffix */
  key: string
  quests: SideQuest[]
  chatter: {
    start: string[]
    /** after act N's boss (index N-1), for every act but the last; `thanks` says so once that act's job is done */
    afterBoss: string[][]
    victory: string[]
    thanks: readonly string[]
  }
}

/** Lines each of the townsfolk has per stage; the game rolls one at each talk. */
const LINES_PER_STAGE = 4
/** `AddText` weights are per 1000 (`Dialog.as` rolls `randi(1000)`); short of it, some talks would be blank. */
const TEXT_WEIGHT = 1000
const REWARD_SLOTS = ['main', 'head', 'chest', 'hands', 'feet', 'accessory'] as const

/** Kills asked for: what an act's zone and floors hold even without fresh floors (4–6 enemies a pack). Fewer where a third of the packs are of other races. */
export function killCount(floors: number, zone: boolean, mixed = false): number {
  const all = Math.min(40, 8 * floors + (zone ? 10 : 0))
  return mixed ? Math.ceil((all * (MIX_SHARE - 1)) / MIX_SHARE) : all
}

function shuffled<T>(rand: Rand, xs: readonly T[]): T[] {
  const out = [...xs]
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand.nextInt(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export type SideQuestInput = Pick<CampaignPlan, 'id' | 'townName' | 'giverName' | 'acts'> & { takenBodies: readonly string[] }

export function planTownsfolk(seed: number, plan: SideQuestInput, density: SideQuestDensity, raceUnits: (race: string) => readonly string[]): Townsperson[] {
  const rand = new Rand(seed)
  const { id, acts } = plan
  const last = acts[acts.length - 1]
  const names = shuffled(rand, FOLK_NAMES)
  const base = { town: plan.townName, giver: plan.giverName }

  // a stage's lines are dealt out, so no two townsfolk share one
  const deal = (pool: readonly string[], values: Record<string, string>): string[][] => {
    const lines = shuffled(rand, pool).map((l) => fillLine(l, values))
    return FOLK_ROLES.map((_, i) => lines.filter((_, j) => j % FOLK_ROLES.length === i).slice(0, LINES_PER_STAGE))
  }
  const start = deal(CHATTER_START, { ...base, act: acts[0].name, boss: acts[0].boss.called })
  const afterBoss = acts.slice(0, -1).map((a, i) => deal(CHATTER_AFTER_BOSS, { ...base, slain: a.boss.called, next: acts[i + 1].name }))
  const victory = deal(CHATTER_VICTORY, { ...base, slain: last.boss.called })

  // --- the jobs ---------------------------------------------------------------------------
  const quests: SideQuest[] = []
  const things = shuffled(rand, LOST_THINGS)
  let lastKind: SideQuestKind | null = null
  for (const a of acts) {
    let kinds: SideQuestKind[] = []
    if (density === 'some') kinds = [...SIDE_QUEST_KINDS]
    if (density === 'few') {
      const fresh = SIDE_QUEST_KINDS.filter((k) => k !== lastKind)
      lastKind = fresh[rand.nextInt(fresh.length)]
      kinds = [lastKind]
    }
    // one target per spot: an act with a single spot has no find
    const spots = shuffled(
      rand,
      a.floors.flatMap((f, floor) => (f.ground.kind === 'room' ? roomQuestSpots(f.ground.room) : f.ground.layout.quests).map((s) => ({ floor, ...s })))
    )
    for (const kind of kinds) {
      const info = RACE_INFO[a.race]
      const key = `${id}_side_act${a.number}_${kind}`
      const thing = things[(a.number - 1) % things.length]
      const place = kind === 'kill' ? null : takeSpot(spots)
      if (kind !== 'kill' && place === null) continue
      const count = kind === 'kill' ? killCount(a.floors.length, a.zone !== null, a.mixed.length > 0) : 0
      const values = { ...base, act: a.name, plural: info.plural, count: String(count), leader: info.leaderName, thing: thing.name }
      const say = (pool: readonly string[]) => fillLine(pool[rand.nextInt(pool.length)], values)
      quests.push({
        kind,
        act: a.number,
        questId: key,
        flag: `${key}_done`,
        count,
        target: kind === 'hunt' ? info.leaderName : kind === 'find' ? `the ${thing.name}` : '',
        units: kind === 'hunt' ? [info.leader] : kind === 'find' ? [thing.unit] : raceUnits(a.race),
        place,
        offer: say(JOB_TEXTS[kind].offer),
        active: say(JOB_TEXTS[kind].active),
        rewardSlot: REWARD_SLOTS[rand.nextInt(REWARD_SLOTS.length)]
      })
    }
  }

  const taken = new Set(plan.takenBodies)
  return FOLK_ROLES.map((role, i) => {
    const bodies = role.bodies.filter((b) => npcTextures(b).every(hw2AssetExists))
    const body = bodies.find((b) => !taken.has(b)) ?? bodies[0]
    taken.add(body)
    return {
      kind: role.kind,
      name: `${role.title} ${names[i]}`,
      body,
      key: `folk${i + 1}`,
      quests: quests.filter((q) => q.kind === role.kind),
      chatter: { start: start[i], afterBoss: afterBoss.map((s) => s[i]), victory: victory[i], thanks: role.thanks }
    }
  })
}

/** Take a spot, on a floor with no target yet if there is one. */
function takeSpot(spots: Array<{ floor: number; x: number; y: number }>): { floor: number; x: number; y: number } | null {
  const s = spots.shift()
  if (s === undefined) return null
  // the next target goes to another floor first
  spots.sort((p, q) => Number(p.floor === s.floor) - Number(q.floor === s.floor))
  return s
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** A job's name in the quest log and the tracker. */
export function sideQuestTitle(plan: Pick<CampaignPlan, 'acts'>, q: SideQuest): string {
  if (q.kind === 'kill') return `Thin out the ${RACE_INFO[plan.acts[q.act - 1].race].plural}`
  return q.kind === 'hunt' ? `Hunt ${q.target}` : `Find ${q.target}`
}

/** The hunts and finds whose target is on floor `i` of an act. */
export function floorSideQuests(folk: readonly Townsperson[], act: ActPlan, i: number): FloorSideQuest[] {
  return folk
    .flatMap((f) => f.quests)
    .filter((q) => q.act === act.number && q.place?.floor === i)
    .map((q) => ({ kind: q.kind as 'hunt' | 'find', questId: q.questId, flag: q.flag, at: { x: q.place!.x, y: q.place!.y }, unit: q.units[0], target: q.target }))
}

/** The side quests and the townsfolk's dialogs, into the campaign's quest script. */
export function writeTownsfolk(q: QuestScript, plan: CampaignPlan, dialogId: (f: Townsperson) => string, k: (key: string, text: string) => string, xpMultiplier: number, shops = false): void {
  for (const f of plan.folk) {
    for (const job of f.quests) {
      const a = plan.acts[job.act - 1]
      const at = `side.act${job.act}.${job.kind}`
      const title = sideQuestTitle(plan, job)
      const todo = job.kind === 'kill' ? `Kill ${job.count} ${RACE_INFO[a.race].plural}` : job.kind === 'hunt' ? `Find and slay ${job.target}` : `Find ${job.target}`
      q.comment(`Side quest, act ${job.act}, ${job.kind}: optional, pays where it is done (no hand-in).`)
      q.call('CreateQuest', job.questId, k(`${at}.name`, title), k(`${at}.detail`, `${capital(todo)} in ${a.name}. A job for ${f.name} of ${plan.townName}.${shops ? ` Once it is done, ${f.name} sells to you: ${questShopName(job.kind).toLowerCase()}.` : ''}`))
      q.call('SetObjectiveDescription', k(`${at}.objective`, `${todo} in ${a.name}`))
      // a kill mission without a quest-log text shows its own "n / N" there (KillEnemy.as GetDescription)
      // `AddMissionKillEnemyUnits` can't be used: GenerationHelper.inc's textual %replace of `…Unit` hits it too,
      // which breaks the whole file (hw2cg_95), so call what it wraps
      if (job.kind === 'kill') q.call('gen.m_activeQuest.AddMissionKillEnemy', job.units, job.count, [], k(`${at}.mission`, todo))
      else q.call('AddMissionFlag', job.flag, k(`${at}.mission`, todo))
      q.call('SetTurnIn', false)
      q.call('AddRewardGold', (job.kind === 'find' ? 1500 : 750) * job.act)
      q.call('AddRewardExperience', scaledQuestXp(750 * job.act, xpMultiplier))
      if (job.kind === 'hunt') q.call('AddRewardEquipment', job.rewardSlot, 'rare', a.tier)
      q.blank()
    }
  }

  for (const f of plan.folk) {
    q.comment(`${f.name}: jobs first, the newest open act's on top; then ${shops ? 'the shop, then ' : ''}chatter, one line rolled per talk.`)
    q.call('CreateDialog', dialogId(f), k(`npc.${f.key}.name`, f.name))
    for (const job of [...f.quests].reverse()) {
      const at = `side.act${job.act}.${job.kind}`
      q.call('AddQuestPrompt', job.questId)
      // with a shop, a job that is under way steps aside for it (hw2cg_194: each new act's job hid the shop until the end)
      q.call('AddConditional', questConditional(shops ? 'not active' : 'not finished', job.questId))
      if (job.act > 1) q.call('AddConditional', flagConditional(openedFlag(plan, plan.acts[job.act - 1])))
      q.call('SetText', k(`${at}.offer`, job.offer))
      q.call('SetActiveText', k(`${at}.active`, job.active))
      // never shown (nothing is handed in), but the prompt requires one
      q.call('SetFinishedText', k(`${at}.done`, f.chatter.thanks[0]))
    }
    if (shops) {
      for (const offer of questShopOffers(plan, f.quests)) {
        q.call('AddShopPrompt', `${questShopFile(plan.id)}:${offer.shop.id}`)
        q.call('AddConditional', questConditional('finished', offer.questId))
        if (offer.needs !== null) q.call('AddConditional', flagConditional(openedFlag(plan, offer.needs)))
        q.call('SetText', k(`npc.${f.key}.shop`, `${f.chatter.thanks[0]} Now, see what I kept back for you.`))
        q.call('SetShopDescription', k(`npc.${f.key}.shop.name`, questShopName(f.kind)))
      }
      // no shop yet: remind them of the job ('active' also holds for a finished quest)
      for (const job of [...f.quests].reverse()) {
        q.call('AddTimedPrompt', '')
        q.call('AddConditional', questConditional('active', job.questId))
        q.call('AddConditional', questConditional('not finished', job.questId))
        q.call('SetIcon', 'talk')
        q.call('SetText', k(`side.act${job.act}.${job.kind}.active`, job.active))
      }
    }
    const chat = (stage: string, lines: readonly string[], conditions: readonly string[]): void => {
      q.call('AddTimedPrompt', '')
      for (const c of conditions) q.call('AddConditional', c)
      q.call('SetIcon', 'talk')
      const share = Math.floor(TEXT_WEIGHT / lines.length)
      lines.forEach((line, i) => q.call('AddText', i === 0 ? TEXT_WEIGHT - share * (lines.length - 1) : share, k(`npc.${f.key}.${stage}.${i + 1}`, line)))
    }
    // latest stage first: a dialog shows its first showable prompt
    chat('victory', f.chatter.victory, [flagConditional(plan.flags.victory)])
    for (const a of [...plan.acts].reverse()) {
      const lines = a.number === 1 ? f.chatter.start : f.chatter.afterBoss[a.number - 2]
      const open = a.number === 1 ? [] : [flagConditional(openedFlag(plan, a))]
      const job = f.quests.find((x) => x.act === a.number)
      if (job !== undefined) chat(`act${a.number}.thanks`, [...f.chatter.thanks, ...lines.slice(0, 2)], [questConditional('finished', job.questId), ...open])
      chat(`act${a.number}`, lines, open)
    }
    q.blank()
  }
}
