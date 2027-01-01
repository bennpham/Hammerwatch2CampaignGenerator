import type { Tier } from './catalog/themes'
import type { ActPlan, CampaignPlan } from './campaign'
import type { SideQuestKind } from './catalog/townsfolk'
import { escapeXml } from './hw2/sval'
import type { QuestScript } from './hw2/textFiles'

/**
 * Two optional services in town (DESIGN.md, Quests):
 *
 * - the **trainer** (`trainer`): raises a character's tier early for gold, once
 *   it has the level, and gives picked skills back for gold. The prompts have
 *   the shape of the official trainers' (`A/tweak/quests/quests_tiers.inc`:
 *   Daralon, Roman, Caroline), with their levels and prices.
 * - **shops that open through quests** (`questShops`): once a job of theirs is
 *   done, each of the townsfolk sells goods of the newest open act's tier. The stock is a
 *   shop file of our own that names the game's loot tables, the way
 *   `example_scenario` adds one.
 *
 * Neither is ever needed to go on: the acts' tier-ups and the Armory stay.
 */

/** Level and gold for the next tier, and the price of unlearning, per tier the character has [VERIFIED: quests_tiers.inc]. */
export const TRAINING: ReadonlyArray<{ tier: Tier; next: { tier: Tier; level: number; gold: number } | null; forget: number | null }> = [
  { tier: 'apprentice', next: { tier: 'adept', level: 5, gold: 1000 }, forget: null },
  { tier: 'adept', next: { tier: 'expert', level: 15, gold: 5000 }, forget: 1500 },
  { tier: 'expert', next: { tier: 'master', level: 30, gold: 10_000 }, forget: 10_000 },
  { tier: 'master', next: null, forget: 30_000 }
]

export const TRAINER_BODY = '_monk_1'

const isTier = (t: string): string => `<s>tier</s><s>eq</s><s>${t}</s>`
const hasLevel = (n: number): string => `<s>lvl</s><s>ge</s><i>${n}</i>`
const hasGold = (n: number): string => `<s>gold</s><s>ge</s><i>${n}</i>`

/** The trainer's dialog: the first prompt whose conditions hold is shown, so training comes before unlearning. */
export function writeTrainer(q: QuestScript, dialog: string, name: string, k: (key: string, text: string) => string): void {
  q.comment('The trainer: a higher tier, or the skills back, for gold (as the official trainers).')
  q.call('CreateDialog', dialog, name)
  const accept = (done: string, button: string): void => {
    q.call('SetAcceptText', done, button)
  }
  for (const t of TRAINING) {
    if (t.next !== null) {
      q.call('AddQueryPrompt')
      q.call('SetNetSync', false)
      for (const c of [hasLevel(t.next.level), hasGold(t.next.gold), isTier(t.tier)]) q.call('AddConditional', c)
      q.call('SetIcon', 'tier')
      q.call('SetText', k(`trainer.${t.tier}.train`, `You are ready to become ${article(t.next.tier)}. My lesson costs ${t.next.gold} gold.`))
      accept(k('trainer.trained', 'Well done. You can carry better gear now.'), k('trainer.button.train', 'Train'))
      q.call('AddRewardGold', -t.next.gold)
      q.call('AddRewardTierUpgrade', t.next.tier)
    }
    if (t.forget !== null) {
      q.call('AddQueryPrompt')
      q.call('SetNetSync', false)
      for (const c of [isTier(t.tier), hasGold(t.forget)]) q.call('AddConditional', c)
      q.call('SetIcon', 'tier')
      q.call('SetText', k(`trainer.${t.tier}.forget`, `Shall I make you forget your skills, so you can pick anew? That costs ${t.forget} gold.`))
      accept(k('trainer.forgotten', 'Done. Pick your skills again.'), k('trainer.button.forget', 'Forget'))
      q.call('AddRewardGold', -t.forget)
      q.call('AddRewardRefundPickedSkills')
    }
    q.call('AddTimedPrompt', '')
    q.call('AddConditional', isTier(t.tier))
    q.call('SetIcon', 'tier')
    q.call(
      'SetText',
      k(
        `trainer.${t.tier}.wait`,
        t.next !== null
          ? `Come back at level ${t.next.level} with ${t.next.gold} gold, and I will make you ${article(t.next.tier)}.`
          : `You are a master. For ${t.forget} gold I can still make you forget your skills.`
      )
    )
  }
  // no tier matches: never seen, but a dialog must always have something to say
  q.call('AddTimedPrompt', '')
  q.call('SetText', k('trainer.talk', 'Train hard.'))
  q.blank()
}

