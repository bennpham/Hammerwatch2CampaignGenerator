import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../../src/generator'
import type { CampaignParameters } from '../../src/generator'

const SEEDS = [0, 1, 2, 3, 5, 8, 13, 21, 34, 42]

function gen(params: Partial<CampaignParameters>, seed: number) {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false, acts: 3, floorsPerAct: 2, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}

const jobIds = (r: ReturnType<typeof gen>): string[] => [...r.files.find((f) => f.path.endsWith('.inc'))!.content.matchAll(/CreateQuest\("([^"]*_side_[^"]*)"/g)].map((m) => m[1])

describe('side quest density', () => {
  it('gives each act one job on few, all kinds on some, none on none', () => {
    for (const seed of SEEDS) {
      const none = gen({ sideQuests: 'none' }, seed)
      expect(jobIds(none)).toEqual([])
      const few = gen({ sideQuests: 'few' }, seed)
      const kinds = few.summary.acts.map((a) => a.sideQuests.length)
      expect(kinds).toEqual([1, 1, 1])
      const order = jobIds(few).map((q) => /_act(\d+)_(\w+)$/.exec(q)!).sort((a, b) => Number(a[1]) - Number(b[1])).map((m) => m[2])
      order.forEach((k, i) => expect(k).not.toBe(order[i - 1]))
      const some = gen({ sideQuests: 'some' }, seed)
      for (const a of some.summary.acts) expect(a.sideQuests).toHaveLength(3)
    }
  })

  it('changes nothing else in the plan', () => {
    for (const seed of SEEDS) {
      const bare = (d: CampaignParameters['sideQuests']) => gen({ sideQuests: d }, seed).summary.acts.map((a) => ({ ...a, sideQuests: [] }))
      expect(bare('some')).toEqual(bare('none'))
    }
  })
})
