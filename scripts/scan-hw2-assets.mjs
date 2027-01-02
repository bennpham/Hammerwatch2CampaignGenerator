#!/usr/bin/env node
// Snapshot the Hammerwatch 2 asset data the generator may emit or choose from,
// so tests and the validator can prove every path a generated level references
// exists in the game — without the game installed.
//
//   node scripts/scan-hw2-assets.mjs            # rewrite src/generator/catalog/hw2Assets.generated.ts
//   node scripts/scan-hw2-assets.mjs --check    # exit 1 if the snapshot is stale
//
// Reads `<HW2>/unpacked_assets_<build>/` (newest build); set HW2_ROOT to point
// at another install. Only paths and small facts (sizes, positions, tiers) are
// stored — never game data.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const outFile = path.join(here, '..', 'src', 'generator', 'catalog', 'hw2Assets.generated.ts')

function findInstall() {
  const candidates = [process.env.HW2_ROOT]
  for (const drive of 'CDEFGH') {
    for (const sub of ['Program Files (x86)/Steam', 'Program Files/Steam', 'SteamLibrary', 'Steam']) {
      candidates.push(`${drive}:/${sub}/steamapps/common/Hammerwatch 2`)
    }
  }
  for (const dir of candidates) {
    if (!dir || !fs.existsSync(path.join(dir, 'HW2.exe'))) continue
    const builds = fs
      .readdirSync(dir)
      .filter((d) => /^unpacked_assets_\d+$/.test(d))
      .sort((a, b) => Number(b.split('_').pop()) - Number(a.split('_').pop()))
    if (builds.length > 0) return path.join(dir, builds[0])
  }
  return null
}

const assets = findInstall()
if (!assets) {
  console.error('Hammerwatch 2 unpacked assets not found; set HW2_ROOT (run PACKAGER "Extract base resources" first)')
  process.exit(1)
}

function walk(rel, out = []) {
  const abs = path.join(assets, rel)
  if (!fs.existsSync(abs)) return out
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const r = rel === '' ? e.name : `${rel}/${e.name}`
    if (e.isDirectory()) walk(r, out)
    else out.push(r)
  }
  return out
}
const read = (rel) => fs.readFileSync(path.join(assets, rel), 'utf8')
const exists = (rel) => fs.existsSync(path.join(assets, rel))
const sorted = (xs) => [...xs].sort()
const TIERS = ['apprentice', 'adept', 'expert', 'master']

// --- paths -----------------------------------------------------------------
const units = new Set()
for (const dir of ['actors', 'items', 'doodads', 'special', 'effects', 'prefabs', 'players']) {
  for (const f of walk(dir)) if (f.endsWith('.unit')) units.add(f)
}
const lights = walk('effects/lights').filter((f) => f.endsWith('.png'))
const tilesets = {}
for (const f of walk('tilesets')) {
  if (!f.endsWith('.tileset')) continue
  const m = /<tileset[^>]*\bsize="(\d+)"/.exec(read(f))
  tilesets[f] = m ? Number(m[1]) : 16
}
const envs = walk('effects').filter((f) => f.endsWith('.env'))
const prefabs = [...walk('prefabs'), ...walk('levels')].filter((f) => f.endsWith('.pfb'))

// --- enemy races (actors/enemies.sval schemes `<race>_<type>`) ---------------
// A unit's tier is a literal `<string name="tier">` in the unit or one of the
// files it %includes (one level deep is enough for every enemy unit).
function unitTier(rel) {
  if (!exists(rel)) return null
  const text = read(rel)
  const direct = /<string name="tier">(\w+)<\/string>/.exec(text)
  if (direct) return direct[1]
  for (const m of text.matchAll(/%include "([^"]+)"/g)) {
    if (!exists(m[1])) continue
    const t = /<string name="tier">(\w+)<\/string>/.exec(read(m[1]))
    if (t) return t[1]
  }
  return null
}
const SCHEME_TYPES = ['few', 'several', 'pack', 'lots', 'superior']
const races = {}
const enemyIncludes = [...read('actors/enemies.sval').matchAll(/%include "([^"]+)"/g)].map((m) => m[1])
for (const inc of enemyIncludes) {
  const text = read(inc)
  for (const block of text.split(/<dict>/).slice(1)) {
    const id = /<string name="id">([^<]+)<\/string>/.exec(block)?.[1]
    if (!id) continue
    const type = SCHEME_TYPES.find((t) => id.endsWith(`_${t}`))
    if (!type) continue
    const race = id.slice(0, -type.length - 1)
    const r = (races[race] ??= { types: new Set(), units: new Set(), source: inc })
    r.types.add(type)
    for (const m of block.matchAll(/<string>(actors\/[^<]+\.unit)<\/string>/g)) r.units.add(m[1])
  }
}
const raceOut = {}
for (const race of sorted(Object.keys(races))) {
  const r = races[race]
  const tiers = {}
  for (const u of r.units) {
    const t = unitTier(u)
    if (t) tiers[t] = (tiers[t] ?? 0) + 1
  }
  // the race's tier is that of most of its units, the lower one on a tie: the horde is expert, but for its guard
  const most = Math.max(0, ...Object.values(tiers))
  const tier = TIERS.find((t) => tiers[t] === most) ?? null
  raceOut[race] = { tier, types: SCHEME_TYPES.filter((t) => r.types.has(t)), units: sorted(r.units) }
}

