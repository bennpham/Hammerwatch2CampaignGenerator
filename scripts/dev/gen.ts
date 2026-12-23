// Generate a campaign without the app:
//   npm run gen -- [--seed N] [--acts N] [--floors N] [--checkpoint-every N] [--checkpoint-before-boss]
//                  [--no-fresh-floors] [--theme random|cave_light|cave_dark|prison] [--players N]
//                  [--no-persist] [--debug] [--xp N] [--start-level N] [--start-tier T] [--start-gold N] [--start-gear none|Q] [--endgame] [--first-act-tier start|T]
//                  [--start road|beach|escape|desert|random] [--no-act-zones] [--side-quests none|few|some] [--zone-size small|medium|large]
//                  [--town square|haarts|scalem|aventurine|camp|random] [--hub single|acts] [--trainer] [--quest-shops] [--bosses-per-arena N] [--total-war] [--victory-slides]
//                  [--out DIR] [--install [--hw2 DIR] [--keep-source]]
// Writes the unpacked scenario folder to DIR (default ./out-scenarios/<id>);
// --install instead packs it into <HW2>/scenarios/<id>.hsc with PACKAGER (Steam must be running).
// --xp N needs the game: its Player.as patch is made from the install's unpacked_assets at install or write time.
// --endgame is the "Endgame start" preset (level 50, master, 100,000 gold); --start-* flags after it still apply.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DEFAULT_PARAMETERS, ENDGAME_START, generateCampaign } from '../../src/generator'
import type { CampaignParameters } from '../../src/generator'
import { applyInstallPatches, findHw2Install, installScenario } from '../../src/main/packer'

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
if (args.includes('--no-tier-ups')) params.tierUps = false
if (args.includes('--no-act-zones')) params.actZones = false
if (opt('start') !== undefined) params.start = opt('start') as CampaignParameters['start']
if (opt('side-quests') !== undefined) params.sideQuests = opt('side-quests') as CampaignParameters['sideQuests']
if (opt('zone-size') !== undefined) params.zoneSize = opt('zone-size') as CampaignParameters['zoneSize']
if (opt('town') !== undefined) params.town = opt('town') as CampaignParameters['town']
if (opt('hub') !== undefined) params.hub = opt('hub') as CampaignParameters['hub']
if (args.includes('--trainer')) params.trainer = true
if (args.includes('--quest-shops')) params.questShops = true
params.bossesPerArena = num('bosses-per-arena') ?? params.bossesPerArena
if (args.includes('--total-war')) params.totalWar = true
if (args.includes('--victory-slides')) params.victorySlides = true
if (args.includes('--endgame')) Object.assign(params, ENDGAME_START)
params.xpMultiplier = num('xp') ?? params.xpMultiplier
params.startLevel = num('start-level') ?? params.startLevel
params.startGold = num('start-gold') ?? params.startGold
if (opt('start-tier') !== undefined) params.startTier = opt('start-tier') as CampaignParameters['startTier']
if (opt('start-gear') !== undefined) params.startGear = opt('start-gear') as CampaignParameters['startGear']
if (opt('first-act-tier') !== undefined) params.firstActTier = opt('first-act-tier') as CampaignParameters['firstActTier']
const seed = num('seed')

const result = generateCampaign(params, seed)
if (!result.ok) {
  for (const e of result.errors) console.error(e)
  process.exit(1)
}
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
