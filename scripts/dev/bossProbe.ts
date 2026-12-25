// Write the boss probe, probes/hw2cg_probe_bosses/: one start level per stock
// boss, each a generated arena (the campaign's builder, with the boss's look) with
// the debug kill statue, plus a test kit (level 50 on creation; a statue for
// a 30-minute invulnerability buff, shipped in tweak/<id>_testkit.sval, and full potions). Rows B1–B8 in docs/VERIFICATION.md; the Shock Widow
// (E1) is the control.
//   npm run probe:bosses        then   node probes/install.mjs hw2cg_probe_bosses
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { BOSSES } from '../../src/generator/catalog/bosses'
import { floorTheme } from '../../src/generator/catalog/themes'
import { checkScenario } from '../../src/generator/check'
import { renderLevel } from '../../src/generator/hw2/levelWriter'
import { renderInfoXml } from '../../src/generator/hw2/scenario'
import { FROM_ACT_FLOOR, buildBossArena, renderTestKitBuffs, testKitBuffPath } from '../../src/generator/levels/bossArena'

const ID = 'hw2cg_probe_bosses'
const OUT = join('probes', ID)
const theme = floorTheme('cave_light')!
const BUFFS = `tweak/${ID}_testkit.sval`

const levels = BOSSES.map((b) => {
  const path = `levels/${ID}/${b.id}.lvl`
  const level = buildBossArena({
    theme,
    boss: b,
    dressSeed: 1,
    victoryFlag: `${ID}_${b.id}_dead`,
    home: { level: path, startId: FROM_ACT_FLOOR },
    announce: { title: `${b.row}: ${b.name}`, text: 'Left statue: invulnerable. Right: kill it.' },
    fight: {
      title: b.name,
      text: b.setup?.legion !== undefined ? `Break his legion: ${b.setup.legion.length} waves.` : `${b.hp.toLocaleString('en-US')} HP. Watch how it fights.`
    },
    victory: { title: `${b.name} defeated`, text: 'Next: a new game, another boss.' },
    defaultStart: true,
    debugKill: true,
    testKit: { buff: testKitBuffPath(BUFFS) }
  })
  return { boss: b, path, level }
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
    name: 'HW2CG Probe 5 - Bosses',
    description: 'Campaign generator probe. Each start is one stock boss in its generated arena: does it fight properly there, and does the room look right?',
    tags: ['Probe'],
    starts: levels.map((l) => ({ name: `${l.boss.row} ${l.boss.name} (${l.boss.hp.toLocaleString('en-US')} HP)`, level: l.path })),
    persistentCharacters: false,
    maxPlayers: 8
  })
)
for (const l of levels) write(l.path, renderLevel(l.level))
write(BUFFS, renderTestKitBuffs())
console.log(`wrote ${OUT}: ${levels.map((l) => l.boss.id).join(', ')}`)
