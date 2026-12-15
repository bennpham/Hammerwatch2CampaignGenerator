// Write the outdoor probe, probes/hw2cg_probe_outdoor/: one generated outdoor
// zone per biome (the campaign's own builder, levels/outdoorZone.ts), each its
// own start, and chained in a loop so every arrival and exit kind is walked:
//   coast (beach → road) → highlands (road → cave) → woods (cave → road)
//   → desert (road → cave) → snow (cave → road) → coast again.
// Rows O1–O9 in docs/VERIFICATION.md; the facts in docs/discovery/outdoor-levels.md.
//   npm run probe:outdoor        then   node probes/install.mjs hw2cg_probe_outdoor
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { racesForTier } from '../../src/generator/catalog/themes'
import { checkScenario } from '../../src/generator/check'
import { Rand } from '../../src/generator/core/rand'
import { renderLevel } from '../../src/generator/hw2/levelWriter'
import { renderInfoXml } from '../../src/generator/hw2/scenario'
import type { ZoneArrival, ZoneExit } from '../../src/generator/levels/outdoorZone'
import { buildOutdoorZone } from '../../src/generator/levels/outdoorZone'
import { BIOMES } from '../../src/generator/outdoor/biomes'
import type { BiomeId } from '../../src/generator/outdoor/biomes'

const ID = 'hw2cg_probe_outdoor'
const OUT = join('probes', ID)
const FROM_PREV = 'from_prev'
const SEED = Number(process.argv[2] ?? 7)

const CHAIN: Array<{ biome: BiomeId; arrival: ZoneArrival; exit: ZoneExit }> = [
  { biome: 'coast', arrival: 'beach', exit: 'neck' },
  { biome: 'highlands', arrival: 'neck', exit: 'cave' },
  { biome: 'woods', arrival: 'cave', exit: 'neck' },
  { biome: 'desert', arrival: 'neck', exit: 'cave' },
  { biome: 'snow', arrival: 'cave', exit: 'neck' }
]
const WORDS: Record<ZoneArrival | ZoneExit, string> = { beach: 'beach', neck: 'road', cave: 'cave' }

const rand = new Rand(SEED)
const race = racesForTier('apprentice')[0]
const pathOf = (b: BiomeId): string => `levels/${ID}/${b}.lvl`
const levels = CHAIN.map((z, i) => {
  const next = CHAIN[(i + 1) % CHAIN.length]
  const biome = BIOMES[z.biome]
  const zone = buildOutdoorZone(rand, {
    biome,
    arrival: z.arrival,
    exit: z.exit,
    target: { level: pathOf(next.biome), startId: FROM_PREV },
    arrivalStartId: FROM_PREV,
    defaultStart: true,
    title: `${biome.label}`,
    text: `${WORDS[z.arrival]} to ${WORDS[z.exit]}. Next: ${BIOMES[next.biome].label}.`,
    race,
    packs: 3
  })
  if (zone === null) {
    console.error(`${z.biome}: no zone after every attempt`)
    process.exit(1)
  }
  return { ...z, biome, path: pathOf(z.biome), level: zone.level, attempts: zone.attempts }
})

const problems = checkScenario(
  levels.map((l) => ({ path: l.path, level: l.level })),
  { startLevels: levels.map((l) => l.path) }
)
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}

rmSync(OUT, { recursive: true, force: true })
const write = (rel: string, text: string): void => {
  mkdirSync(dirname(join(OUT, rel)), { recursive: true })
  writeFileSync(join(OUT, rel), text)
}
write(
  'info.xml',
  renderInfoXml({
    name: 'HW2CG Probe 6 - Outdoor',
    description: 'Campaign generator probe. One generated outdoor zone per biome, chained in a loop: cliffs, fences, water, trails, scatter, cave mouths.',
    tags: ['Probe'],
    starts: levels.map((l) => ({ name: `${l.biome.label} (${WORDS[l.arrival]} to ${WORDS[l.exit]})`, level: l.path })),
    persistentCharacters: false,
    maxPlayers: 8
  })
)
for (const l of levels) write(l.path, renderLevel(l.level))
for (const l of levels) {
  const units = l.level.units
  const count = (re: RegExp) => units.filter((u) => re.test(u.path)).length
  console.log(
    `${l.biome.id.padEnd(10)} attempts ${l.attempts}  cliffs ${count(/doodads\/cliffs\//)}  fences ${units.filter((u) => u.path === ':Physics_Rectangle' && u.state?.sensor?.value === false).length}  props ${count(/doodads\/terrain\//)}  scripts ${l.level.scripts.length}`
  )
}
console.log(`wrote ${OUT} (seed ${SEED}, race ${race})`)
