#!/usr/bin/env node
// Installs a probe scenario into Hammerwatch 2 and packs it with the game's PACKAGER.exe.
//
//   node probes/install.mjs --check                 static checks on every probe (no game files touched)
//   node probes/install.mjs <id> [--keep-source]    check, copy, patch, pack one probe
//   node probes/install.mjs --all                   the same for every probe
//   node probes/install.mjs --remove <id>           delete scenarios/<id>.hsc and scenarios/<id>/
//
// HW2_ROOT=<install> overrides the install folder. Steam must be running for PACKAGER.
// No dependencies. Game files are never copied into this repo: install-time patches are
// made from the user's own unpacked_assets_<n> folder, straight into the installed copy.

import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const PROBES_DIR = path.dirname(fileURLToPath(import.meta.url))
const MAGIC = 'HW2S'

// Install-time patches: copy a base-game file from the user's install, edit it, ship it in the scenario.
const PATCHES = {
  hw2cg_probe_progression: [
    {
      file: 'scripts/Data/Player.as',
      // Only the non-Switch line; the CONSOLE_SWITCH line reads 1.1f.
      from: /const float XPScale = 1\.0f;/,
      to: 'const float XPScale = 10.0f;',
      note: 'XPScale 1.0 -> 10.0 (a green beetle gives 12 XP at 1.0, so expect 120)',
    },
  ],
}

function fail(msg) {
  console.error(`error: ${msg}`)
  process.exit(1)
}

function findHw2() {
  const candidates = [process.env.HW2_ROOT]
  for (const drive of 'CDEFGH') {
    candidates.push(`${drive}:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2`)
    candidates.push(`${drive}:/Program Files/Steam/steamapps/common/Hammerwatch 2`)
    candidates.push(`${drive}:/SteamLibrary/steamapps/common/Hammerwatch 2`)
  }
  for (const c of candidates) {
    if (c && fs.existsSync(path.join(c, 'HW2.exe')) && fs.existsSync(path.join(c, 'PACKAGER.exe'))) return c
  }
  fail('Hammerwatch 2 not found; set HW2_ROOT')
}

function findAssets(hw2) {
  const dirs = fs
    .readdirSync(hw2)
    .filter((d) => /^unpacked_assets_\d+$/.test(d))
    .sort((a, b) => Number(b.split('_').pop()) - Number(a.split('_').pop()))
  if (dirs.length === 0) fail(`no unpacked_assets_<n> folder in ${hw2} (unpack the game resources first)`)
  return path.join(hw2, dirs[0])
}