// --- random-cave rooms (levels/_random/<theme>/___random_<size>_caller.pfb) --
// Each room places its hidden deeper exits as `___randomcave_second_exit_<dir>.pfb`
// prefabs; recording where lets the generator pick the room and the exit itself
// and put the waypoint arrow on it.
const SECOND_EXIT = /<string>prefabs\/__levels\/__base\/___randomcave_second_exit_([nsew])\.pfb<\/string>\s*<vec3>(-?[\d.]+) (-?[\d.]+) [-\d.]+<\/vec3>/g
// and its quest spots, `prefabs/loot/quest.pfb`: where the game puts its quest items. One near a
// treasure can be behind a locked door, so those are left out when the room has others.
const placed = (prefab) => new RegExp(`<string>${prefab.replace(/[.]/g, '\\.')}<\/string>\\s*<vec3>(-?[\\d.]+) (-?[\\d.]+) [-\\d.]+<\/vec3>`, 'g')
const spotsOf = (text, prefab) => [...text.matchAll(placed(prefab))].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
const TREASURE_CLEARANCE = 150
function questSpots(text) {
  const all = spotsOf(text, 'prefabs/loot/quest.pfb')
  const treasure = [...text.matchAll(/<string>prefabs\/[^<]*special_treasure[^<]*\.pfb<\/string>\s*<vec3>(-?[\d.]+) (-?[\d.]+) [-\d.]+<\/vec3>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
  const clear = all.filter((p) => treasure.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= TREASURE_CLEARANCE))
  return clear.length > 0 ? clear : all
}
// Where packs can stand: the room's own `EnemyPlacement`s, and its pieces that may bring some. The
// pieces are drawn at run time, so for those it is the piece's place and how far from it any of its packs can be.
const PLACEMENT = /<string>EnemyPlacement<\/string>\s*<int>\d+<\/int>\s*<vec3>(-?[\d.]+) (-?[\d.]+) /g
const PIECE = /<string>([\w/]+\.pfb)<\/string>\s*<vec3>(-?[\d.]+) (-?[\d.]+) /g
const SPAWNED = /<string>SpawnPrefab<\/string>\s*<int>\d+<\/int>\s*<vec3>(-?[\d.]+) (-?[\d.]+) [^<]*<\/vec3>(?:(?!<vec3>)[\s\S])*?<string name="Prefab">([^<]+)</g
// one of several variants, which the picking node puts at its own place: the origin
const PICKED = /<string>PickedPrefab<\/string>(?:(?!<\/dict>)[\s\S])*?<string name="Prefab">([^<]+)</g
const reaches = new Map()
/** the furthest any pack of a prefab can be from its origin; -1 when it has none */
function packReach(rel) {
  if (reaches.has(rel)) return reaches.get(rel)
  reaches.set(rel, -1)
  let far = -1
  if (exists(rel)) {
    const text = read(rel)
    for (const m of text.matchAll(PLACEMENT)) far = Math.max(far, Math.hypot(m[1], m[2]))
    for (const [x, y, sub] of [...[...text.matchAll(PIECE)].map((m) => [m[2], m[3], m[1]]), ...[...text.matchAll(SPAWNED)].map((m) => [m[1], m[2], m[3]]), ...[...text.matchAll(PICKED)].map((m) => [0, 0, m[1]])]) {
      const r = packReach(sub)
      if (r >= 0) far = Math.max(far, Math.hypot(x, y) + r)
    }
  }
  reaches.set(rel, far)
  return far
}
function roomPackSpots(text) {
  const own = [...text.matchAll(PLACEMENT)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), reach: 0 }))
  const pieces = [...text.matchAll(PIECE)].map((m) => ({ x: Number(m[2]), y: Number(m[3]), reach: Math.ceil(packReach(m[1])) })).filter((p) => p.reach >= 0)
  return [...own, ...pieces]
}
const randomRooms = {}
const roomPacks = {}
const roomQuestSpots = {}
const roomExits = {}
for (const theme of fs.readdirSync(path.join(assets, 'levels', '_random')).sort()) {
  for (const size of ['small', 'medium', 'large']) {
    const caller = `levels/_random/${theme}/___random_${size}_caller.pfb`
    if (!exists(caller)) continue
    const rooms = [...read(caller).matchAll(/<string name="Prefab">([^<]+)<\/string>/g)].map((m) => m[1]).filter(exists)
    ;(randomRooms[theme] ??= {})[size] = { caller, rooms: rooms.length, list: sorted(rooms) }
    for (const room of rooms) {
      roomQuestSpots[room] = questSpots(read(room))
      roomPacks[room] = roomPackSpots(read(room))
      roomExits[room] = [...read(room).matchAll(SECOND_EXIT)].map((m) => ({ dir: m[1], x: Number(m[2]), y: Number(m[3]) }))
    }
  }
}

