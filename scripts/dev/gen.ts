// Generate a campaign without the app:
//   npm run gen -- [options] [--preset ID] [--params FILE] [--save-params FILE] [--seed N] [--out DIR] [--install [--hw2 DIR] [--keep-source]]
// Options are in src/cli/flags.ts: one per campaign option, with the values parameters.txt takes.
//   numbers and names  --acts N --floors N --checkpoint-every N --players N --xp N --enemy-health N --enemy-count N --bosses-per-arena N --name TEXT
//                      --start-level N --start-gold N --start-tier T --start-gear none|Q --first-act-tier start|T
//                      --start road|beach|escape|desert|random --side-quests none|few|some --zone-size small|medium|large
//                      --town random|haarts|scalem|aventurine|camp|square --hub single|acts --loot low|normal|high --day-night cosmetic|off
//   lists (or all)     --theme cave_light,cave_dark,prison --biomes coast,… --races pirate,… --bosses dace,…
//   switches           --debug --checkpoint-before-boss --trainer --quest-shops --total-war --burning-town --victory-slides
//   on by default      --no-persist --no-fresh-floors --no-tier-ups --no-act-zones
// --preset ID starts from one of the app's presets (src/generator/config/presets.ts): long-road, hard-road, …
// --params FILE loads a parameters.txt first; --save-params FILE writes one, with the seed used.
// Writes the unpacked scenario folder to DIR (default ./out-scenarios/<id>);
// --install instead packs it into <HW2>/scenarios/<id>.hsc with PACKAGER (Steam must be running).
// --xp, --enemy-health and --enemy-count need the game: their script patches are made from the install's unpacked_assets at install or write time.
// --endgame is the "Endgame start" preset (level 50, master, 100,000 gold); --start-* flags beside it still apply.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { applyFlags } from '../../src/cli/flags'
import { DEFAULT_PARAMETERS, PRESETS, generateCampaign, parseParameters, presetById, renderParameters } from '../../src/generator'
import { applyInstallPatches, findHw2Install, installScenario } from '../../src/main/packer'

const args = process.argv.slice(2)
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const num = (name: string): number | undefined => (opt(name) === undefined ? undefined : Number(opt(name)))

/** this script's own flags; true for one that takes a value */
const OWN = { seed: true, preset: true, params: true, 'save-params': true, out: true, hw2: true, install: false, 'keep-source': false }
const fail = (errors: readonly string[]): never => {
  for (const e of errors) console.error(e)
  process.exit(1)
}
const file = opt('params') === undefined ? null : parseParameters(readFileSync(opt('params')!, 'utf-8'))
if (file !== null && !file.ok) fail(file.errors.map((e) => `${opt('params')}: ${e}`))
const preset = opt('preset') === undefined ? undefined : presetById(opt('preset')!)
if (args.includes('--preset') && preset === undefined) fail([`--preset needs one of ${PRESETS.map((p) => p.id).join(', ')}`])
if (preset !== undefined && file !== null) fail(['--preset and --params both set every option: give one of them'])
const { params, errors } = applyFlags(args, preset?.params ?? (file?.ok ? file.params : DEFAULT_PARAMETERS), OWN)
if (errors.length > 0) fail(errors)
const seed = num('seed') ?? (file?.ok ? file.seed : undefined)

const result = generateCampaign(params, seed)
if (!result.ok) {
  for (const e of result.errors) console.error(e)
  process.exit(1)
}
if (opt('save-params') !== undefined) writeFileSync(opt('save-params')!, renderParameters(params, result.seed))
const s = result.summary
console.log(`${result.scenarioId} (seed ${result.seed}): ${s.town}, quest giver ${s.questGiver}`)
console.log(`  start: ${s.start.kind}${s.start.biome !== null ? ` (${s.start.biome})` : ''}`)
const kit = s.progression.startKit
if (kit !== null) console.log(`  start kit, once per character: level ${kit.level}, ${kit.tier}, ${kit.gold} gold${kit.gear !== 'none' ? `, ${kit.gear} gear` : ''}`)
for (const p of result.patches) console.log(`  install-time patch: ${p.file}, ${p.note}`)
for (const a of s.acts) {
  console.log(`  act ${a.number}: ${a.name} (${a.theme}, ${a.tier}, ${a.race}), boss ${[a.boss, ...a.companions].join(' + ')}${a.invaders !== null ? `, invaded by ${a.invaders}` : ''}${a.zone !== null ? `, outdoors: ${a.zone}` : ''}${a.town !== null ? `, town: ${a.town}` : ''}`)
  for (const q of a.sideQuests) console.log(`    side quest: ${q}`)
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
  const r = await installScenario(hw2, result.scenarioId, result.files, args.includes('--keep-source'), result.patches)
  console.log(r.message)
  if (!r.ok) process.exit(1)
} else {
  const out = resolve(opt('out') ?? join('out-scenarios', result.scenarioId))
  let files = result.files
  if (result.patches.length > 0) {
    // patched from the user's own install (invariant 8); without one, write the rest and say so
    const hw2 = opt('hw2') ?? findHw2Install()
    const patched = applyInstallPatches(hw2 ?? '', result.patches)
    if (patched.ok) files = [...files, ...patched.files]
    else console.warn(`warning: ${patched.message} The folder is written without the patch.`)
  }
  rmSync(out, { recursive: true, force: true })
  for (const f of files) {
    const p = join(out, f.path)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, f.encoding === 'base64' ? Buffer.from(f.content, 'base64') : f.content)
  }
  console.log(`→ ${out}`)
}
