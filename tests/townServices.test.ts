import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters, GeneratedFile } from '../src/generator'
import { TIERS } from '../src/generator/catalog/themes'
import { readLevel } from '../src/generator/hw2/levelReader'
import { TRAINING, questShopOffers } from '../src/generator/townServices'
import { HW2_ROOT, assetFile } from './hw2Install'

function gen(params: Partial<CampaignParameters> = {}, seed = 42) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false, acts: 4, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
const inc = (files: readonly GeneratedFile[]): string => files.find((f) => f.path.endsWith('.inc'))!.content
/** a dialog's prompts, each with its conditions */
const prompts = (text: string, dialog: string) => {
  const from = text.indexOf(`CreateDialog("${dialog}"`)
  const end = text.indexOf('CreateDialog(', from + 5)
  return text
    .slice(from, end < 0 ? undefined : end)
    .split(/\n\tAdd(?=(?:Timed|Quest|Query|Shop)Prompt\()/)
    .slice(1)
    .map((body) => ({ body, conditions: [...body.matchAll(/AddConditional\("([^"]*)"\)/g)].map((m) => m[1]) }))
}

describe('the trainer', () => {
  const text = inc(gen({ trainer: true }).files)
  const all = prompts(text, 'hw2cg_42_trainer')
  /** what the game would show: the first prompt whose conditions all hold */
  const shown = (tier: string, level: number, gold: number) =>
    all.find((p) =>
      p.conditions.every((c) => {
        const [kind, op, value] = [...c.matchAll(/<[si]>([^<]*)</g)].map((m) => m[1])
        if (kind === 'tier') return op === 'eq' && value === tier
        return op === 'ge' && (kind === 'lvl' ? level : gold) >= Number(value)
      })
    )?.body ?? ''

  it('is off by default, and changes nothing else', () => {
    expect(DEFAULT_PARAMETERS.trainer).toBe(false)
    const plain = gen()
    expect(plain.files.some((f) => /trainer/.test(f.path + f.content))).toBe(false)
    const levels = (r: ReturnType<typeof gen>) => r.files.filter((f) => /\.lvl$/.test(f.path) && !f.path.endsWith('town.lvl')).map((f) => f.content)
    expect(levels(gen({ trainer: true }))).toEqual(levels(plain))
  })

  it('stands in every town', () => {
    for (const hub of ['single', 'acts'] as const) {
      const towns = gen({ trainer: true, hub, town: 'haarts' }).files.filter((f) => /town\.lvl$/.test(f.path))
      expect(towns).toHaveLength(hub === 'acts' ? 4 : 1)
      for (const t of towns) expect(readLevel(t.content).level.units.filter((u) => u.path.endsWith('_trainer.unit')), t.path).toHaveLength(1)
    }
  })

  it('trains a tier up for the price, once the level is there, and always has a line', () => {
    for (const [i, t] of TRAINING.entries()) {
      expect(t.tier).toBe(TIERS[i])
      expect(shown(t.tier, 1, 0)).toContain('SetText')
      if (t.next === null) continue
      const ready = shown(t.tier, t.next.level, t.next.gold)
      expect(ready).toContain(`AddRewardTierUpgrade("${t.next.tier}")`)
      expect(ready).toContain(`AddRewardGold(-${t.next.gold})`)
      for (const p of [shown(t.tier, t.next.level - 1, t.next.gold), shown(t.tier, t.next.level, t.next.gold - 1)]) expect(p).not.toContain('AddRewardTierUpgrade')
    }
    // unlearning is offered at the price only, and never to an apprentice
    expect(shown('master', 50, 30_000)).toContain('AddRewardRefundPickedSkills()')
    expect(shown('master', 50, 29_999)).not.toContain('AddRewardGold')
    expect(shown('apprentice', 1, 1e6)).not.toContain('AddRewardGold')
  })

  it.skipIf(HW2_ROOT === null)('uses the official trainers\' own calls, levels and prices', () => {
    const stock = assetFile('tweak/quests/quests_tiers.inc')
    for (const call of new Set(all.flatMap((p) => [...p.body.matchAll(/^\t(\w+)\(/gm)].map((m) => m[1])))) expect(stock, call).toContain(`${call}(`)
    for (const t of TRAINING) {
      if (t.next !== null) for (const s of [`<s>ge</s><i>${t.next.level}</i>`, `AddRewardGold(-${t.next.gold})`, `AddRewardTierUpgrade("${t.next.tier}")`]) expect(stock).toContain(s)
      if (t.forget !== null) expect(stock).toContain(`AddRewardGold(-${t.forget})`)
    }
  })
})

describe('shops that open through quests', () => {
  const r = gen({ questShops: true, sideQuests: 'some' })
  const text = inc(r.files)
  const file = r.files.find((f) => f.path === 'tweak/shop/hw2cg_42_shops.sval')!

  it('are off by default, and need side quests', () => {
    expect(DEFAULT_PARAMETERS.questShops).toBe(false)
    expect(gen({ sideQuests: 'some' }).files.some((f) => f.path.startsWith('tweak/shop/'))).toBe(false)
    const none = generateCampaign({ ...DEFAULT_PARAMETERS, questShops: true, sideQuests: 'none' }, 1)
    expect(none.ok).toBe(false)
  })

  it('are in the shop file, each exactly as the dialogs name them', () => {
    const ids = [...file.content.matchAll(/<string name="id">([^<]+)</g)].map((m) => m[1])
    expect(new Set(ids).size).toBe(ids.length)
    const used = new Set<string>()
    for (const n of [1, 2, 3]) {
      const list = prompts(text, `hw2cg_42_folk${n}`)
      const shops = list.filter((p) => p.body.startsWith('ShopPrompt('))
      expect(shops.length).toBeGreaterThan(0)
      for (const p of shops) {
        const [, path, id] = /ShopPrompt\("([^":]+):([^"]+)"\)/.exec(p.body)!
        expect(path).toBe(file.path)
        expect(ids).toContain(id)
        used.add(id)
      }
      // and a line with no condition is still there before any of it
      expect(list[list.length - 1].conditions).toEqual([])
    }
    expect([...used].sort()).toEqual([...ids].sort())
  })

  /** what the game would show (Dialog.as: the first prompt whose conditions hold), given the jobs under way, the jobs done and the newest open act */
  const shown = (n: number, active: readonly number[], done: readonly number[], openAct: number): string =>
    prompts(text, `hw2cg_42_folk${n}`).find((p) =>
      p.conditions.every((c) => {
        const [kind, ...rest] = [...c.matchAll(/<s>([^<]*)</g)].map((m) => m[1])
        if (kind !== 'quest') {
          const flag = rest[rest.length - 1]
          const cleared = /_act(\d)_cleared$/.exec(flag)
          if (cleared !== null) return Number(cleared[1]) < openAct
          expect(flag).toMatch(/victory/)
          return false
        }
        const act = Number(/_side_act(\d)_/.exec(rest[1])![1])
        const finished = done.includes(act)
        // Conditional.as: 'active' is "not Inactive", so it holds for a finished quest too
        const inactive = !finished && !active.includes(act)
        return { finished, 'not finished': !finished, active: !inactive, 'not active': inactive }[rest[0]]!
      })
    )!.body

  it('open with the first job done, before the bosses, with the newest open act\'s goods (hw2cg_194)', () => {
    for (const n of [1, 2, 3]) {
      // an act whose floors have a single quest spot has no find
      const jobs = prompts(text, `hw2cg_42_folk${n}`).flatMap((p) => /^QuestPrompt\("hw2cg_42_side_act(\d)/.exec(p.body)?.[1] ?? []).map(Number)
      expect(jobs).toContain(1)
      // a new job is offered, and nothing is sold before one is done
      expect(shown(n, [], [], 1)).toMatch(/^QuestPrompt\("hw2cg_42_side_act1_/)
      expect(shown(n, [1], [], 1)).toMatch(/^TimedPrompt\([^]*side\.act1\.\w+\.active/)
      for (const open of [1, 2, 3, 4]) {
        const tier = r.summary.acts[open - 1].tier
        const upTo = jobs.filter((a) => a <= open).sort()
        // whichever one job was done, and with every other open job under way
        for (const one of upTo) expect(shown(n, upTo.filter((a) => a !== one), [one], open), `folk ${n}, act ${open}, job ${one}`).toMatch(new RegExp(`^ShopPrompt\\([^)]*_${tier}"\\)`))
        expect(shown(n, [], upTo, open)).toMatch(new RegExp(`^ShopPrompt\\([^)]*_${tier}"\\)`))
        // the next job comes first until it is taken
        if (open > 1 && jobs.includes(open)) expect(shown(n, [], upTo.slice(0, -1), open)).toMatch(new RegExp(`^QuestPrompt\\("hw2cg_42_side_act${open}_`))
      }
    }
  })

  it('sell one tier\'s goods for all acts of that tier, and never a tier that is not open yet', () => {
    const acts = (['apprentice', 'apprentice', 'adept'] as const).map((tier, i) => ({ number: i + 1, tier }))
    const offers = questShopOffers({ id: 'x', acts } as never, [1, 2, 3].map((act) => ({ questId: `q${act}`, kind: 'kill' as const, act })))
    expect(offers.map((o) => [o.shop.tier, o.questId, o.needs?.number ?? null])).toEqual([
      ['adept', 'q1', 3],
      ['adept', 'q2', 3],
      ['adept', 'q3', null],
      ['apprentice', 'q1', null],
      ['apprentice', 'q2', null]
    ])
  })

  it('never stand in the main path: the main quests and the Armory are as without them', () => {
    const plain = inc(gen({ sideQuests: 'some' }).files)
    const main = (t: string) => t.slice(0, t.indexOf('// Side quest'))
    expect(main(text)).toBe(main(plain))
  })

  it.skipIf(HW2_ROOT === null)('sell what the game has, in the shape of its own shops', () => {
    const loot = assetFile('tweak/shop/shops_loot.sval')
    for (const m of file.content.matchAll(/^\t\t\t<string>([^<]+)</gm)) expect(loot, m[1]).toMatch(new RegExp(`lootminmax ${m[1]} `))
    const items = ['items_potions', 'items_keys', 'items_consumables', 'items_consumables_special', 'items_components', 'items_tradeware'].map((f) => assetFile(`tweak/items/${f}.sval`)).join('\n')
    for (const tier of TIERS) {
      const one = gen({ questShops: true, sideQuests: 'some', firstActTier: tier, acts: 1 }).files.find((f) => f.path.endsWith('_shops.sval'))!.content
      for (const m of one.matchAll(/name="item">([^<]+)</g)) expect(items.includes(`>${m[1]}<`), m[1]).toBe(true)
    }
    const provider = assetFile('scripts/GUI/Shop/ShopProvider.as')
    for (const m of file.content.matchAll(/^\t\t<\w+ name="((?!id")[^"]+)"/gm)) expect(provider, m[1]).toContain(`"${m[1]}"`)
  })
})