// --- inside a themed second exit: where its reveal link and its door sit -----
// (relative to the `___randomcave_second_exit_<dir>.pfb` origin; the same in
// every theme, which the scan checks)
function scriptsOf(rel) {
  return read(rel)
    .split(/<array>\s*<string>/)
    .slice(1)
    .map((s) => {
      const m = /^(\w+)<\/string>\s*<int>(\d+)<\/int>\s*<vec3>(-?[\d.]+) (-?[\d.]+) [-\d.]+<\/vec3>\s*<bool>[tf]<\/bool>\s*<int>-?\d+<\/int>\s*<bool>[tf]<\/bool>\s*(?:<string>([^<]*)<\/string>)?/.exec(s)
      return m && { cls: m[1], x: Number(m[3]), y: Number(m[4]), label: m[5] ?? '' }
    })
    .filter(Boolean)
}
const secondExitOffsets = {}
for (const dir of ['n', 's', 'e', 'w']) {
  const seen = new Set()
  for (const theme of ['cave_light', 'cave_dark', 'prison']) {
    const rel = `prefabs/__levels/theme_${theme}/__randomcave_second_exit_${dir}.pfb`
    if (!exists(rel)) continue
    const scripts = scriptsOf(rel)
    const reveal = scripts.find((s) => s.cls === 'ScriptLink' && s.label === 'show_secondary_exit')
    // the arrival spot next to the door: where the waypoint arrow goes
    const door = scripts.find((s) => s.cls === 'LevelStart')
    if (!reveal || !door) continue
    const o = { reveal: [reveal.x, reveal.y], door: [door.x, door.y] }
    seen.add(JSON.stringify(o))
    secondExitOffsets[dir] ??= o
  }
  if (seen.size > 1) console.warn(`warning: second exit ${dir} differs between themes; using cave_light`)
}