function probeIds() {
  return fs
    .readdirSync(PROBES_DIR)
    .filter((d) => d.startsWith('hw2cg_probe_') && fs.statSync(path.join(PROBES_DIR, d)).isDirectory())
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const rel = (root, p) => path.relative(root, p).split(path.sep).join('/')

// ---------- static checks ----------

function checkProbe(id, assets) {
  const root = path.join(PROBES_DIR, id)
  const files = walk(root)
  const own = new Set(files.map((f) => rel(root, f)))
  const exists = (p) => own.has(p) || fs.existsSync(path.join(assets, p))
  const problems = []

  const levels = new Map() // level path -> { starts:Set, exits:[{level,startId}] }
  for (const f of files.filter((x) => x.endsWith('.lvl'))) {
    const text = fs.readFileSync(f, 'utf8')
    const lvl = rel(root, f)
    const starts = new Set()
    const exits = []

    for (const m of text.matchAll(/<array name="([^":#][^"]*)">/g)) {
      const name = m[1]
      if (/\.(unit|png)$/.test(name) && !exists(name)) problems.push(`${lvl}: unit not found: ${name}`)
    }
    for (const m of text.matchAll(/<string name="(tileset|environment|UnitType)">([^<]+)<\/string>/g)) {
      if (!exists(m[2])) problems.push(`${lvl}: ${m[1]} not found: ${m[2]}`)
    }
    // Units and scripts share one id space (the game "replaces" a unit whose id a script reuses).
    const ids = [
      ...[...text.matchAll(/<vec2>[^<]*<\/vec2>\s*<int>(\d+)<\/int>/g)].map((m) => m[1]),
      ...[...text.matchAll(/<array>\s*<string>[A-Za-z]+<\/string>\s*<int>(\d+)<\/int>/g)].map((m) => m[1]),
    ]
    const seen = new Set()
    for (const id of ids) {
      if (seen.has(id)) problems.push(`${lvl}: duplicate id ${id} (units and scripts share one id space)`)
      seen.add(id)
    }
    // Scripts: split on the top-level script arrays.
    const scripts = text.split(/<array>\s*<string>/).slice(1)
    for (const s of scripts) {
      const cls = s.slice(0, s.indexOf('<'))
      const param = (n) => (s.match(new RegExp(`<string name="${n}">([^<]*)</string>`)) || [])[1]
      if (cls === 'LevelStart') starts.add(param('StartID') ?? '')
      if (cls === 'AllPlayersLevelExit' || cls === 'LevelExit') {
        exits.push({ level: param('Level'), startId: param('StartID') ?? '' })
      }
    }
    levels.set(lvl, { starts, exits })
  }
  for (const [lvl, { exits }] of levels) {
    for (const e of exits) {
      const target = levels.get(e.level)
      if (!target) problems.push(`${lvl}: exit to a level not in this probe: ${e.level}`)
      else if (!target.starts.has(e.startId)) problems.push(`${lvl}: exit to ${e.level} has no LevelStart "${e.startId}"`)
    }
  }
  for (const [lvl, { starts }] of levels) {
    if (!starts.has('')) problems.push(`${lvl}: no default (StartID-less) LevelStart`)
  }

  const info = fs.readFileSync(path.join(root, 'info.xml'), 'utf8')
  for (const m of info.matchAll(/lvl="([^"]+)"/g)) {
    if (!levels.has(m[1])) problems.push(`info.xml: start level missing: ${m[1]}`)
  }
  for (const f of files.filter((x) => x.endsWith('.unit'))) {
    const text = fs.readFileSync(f, 'utf8')
    for (const m of text.matchAll(/%include "([^"]+)"/g)) if (!exists(m[1])) problems.push(`${rel(root, f)}: include not found: ${m[1]}`)
    for (const m of text.matchAll(/%replace TEXTURE\w+ (\S+)/g)) {
      if (!exists(`actors/npcs/${m[1]}`)) problems.push(`${rel(root, f)}: texture not found: actors/npcs/${m[1]}`)
    }
  }
  for (const p of PATCHES[id] ?? []) {
    const src = path.join(assets, p.file)
    if (!fs.existsSync(src)) problems.push(`patch source missing: ${p.file}`)
    else if ((fs.readFileSync(src, 'utf8').match(new RegExp(p.from, 'g')) || []).length !== 1) {
      problems.push(`patch pattern does not match exactly once in ${p.file}`)
    }
  }
  return problems
}

// ---------- logo ----------

function crc32(buf) {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function solidPng(size, [r, g, b]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const row = Buffer.alloc(1 + size * 4)
  for (let x = 0; x < size; x++) row.set([r, g, b, 255], 1 + x * 4)
  const raw = Buffer.concat(Array.from({ length: size }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ---------- install ----------

function removeScenario(hw2, id) {
  const dir = path.join(hw2, 'scenarios', id)
  const hsc = path.join(hw2, 'scenarios', `${id}.hsc`)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.rmSync(hsc, { force: true })
}

function runPackager(hw2, id) {
  return new Promise((resolve) => {
    execFile(path.join(hw2, 'PACKAGER.exe'), ['-l', id], { cwd: hw2, timeout: 180_000 }, (err, stdout, stderr) => {
      // PACKAGER exits 127 even on success; judge by the output file instead.
      resolve({ out: `${stdout}\n${stderr}`, err })
    })
  })
}

async function install(hw2, assets, id, keepSource) {
  const problems = checkProbe(id, assets)
  if (problems.length) fail(`${id} failed its checks:\n  ${problems.join('\n  ')}`)

  removeScenario(hw2, id)
  const dest = path.join(hw2, 'scenarios', id)
  fs.cpSync(path.join(PROBES_DIR, id), dest, { recursive: true })
  if (!fs.existsSync(path.join(dest, 'logos.png'))) fs.writeFileSync(path.join(dest, 'logos.png'), solidPng(256, [196, 140, 40]))

  for (const p of PATCHES[id] ?? []) {
    const text = fs.readFileSync(path.join(assets, p.file), 'utf8').replace(p.from, p.to)
    fs.mkdirSync(path.dirname(path.join(dest, p.file)), { recursive: true })
    fs.writeFileSync(path.join(dest, p.file), text)
    console.log(`  patched ${p.file}: ${p.note}`)
  }

  const { out } = await runPackager(hw2, id)
  if (/steam application running/i.test(out)) fail('PACKAGER needs Steam running and logged in')
  // Always logged and harmless: the empty resources.xml parse, and resource mods (*.bin) found in the install.
  const noise = /resources\.xml|Stray unknown file/
  for (const line of out.split(/\r?\n/)) {
    if (/\[(ERR|WRN)\]/.test(line) && !noise.test(line)) console.log(`  packager: ${line.trim()}`)
  }
  const hsc = path.join(hw2, 'scenarios', `${id}.hsc`)
  if (!fs.existsSync(hsc)) fail(`${id}: PACKAGER produced no .hsc. Output:\n${out}`)
  const head = Buffer.alloc(4)
  const fd = fs.openSync(hsc, 'r')
  fs.readSync(fd, head, 0, 4, 0)
  fs.closeSync(fd)
  if (head.toString('ascii') !== MAGIC) fail(`${id}: ${hsc} does not start with ${MAGIC}`)

  // Loose folders next to the .hsc may list the scenario twice, so move the source away.
  if (keepSource) {
    const kept = path.join(hw2, 'generated_sources', id)
    fs.rmSync(kept, { recursive: true, force: true })
    fs.mkdirSync(path.dirname(kept), { recursive: true })
    fs.cpSync(dest, kept, { recursive: true })
  }
  fs.rmSync(dest, { recursive: true, force: true })
  console.log(`  installed ${id}.hsc (${fs.statSync(hsc).size} bytes)`)
}

// ---------- main ----------

const args = process.argv.slice(2)
const hw2 = findHw2()
const assets = findAssets(hw2)
const ids = probeIds()

if (args.includes('--check')) {
  let bad = 0
  for (const id of ids) {
    const problems = checkProbe(id, assets)
    console.log(`${id}: ${problems.length ? 'FAIL' : 'ok'}`)
    for (const p of problems) console.log(`  ${p}`)
    bad += problems.length
  }
  process.exit(bad ? 1 : 0)
} else if (args[0] === '--remove') {
  if (!ids.includes(args[1])) fail(`unknown probe: ${args[1]}`)
  removeScenario(hw2, args[1])
  console.log(`removed ${args[1]}`)
} else {
  const targets = args.includes('--all') ? ids : args.filter((a) => !a.startsWith('--'))
  if (targets.length === 0) fail('usage: node probes/install.mjs --check | --all | <id> [--keep-source] | --remove <id>')
  for (const id of targets) {
    if (!ids.includes(id)) fail(`unknown probe: ${id} (known: ${ids.join(', ')})`)
    console.log(id)
    await install(hw2, assets, id, args.includes('--keep-source'))
  }
}