function article(tier: string): string {
  return `${/^[aeiou]/.test(tier) ? 'an' : 'a'} ${tier}`
}

// --- shops that open through quests -----------------------------------------------------

/** What each of the townsfolk sells once they trust the party: loot tables without their tier, and items by tier. */
const STOCK: Readonly<Record<SideQuestKind, { called: string; loot: readonly string[]; items: ReadonlyArray<readonly [item: string, count: number]> }>> = {
  kill: { called: 'Weapons and healing', loot: ['shop_equipment_attack', 'shop_equipment_attack', 'shop_equipment_attack'], items: [['potion_health_%', 8], ['key_bronze', 3]] },
  hunt: { called: 'Armor and keys', loot: ['shop_equipment_noaccessory', 'shop_equipment_noaccessory'], items: [['key_bronze', 4], ['key_silver', 3], ['key_gold', 2]] },
  find: { called: 'Trinkets and potions', loot: ['shop_equipment_accessory', 'shop_equipment_accessory', 'shop_general'], items: [['potion_bottle_%', 5], ['potion_mana_%', 8], ['potion_rejuvenation_%', 3]] }
}
const TIER_NUMBER: Readonly<Record<Tier, number>> = { apprentice: 1, adept: 2, expert: 3, master: 4 }

export function questShopName(kind: SideQuestKind): string {
  return STOCK[kind].called
}

export interface QuestShop {
  id: string
  kind: SideQuestKind
  tier: Tier
}

export interface QuestShopOffer {
  shop: QuestShop
  /** the job that must be done */
  questId: string
  /** the act that must be open too; null when the job being done says so already */
  needs: ActPlan | null
}

/**
 * What one of the townsfolk sells, in dialog order (the first offer that holds
 * is shown): once any job of theirs is done, goods of the tier of the newest
 * open act. So the first job opens the shop for good, and a later act's goods
 * are there before its boss.
 */
export function questShopOffers(plan: Pick<CampaignPlan, 'id' | 'acts'>, jobs: ReadonlyArray<{ questId: string; kind: SideQuestKind; act: number }>): QuestShopOffer[] {
  const firstOfTier = plan.acts.filter((a, i) => plan.acts.findIndex((b) => b.tier === a.tier) === i)
  return [...firstOfTier].reverse().flatMap((a) =>
    jobs
      // a job of a higher tier's act being done means that act is open: its own offer is shown
      .filter((job) => TIER_NUMBER[plan.acts[job.act - 1].tier] <= TIER_NUMBER[a.tier])
      .map((job) => ({
        shop: { id: `${plan.id}_shop_${job.kind}_${a.tier}`, kind: job.kind, tier: a.tier },
        questId: job.questId,
        needs: job.act < a.number ? a : null
      }))
  )
}

export function questShopFile(id: string): string {
  return `tweak/shop/${id}_shops.sval`
}

export function questShops(plan: Pick<CampaignPlan, 'id' | 'acts' | 'folk'>): QuestShop[] {
  const out = new Map<string, QuestShop>()
  for (const { shop } of plan.folk.flatMap((f) => questShopOffers(plan, f.quests))) out.set(shop.id, shop)
  return [...out.values()]
}

/** Our own shop file: the fields of the stock shops, prices as the Armory's. */
export function renderQuestShops(shops: readonly QuestShop[]): string {
  const out = ['<loader>GenericShopProvider::LoadMultiple</loader>', '<array>']
  for (const s of shops) {
    const n = TIER_NUMBER[s.tier]
    out.push('\t<dict>', `\t\t<string name="id">${escapeXml(s.id)}</string>`, `\t\t<int name="gold">${2000 * n}</int>`, '\t\t<float name="restock-time">24.0</float>')
    out.push('\t\t<float name="sell-price-modifier">0.5</float>', '\t\t<float name="buy-price-modifier">1</float>', '\t\t<array name="items">')
    for (const [item, count] of STOCK[s.kind].items) {
      out.push('\t\t\t<dict>', `\t\t\t\t<string name="item">${item.replace('%', String(n))}</string>`, `\t\t\t\t<int name="count">${count}</int>`, '\t\t\t</dict>')
    }
    out.push('\t\t</array>', '\t\t<array name="loot">', ...STOCK[s.kind].loot.map((l) => `\t\t\t<string>${l}_${s.tier}</string>`), '\t\t</array>', '\t</dict>')
  }
  out.push('</array>', '')
  return out.join('\n')
}