// --- NPC wrapper pieces and GUI files the generator references ---------------
const npcFiles = fs
  .readdirSync(path.join(assets, 'actors', 'npcs'), { withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => `actors/npcs/${e.name}`)
const guiFiles = walk('gui').filter((f) => f.endsWith('.gui'))
const questIncludes = walk('scripts/Quests').filter((f) => f.endsWith('.inc'))

// --- shops (tweak/shop/shops.sval includes) ---------------------------------
const shops = {}
for (const inc of [...read('tweak/shop/shops.sval').matchAll(/%include "([^"]+)"/g)].map((m) => m[1])) {
  if (!exists(inc)) continue
  for (const block of read(inc).split(/<dict>\s*<string name="id">/).slice(1)) {
    const id = block.slice(0, block.indexOf('<'))
    const loot = [...((/<array name="loot">([\s\S]*?)<\/array>/.exec(block)?.[1]) ?? '').matchAll(/<string>([^<]+)<\/string>/g)].map(
      (m) => m[1]
    )
    const items = [...block.matchAll(/%block item (\S+)/g)].map((m) => m[1])
    shops[id] = { loot: [...new Set(loot)], items }
  }
}

// --- regions (tweak/regions.sval) --------------------------------------------
const regions = {}
const regionText = read('tweak/regions.sval')
for (const m of regionText.matchAll(/^\s*%block location (\S+) "([^"]*)" "([^"]*)" (\d+) (\d+)(?: (\w+))?/gm)) {
  regions[m[1]] = { name: m[2], music: Number(m[4]), tier: m[6] ?? null }
}
for (const m of regionText.matchAll(/<dict>\s*<string name="id">([^<]+)<\/string>\s*<string name="name">([^<]+)<\/string>\s*<int name="music">(\d+)<\/int>/g)) {
  regions[m[1]] ??= { name: m[2], music: Number(m[3]), tier: null }
}

// --- emit ----------------------------------------------------------------------
const list = (xs) => (xs.length === 0 ? '[]' : `[\n${xs.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n]`)
const obj = (o) =>
  `{\n${Object.keys(o)
    .sort()
    .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(o[k])}`)
    .join(',\n')}\n}`
const body =
  '// GENERATED by scripts/scan-hw2-assets.mjs from a Hammerwatch 2 install\n' +
  `// (${path.basename(assets)}). Do not edit by hand — rerun the script.\n` +
  '// Every asset path the generator emits must appear here (tests enforce it).\n\n' +
  `export const HW2_ASSETS_SOURCE = ${JSON.stringify(path.basename(assets))}\n\n` +
  `export const HW2_UNITS: readonly string[] = ${list(sorted(units))}\n\n` +
  `export const HW2_LIGHTS: readonly string[] = ${list(sorted(lights))}\n\n` +
  `export const HW2_TILESET_SIZES: Readonly<Record<string, number>> = ${obj(tilesets)}\n\n` +
  `export const HW2_ENVIRONMENTS: readonly string[] = ${list(sorted(envs))}\n\n` +
  `export const HW2_PREFABS: readonly string[] = ${list(sorted(prefabs))}\n\n` +
  '/** Enemy races from actors/enemies.sval: scheme types present, unit paths, the tier of most units. */\n' +
  `export const HW2_ENEMY_RACES: Readonly<Record<string, { tier: string | null; types: string[]; units: string[] }>> = ${obj(raceOut)}\n\n` +
  '/** Random-cave room callers per theme and size, with how many rooms each picks from. */\n' +
  `export const HW2_RANDOM_ROOMS: Readonly<Record<string, Record<string, { caller: string; rooms: number; list: string[] }>>> = ${obj(randomRooms)}\n\n` +
  '/** Per random room: its hidden deeper exits (`___randomcave_second_exit_<dir>.pfb` origins, room-relative). */\n' +
  `export const HW2_ROOM_EXITS: Readonly<Record<string, Array<{ dir: string; x: number; y: number }>>> = ${obj(roomExits)}\n\n` +
  '/** Per random room: its quest spots (`prefabs/loot/quest.pfb` origins, room-relative), clear of its treasure where it can be. */\n' +
  '/** Per room: where packs can stand, and how far round that point (0: exactly there). */\n' +
  `export const HW2_ROOM_PACKS: Readonly<Record<string, Array<{ x: number; y: number; reach: number }>>> = ${obj(roomPacks)}\n\n` +
  `export const HW2_ROOM_QUEST_SPOTS: Readonly<Record<string, Array<{ x: number; y: number }>>> = ${obj(roomQuestSpots)}\n\n` +
  '/** Inside a second exit, relative to its origin: the `show_secondary_exit` link and the door (its LevelStart). */\n' +
  `export const HW2_SECOND_EXIT_OFFSETS: Readonly<Record<string, { reveal: [number, number]; door: [number, number] }>> = ${obj(secondExitOffsets)}\n\n` +
  '/** Files directly under actors/npcs (body textures, the _npc_*.inc wrappers). */\n' +
  `export const HW2_NPC_FILES: readonly string[] = ${list(sorted(npcFiles))}\n\n` +
  `export const HW2_GUI_FILES: readonly string[] = ${list(sorted(guiFiles))}\n\n` +
  `export const HW2_QUEST_INCLUDES: readonly string[] = ${list(sorted(questIncludes))}\n\n` +
  '/** Shops from tweak/shop/shops.sval: stock loot tables and fixed items. */\n' +
  `export const HW2_SHOPS: Readonly<Record<string, { loot: string[]; items: string[] }>> = ${obj(shops)}\n\n` +
  '/** Regions from tweak/regions.sval (DefaultRegion ids): music id and optional tier. */\n' +
  `export const HW2_REGIONS: Readonly<Record<string, { name: string; music: number; tier: string | null }>> = ${obj(regions)}\n`

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : ''
  if (cur !== body) {
    console.error('hw2Assets.generated.ts is stale — run npm run scan')
    process.exit(1)
  }
  console.log('hw2Assets.generated.ts is current')
} else {
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, body)
  console.log(
    `wrote ${path.relative(process.cwd(), outFile)}: ${units.size} units, ${lights.length} lights, ` +
      `${Object.keys(tilesets).length} tilesets, ${envs.length} envs, ${prefabs.length} prefabs, ` +
      `${Object.keys(raceOut).length} races, ${Object.keys(shops).length} shops, ${Object.keys(regions).length} regions`
  )
}
