// Install every campaign of a folder of parameters.txt files (default demos/):
//   npm run demo -- [name part…] [--dir DIR] [--hw2 DIR] [--debug] [--dry-run]
// --debug adds the statue that kills the bosses, for a quick solo run; install again without it for the real thing.
// --dry-run generates and builds everything from the game files, but doesn't pack or write.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { generateCampaign, parseParameters } from '../../src/generator'
import { applyInstallPatches, findHw2Install, installScenario } from '../../src/main/packer'

const args = process.argv.slice(2)
const take = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? undefined : args.splice(i, 2)[1]
}
const has = (name: string): boolean => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args.splice(i, 1).length > 0
}
const dir = take('dir') ?? 'demos'
const hw2 = take('hw2') ?? findHw2Install()
const debug = has('debug')
const dry = has('dry-run')

if (hw2 === null) {
  console.error('Hammerwatch 2 was not found. Give its folder: --hw2 "D:\\...\\steamapps\\common\\Hammerwatch 2"')
  process.exit(1)
}
console.log(`Hammerwatch 2: ${hw2}\n`)
const files = readdirSync(dir).filter((f) => f.endsWith('.txt') && (args.length === 0 || args.some((a) => f.toLowerCase().includes(a.toLowerCase())))).sort()
if (files.length === 0) {
  console.error(`Nothing in ${dir} matches ${args.join(' ')}`)
  process.exit(1)
}
let failed = 0
for (const f of files) {
  const read = parseParameters(readFileSync(join(dir, f), 'utf-8'))
  const r = read.ok ? generateCampaign({ ...read.params, debugTools: debug || read.params.debugTools }, read.seed) : read
  if (!read.ok || !r.ok) {
    console.error(`FAILED  ${f}: ${r.ok ? '' : r.errors.join('; ')}`)
    failed++
    continue
  }
  const label = `${read.params.name} #${r.seed}`
  const done = dry ? applyInstallPatches(hw2, r.patches) : await installScenario(hw2, r.scenarioId, r.files, false, r.patches)
  if (!done.ok) failed++
  console.log(`${done.ok ? 'OK    ' : 'FAILED'}  ${label}: ${done.ok && dry ? 'builds from your game files' : 'message' in done ? done.message : ''}`)
}
process.exitCode = failed > 0 ? 1 : 0
