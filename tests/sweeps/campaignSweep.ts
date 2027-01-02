import { expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../../src/generator'
import type { CampaignParameters } from '../../src/generator'
import { checkScenario } from '../../src/generator/check'
import { readLevel } from '../../src/generator/hw2/levelReader'

/** Acts, floors per act, checkpoint spacing. */
const SHAPES = [
  [1, 1, 1],
  [1, 5, 2],
  [4, 3, 3],
  [8, 2, 6]
] as const

/**
 * Generate campaigns of every shape for three seeds and run the scenario
 * checks on the re-read files (no problem hides in the writer). One test file
 * per theme or option, so vitest's workers share the load.
 */
export function campaignSweep(name: string, params: Partial<CampaignParameters>): void {
  for (const [acts, floorsPerAct, checkpointEvery] of SHAPES) {
    it(`${name}, ${acts} acts of ${floorsPerAct}: passes the scenario checks`, () => {
      for (const seed of [0, 99, 2 ** 31 - 1]) {
        const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts, floorsPerAct, checkpointEvery, ...params }, seed)
        expect(r.ok, `seed ${seed}: ${r.ok ? '' : r.errors.join('\n')}`).toBe(true)
        if (!r.ok) continue
        const levels = r.files.filter((f) => f.path.endsWith('.lvl')).map((f) => ({ path: f.path, level: readLevel(f.content).level }))
        expect(checkScenario(levels, { ownFiles: r.files.map((f) => f.path) })).toEqual([])
      }
      // slow while the game is running
    }, 120_000)
  }
}
