// Generate a campaign without the app:
//   npm run gen -- [--seed N] [--acts N] [--floors N] [--checkpoint-every N] [--checkpoint-before-boss]
//                  [--no-fresh-floors] [--theme random|cave_light|cave_dark|prison] [--players N]
//                  [--no-persist] [--debug] [--out DIR] [--install [--hw2 DIR] [--keep-source]]
// Writes the unpacked scenario folder to DIR (default ./out-scenarios/<id>);
// --install instead packs it into <HW2>/scenarios/<id>.hsc with PACKAGER (Steam must be running).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DEFAULT_PARAMETERS, generateCampaign } from '../../src/generator'
import type { CampaignParameters } from '../../src/generator'
import { findHw2Install, installScenario } from '../../src/main/packer'

const args = process.argv.slice(2)
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const num = (name: string): number | undefined => (opt(name) === undefined ? undefined : Number(opt(name)))

const params: CampaignParameters = { ...DEFAULT_PARAMETERS }
params.acts = num('acts') ?? params.acts
params.floorsPerAct = num('floors') ?? params.floorsPerAct
params.checkpointEvery = num('checkpoint-every') ?? params.checkpointEvery
params.maxPlayers = num('players') ?? params.maxPlayers
if (opt('theme') !== undefined) params.theme = opt('theme')!
if (opt('name') !== undefined) params.name = opt('name')!
if (args.includes('--checkpoint-before-boss')) params.checkpointBeforeBoss = true
if (args.includes('--no-fresh-floors')) params.freshFloors = false
if (args.includes('--no-persist')) params.persistentCharacters = false
if (args.includes('--debug')) params.debugTools = true
const seed = num('seed')

const result = generateCampaign(params, seed)
if (!result.ok) {
  for (const e of result.errors) console.error(e)
  process.exit(1)
}
const s = result.summary
console.log(`${result.scenarioId} (seed ${result.seed}): ${s.town}, quest giver ${s.questGiver}`)
for (const a of s.acts) {
  console.log(`  act ${a.number}: ${a.name} (${a.theme}, ${a.tier}, ${a.race}), boss ${a.boss}`)
  for (const f of a.floors) {
    console.log(`    depth ${String(f.depth).padStart(2)}: ${f.room.split('/').pop()} (${f.size}), exit ${f.exit}${f.checkpoint ? '  [checkpoint]' : ''}`)
  }
}

if (args.includes('--install')) {
  const hw2 = opt('hw2') ?? findHw2Install()
  if (hw2 === null) {
    console.error('Hammerwatch 2 not found; pass --hw2 <folder>')
    process.exit(1)
  }
  const r = await installScenario(hw2, result.scenarioId, result.files, args.includes('--keep-source'))
  console.log(r.message)
  if (!r.ok) process.exit(1)
} else {
  const out = resolve(opt('out') ?? join('out-scenarios', result.scenarioId))
  rmSync(out, { recursive: true, force: true })
  for (const f of result.files) {
    const p = join(out, f.path)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, f.encoding === 'base64' ? Buffer.from(f.content, 'base64') : f.content)
  }
  console.log(`→ ${out}`)
}
