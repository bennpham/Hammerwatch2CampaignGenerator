import type { Rand } from '../core/rand'
import { tilesetSize } from '../catalog/assets'
import { Hw2Level, P } from '../hw2/model'
import { TileLayers } from '../hw2/tiles'
import type { BiomeDef } from '../outdoor/biomes'
import { coastPiece, coastUnits, fenceRuns } from '../outdoor/coast'
import type { CoastUnit } from '../outdoor/coast'
import { WorldGrid } from '../outdoor/grid'
import type { Tile } from '../outdoor/grid'
import { buildIsland, maskAt } from '../outdoor/island'
import type { IslandMask } from '../outdoor/island'
import { OUTCROP_H, OUTCROP_W, inOutcrop, outcropAt } from '../outdoor/outcrop'
import type { Outcrop } from '../outdoor/outcrop'
import { ValueNoise } from '../outdoor/noise'
import { carveTrails } from '../outdoor/paths'
import { BY_THE_WAY, OPEN_SIZES, onStrip, openCrops, openHint, openKinds, openPacks, paintStubs, placeCrags } from '../outdoor/open'
import { pick, scatterProps } from '../outdoor/scatter'
import { placeSites } from '../outdoor/sites'
import type { Site, Sites } from '../outdoor/sites'
import type { Tier } from '../catalog/themes'
import type { ZoneSize } from '../config/parameters'
import type { ExitTarget } from './caveFloor'
import { MAX_FRONTS, addFront, spreadFronts } from './war'
import type { WarSpec } from './war'
import { MAIN_PACKS_MS, MIX_RADIUS, addMixAreas, mixAreas } from './mixed'
import type { MixSpec } from './mixed'
import { FLAG_RUN, addFinishQuest, addFirstQuestStart, addGuidance, addLight, addSearch, px } from './common'

/**
 * A compact outdoor zone (outdoor-levels.md, Our build): raised land rimmed
 * with cliffs over the biome's low ground, one trail from the arrival at the
 * south end to the exit at the north end, scatter, and a few enemy packs on
 * the way.
 *
 * - Arrival: a `neck` (a road in from the map's south edge), a `beach` (sand
 *   running into the sea, no cliff, for the shipwreck start), or a `cave`
 *   (the mouth of a rock outcrop, for arrivals from below).
 * - Exit: a `neck` off the north edge, or a `cave` mouth in an outcrop.
 * - Optionally: the arrival's cave mouth leads back (`back`), the exit's cave
 *   mouth is also an arrival from below (`exitStartId`), Run flags are set on
 *   entry, the first main quest starts here, and wreckage lies on the beach.
 *
 * - Bigger sizes (`ZONE_SIZES`) add land, bends and packs, a wider main
 *   trail, a forward marker that shows from anywhere, and sites off side
 *   trails (`outdoor/sites.ts`). `small` is the original zone, draw for draw.
 *
 * - An `open` zone (`outdoor/open.ts`) has no trail: wide land, the way down
 *   somewhere on its far side, and a marker only once it is found or the
 *   search takes long. Cave to cave only.
 *
 * All randomness comes from `rand`. Bounded: at most `MAX_ATTEMPTS` masks are
 * drawn; a zone whose exit can't be reached from its arrival is thrown away.
 * Returns null when every attempt fails.
 */

/** StartIDs of an act's outdoor zone: arriving from the town (or the arena above), and coming back up from the act's first floor */
export const ZONE_FROM_ABOVE = 'zone_arrival'
export const ZONE_FROM_BELOW = 'zone_from_below'

export type ZoneArrival = 'neck' | 'beach' | 'cave'
export type ZoneExit = 'neck' | 'cave'

export interface OutdoorZoneSpec {
  biome: BiomeDef
  arrival: ZoneArrival
  exit: ZoneExit
  /** where the exit leads; `resetLevel` enters it fresh (going down) */
  target: ExitTarget & { resetLevel?: boolean }
  /** a `cave` arrival's mouth leads back here (the way up) */
  back?: ExitTarget
  /** a `cave` exit's mouth is also an arrival, with this StartID (coming back up) */
  exitStartId?: string
  /** Run flags set on every entry */
  setFlags?: readonly string[]
  /** quests finished on entry if they aren't yet: the town quest on act 1's way in, for a party that walked past the giver */
  finishQuests?: readonly string[]
  /** the first main quest, started here (a campaign's start level) */
  firstQuest?: string
  /** a beached rowboat and flotsam by a `beach` arrival (the shipwreck start) */
  wreck?: boolean
  /** a pool ringed with grass and palms, off the trail (the desert start) */
  oasis?: boolean
  /** StartID of the arrival point */
  arrivalStartId: string
  /** also a default (StartID-less) LevelStart there: a campaign's start level needs one */
  defaultStart?: boolean
  /** ≤ 30 characters */
  title: string
  /** ≤ 50 characters */
  text: string
  /** `actors/enemies.sval` race for the packs */
  race: string
  /** enemy packs along the trail */
  packs: number
  /** `EnemyPlacement` type: `few`, `some`, … */
  packType?: string
  /** total war: packs become fronts */
  war?: WarSpec
  /** mixed enemies: other races among the packs */
  mix?: MixSpec
  /** scatter density, 0–100 */
  density?: number
  /** default `small` */
  size?: ZoneSize
  /** open land to search instead of a trail; `foundFlag` is set for the run once the way down is known. Only from a cave to a cave */
  open?: { foundFlag: string }
  /** tier of the sites' chests; default apprentice */
  tier?: Tier
}

interface ZoneSizeDef {
  width: number
  height: number
  /** bends of the main trail, and how far to the side they swing (tiles, min and max) */
  bends: number
  swing: readonly [number, number]
  /** factor on the spec's packs along the trail */
  packs: number
  /** sites wanted, and the fewest that will do */
  sites: readonly [number, number]
  /** land always kept round the centre */
  core: number
}

/** The sizes (outdoor-levels.md, Zone sizes): about 1×, 2× and 3× the ground. */
export const ZONE_SIZES: Readonly<Record<ZoneSize, ZoneSizeDef>> = {
  small: { width: 60, height: 84, bends: 2, swing: [6, 13], packs: 1, sites: [0, 0], core: 10 },
  medium: { width: 88, height: 116, bends: 3, swing: [9, 20], packs: 1.5, sites: [3, 2], core: 18 },
  large: { width: 116, height: 148, bends: 4, swing: [12, 30], packs: 2.25, sites: [6, 4], core: 26 }
}

export interface OutdoorZone {
  level: Hw2Level
  /** masks drawn before one worked */
  attempts: number
  width: number
  height: number
  /** the sites off the main trail, in the order they were placed; none in a small zone */
  sites: Site[]
  /** the finished grid, for the tests */
  grid: WorldGrid
  arrival: Tile
  exit: Tile
}

const MAX_ATTEMPTS = 8
const MARGIN = 5
/** a neck is 2*NECK+1 tiles wide */
const NECK = 3
/** tiles of land round an outcrop, every way (more to the south) */
const CROP_LAND = 5
/** rows between the arrival outcrop and the south margin */
const CROP_SOUTH = 10
/** rows of beach (no cliff) at the south end, for a beach arrival */
const BEACH_ROWS = 16
/** a beach's fence stands on this water row: 1, the first (O4: three rows out felt like walking on water) */
const BEACH_WADE = 1
/** share of low cells (three rows out and beyond) that get a `lowScatter` prop */
const LOW_SCATTER_SHARE = 0.08
/** tiles of a second ground's fringe */
const EDGE = 1
/** tiles painted past the grid on every side, so the screen never shows the void */
const PAD = 8

export function buildOutdoorZone(rand: Rand, spec: OutdoorZoneSpec): OutdoorZone | null {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const built = tryZone(rand, spec)
    const { width, height } = (spec.open !== undefined ? OPEN_SIZES : ZONE_SIZES)[spec.size ?? 'small']
    if (built !== null) return { ...built, attempts: attempt, width, height }
  }
  return null
}

function tryZone(rand: Rand, spec: OutdoorZoneSpec): Omit<OutdoorZone, 'attempts' | 'width' | 'height'> | null {
  const open = spec.open === undefined ? null : OPEN_SIZES[spec.size ?? 'small']
  if (open !== null && (spec.arrival !== 'cave' || spec.exit !== 'cave')) throw new Error('an open zone runs from a cave mouth to a cave mouth')
  const road = ZONE_SIZES[spec.size ?? 'small']
  const size = open ?? road
  const big = size.sites[0] > 0
  const W = size.width
  const H = size.height
  const cx = Math.floor(W / 2)
  const cy = Math.floor(H / 2)
  const biome = spec.biome

  // --- what the zone's ends need ----------------------------------------------------------
  const openEnds = open === null ? null : openCrops(rand, W, H, MARGIN, CROP_SOUTH)
  const exitCrop: Outcrop | null = openEnds !== null ? openEnds.exit : spec.exit === 'cave' ? outcropAt(rand, cx, MARGIN + 3) : null
  const arrivalCrop: Outcrop | null = openEnds !== null ? openEnds.arrival : spec.arrival === 'cave' ? outcropAt(rand, cx, H - MARGIN - CROP_SOUTH - OUTCROP_H) : null
  const inCrop = (o: Outcrop | null, x: number, y: number) => o !== null && inOutcrop(o, x, y)
  // land round an outcrop: an ellipse, set south of it to leave room before the face
  // (hw2cg_62: a box of land hugging the rock left thin ledges in the sea)
  const inMargin = (x: number, y: number) => x >= MARGIN && y >= MARGIN && x < W - MARGIN && y < H - MARGIN
  const nearCrop = (o: Outcrop | null, x: number, y: number) =>
    o !== null &&
    inMargin(x, y) &&
    ((x - (o.x0 + o.x1) / 2) / (OUTCROP_W / 2 + CROP_LAND)) ** 2 + ((y - (o.y0 + o.y1) / 2 - 2) / (OUTCROP_H / 2 + CROP_LAND + 1)) ** 2 <= 1
  const neckCol = (x: number) => Math.abs(x - cx) <= NECK
  const northNeck = spec.exit === 'neck'
  const southNeck = spec.arrival === 'neck'
  const forced = (x: number, y: number): boolean =>
    (neckCol(x) && ((northNeck && y <= cy) || (southNeck && y >= cy))) ||
    nearCrop(exitCrop, x, y) ||
    nearCrop(arrivalCrop, x, y) ||
    // a strip joining each outcrop to the middle
    (openEnds !== null && inMargin(x, y) && [openEnds.exit, openEnds.arrival].some((o) => onStrip(o, W, H, x, y))) ||
    (openEnds === null && neckCol(x) && ((exitCrop !== null && y >= exitCrop.y1 && y <= cy) || (arrivalCrop !== null && y <= arrivalCrop.y0 && y >= cy)))

  const mask = buildIsland(rand, W, H, MARGIN, 45, { forced, core: size.core })
  if (mask === null) return null
  const isLand = (x: number, y: number) => maskAt(mask, x, y)
  const beachTop = H - MARGIN - BEACH_ROWS
  const isBeach = (y: number) => spec.arrival === 'beach' && y >= beachTop
  const rimmed = (_x: number, y: number) => !isBeach(y)

  // --- the grid ----------------------------------------------------------------------------
  const grid = new WorldGrid(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isLand(x, y)) continue
      grid.set(x, y, WorldGrid.LAND)
      if (rimmed(x, y) && coastPiece(isLand, x, y) !== 'inland') grid.set(x, y, WorldGrid.CLIFF)
    }
  }
  const crops = [exitCrop, arrivalCrop].filter((o): o is Outcrop => o !== null)
  for (const o of crops) {
    for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) if (inCrop(o, x, y)) grid.set(x, y, WorldGrid.HIGH)
    // the south face hangs two rows over the ground below it
    for (let y = o.y1 + 1; y <= o.y1 + 2; y++) for (let x = o.x0; x <= o.x1; x++) grid.set(x, y, WorldGrid.CLIFF)
  }

  // --- cliff pieces, and the cave mouths in the outcrops' south faces -------------------
  const pieces: CoastUnit[] = coastUnits(biome.cliffs, W, H, isLand, rimmed)
  const doors: Array<{ piece: CoastUnit; crop: Outcrop }> = []
  for (const o of crops) {
    const cropPieces = coastUnits(biome.cliffs, W, H, (x, y) => inCrop(o, x, y))
    const face = cropPieces.filter((p) => p.piece === 's_32')
    if (face.length === 0) return null
    const mid = px(openEnds === null ? cx : (o.x0 + o.x1 + 1) / 2)
    const door = face.reduce((best, p) => (Math.abs(p.x + 16 - mid) < Math.abs(best.x + 16 - mid) ? p : best))
    door.path = `doodads/cliffs/${biome.cliffs}/_exit_s.unit`
    door.piece = '_exit_s'
    doors.push({ piece: door, crop: o })
    pieces.push(...cropPieces)
  }
  const doorOf = (o: Outcrop | null) => doors.find((d) => d.crop === o)?.piece
  /** the tile in front of a cave mouth, where an arrival stands and the trail ends */
  const before = (door: CoastUnit): Tile => ({ x: door.x / 16 + 1, y: door.y / 16 + 1 })

  // --- the arrival and the exit ------------------------------------------------------------------
  let arrival: Tile
  if (spec.arrival === 'neck') arrival = { x: cx, y: H - 4 }
  else if (spec.arrival === 'cave') arrival = before(doorOf(arrivalCrop)!)
  else {
    let shore = cy
    while (shore + 1 < H && isLand(cx, shore + 1)) shore++
    arrival = { x: cx, y: shore - 3 }
  }
  const exit: Tile = spec.exit === 'neck' ? { x: cx, y: 1 } : before(doorOf(exitCrop)!)
  for (const t of [arrival, exit]) {
    if (!grid.walkable(t.x, t.y)) return null
    grid.markDisc(t, 2, WorldGrid.RESERVED)
  }
  const props: Array<{ path: string; x: number; y: number }> = []
  let packs: Tile[] | null
  let sites: Sites | null
  let oasis: Oasis | null = null
  if (open !== null) {
    // a clear way through, unpainted: nothing may grow across it
    if (!carveTrails(rand, grid, arrival, [exit], false)) return null
    const byTheWay = (t: Tile) => Math.hypot(t.x - exit.x, t.y - exit.y) <= BY_THE_WAY[1]
    sites = placeSites(rand, grid, biome, spec.tier ?? 'apprentice', [arrival, exit], open.sites[0], open.sites[1], { kinds: openKinds(rand, open.sites[0]), first: byTheWay, paint: false })
    if (sites === null) return null
    packs = openPacks(rand, grid, arrival, exit, sites.sites, Math.round(spec.packs * open.packs))
    if (packs === null) return null
    for (const p of packs) grid.markDisc(p, 2, WorldGrid.RESERVED)
    const crags = placeCrags(rand, grid, biome, open.crags)
    pieces.push(...crags.cliffs)
    crops.push(...crags.crops)
    paintStubs(grid, [arrival, exit, ...sites.sites.map((s) => s.entrance)])
  } else {
    // the trail winds through its bends, one to each side in turn
    const side = rand.nextFloat() < 0.5 ? -1 : 1
    const stops: Tile[] = [arrival]
    for (let k = 1; k <= road.bends; k++) {
      const s = k % 2 === 1 ? side : -side
      const bend = nearestWalkable(grid, {
        x: cx + s * rand.iRand(road.swing[0], road.swing[1]),
        y: Math.round(arrival.y + ((exit.y - arrival.y) * k) / (road.bends + 1))
      })
      if (bend === null) return null
      stops.push(bend)
    }
    stops.push(exit)
    for (let i = 0; i + 1 < stops.length; i++) if (!carveTrails(rand, grid, stops[i], [stops[i + 1]], true)) return null

    // the way forward is the widest trail, so a side trail never passes for it
    if (big) widenTrail(grid)

    // enemy packs: beside the trail, spread along it
    packs = placePacks(rand, grid, arrival, Math.round(spec.packs * size.packs))
    if (packs === null) return null
    for (const p of packs) grid.markDisc(p, 2, WorldGrid.RESERVED)

    if (spec.wreck === true && !placeWreck(rand, grid, arrival, props)) return null
    oasis = spec.oasis === true ? placeOasis(rand, grid, props) : null
    if (spec.oasis === true && oasis === null) return null
    sites = big ? placeSites(rand, grid, biome, spec.tier ?? 'apprentice', [arrival, exit], size.sites[0], size.sites[1]) : null
    if (big && sites === null) return null
  }
  if (sites !== null) {
    pieces.push(...sites.cliffs)
    props.push(...sites.props)
  }
  scatterProps(rand, grid, biome, spec.density ?? 60, (path, x, y) => props.push({ path, x, y }))
  for (const o of crops) props.push(...cropTop(rand, biome, (x, y) => inCrop(o, x, y), o))
  const reached = grid.reach(arrival)
  for (const t of [exit, ...(sites?.sites ?? []).map((s) => s.goal)]) if (reached[t.y * W + t.x] !== 1) return null

  // --- build the level -------------------------------------------------------------------------
  const lvl = new Hw2Level(biome.env)
  lvl.gameMode = { cls: 'WorldGameMode', defaultRegion: biome.region }
  lvl.tileCells = paintTiles(rand, spec, mask, grid, isBeach, oasis).cells()

  for (const p of pieces) lvl.addUnit(p.path, p.x, p.y)
  for (const f of fences(mask, W, H, cx, isBeach, northNeck, southNeck)) lvl.addSolidRect(f.x, f.y, f.w, f.h)
  // water blocks nothing: fence the pool past its first row, as the beach (O4)
  if (oasis !== null) {
    const deep = (x: number, y: number) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => oasis.pool.has((y + dy) * W + x + dx))
    for (const f of fenceRuns(W, H, deep)) lvl.addSolidRect(f.x, f.y, f.w, f.h)
  }
  for (const p of props) lvl.addUnit(p.path, Math.round(p.x * 16), Math.round(p.y * 16))
  for (const p of lowProps(rand, spec, mask, isBeach)) lvl.addUnit(p.path, p.x, p.y)

  // arrival
  const at = { x: px(arrival.x) + 8, y: px(arrival.y) + 8 }
  if (spec.defaultStart === true) lvl.addScript('LevelStart', at.x, at.y, [], { label: 'new game' })
  lvl.addScript('LevelStart', at.x, at.y, [P.str('StartID', spec.arrivalStartId)], { label: spec.arrivalStartId })
  if (spec.back !== undefined && arrivalCrop !== null) {
    const door = doorOf(arrivalCrop)!
    const sensor = lvl.addCircleSensor(door.x + 16, door.y - 12, 12)
    lvl.addScript(
      'AllPlayersLevelExit',
      door.x + 64,
      door.y + 32,
      [P.ids('Areas', [sensor.id]), P.str('Level', spec.back.level), P.str('StartID', spec.back.startId), P.float('TimeTravelHours', 0)],
      { label: 'back' }
    )
  }
  if (spec.exitStartId !== undefined && exitCrop !== null) {
    lvl.addScript('LevelStart', px(exit.x) + 8, px(exit.y) + 8, [P.str('StartID', spec.exitStartId)], { label: spec.exitStartId })
  }

  // exit
  let way: { x: number; y: number }
  let area: number
  if (spec.exit === 'neck') {
    way = { x: px(cx) + 8, y: px(1) + 8 }
    area = lvl.addRectSensor(way.x, way.y, px(2 * NECK + 1), px(3)).id
  } else {
    const door = doorOf(exitCrop)!
    way = { x: door.x + 16, y: door.y - 12 }
    area = lvl.addCircleSensor(way.x, way.y, 12).id
  }
  lvl.addScript(
    'AllPlayersLevelExit',
    way.x + 48,
    way.y + 32,
    [
      P.ids('Areas', [area]),
      P.str('Level', spec.target.level),
      P.str('StartID', spec.target.startId),
      P.float('TimeTravelHours', 0),
      ...(spec.target.resetLevel === true ? [P.bool('ResetLevel', true)] : [])
    ],
    { label: 'onward' }
  )

  const reveal = { x: px(cx), y: px(cy), radius: px(Math.max(W, H)) }
  const guideAt = { x: at.x - 160, y: at.y }
  const { entered } =
    open === null
      ? addGuidance(lvl, { title: spec.title, text: spec.text, reveal, forward: way, forwardFromAnywhere: big }, guideAt)
      : addSearch(
          lvl,
          { title: spec.title, text: spec.text, hint: openHint(arrival, exit, sites?.sites ?? []), late: 'The cave mouth is marked now.', after: open.search, reveal, forward: way, foundFlag: spec.open!.foundFlag },
          guideAt
        )

  let flagY = at.y + 48
  for (const flag of spec.setFlags ?? []) {
    lvl.link(entered, lvl.addScript('SetFlag', at.x - 128, flagY, [P.str('Flag', flag), P.int('State', FLAG_RUN)], { label: flag }))
    flagY += 48
  }
  for (const quest of spec.finishQuests ?? []) {
    lvl.link(entered, addFinishQuest(lvl, quest, { x: at.x - 128, y: flagY }))
    flagY += 48
  }
  if (spec.firstQuest !== undefined) addFirstQuestStart(lvl, spec.firstQuest, { x: at.x - 224, y: at.y + 96 })

  // enemies: `_autostart` comes from level_setup.pfb, which we don't place, so start them here (as the start road does)
  const placed = packs.map((p) => lvl.addScript('EnemyPlacement', px(p.x) + 8, px(p.y) + 8, [P.int('Spread', 24), P.str('Type', spec.packType ?? 'few')], { label: 'pack' }))
  // a spot that two packs share is crowded enough
  const single = packs.filter((p) => packs.filter((q) => q.x === p.x && q.y === p.y).length === 1)
  const fronts = spec.war !== undefined ? spreadFronts(single, MAX_FRONTS) : []
  for (const p of fronts) addFront(lvl, { x: px(p.x) + 8, y: px(p.y) + 8 }, spec.war!)
  for (const s of sites?.sites ?? []) {
    lvl.addScript('EnemyPlacement', px(s.pack.x) + 8, px(s.pack.y) + 8, [P.int('Spread', 24), P.str('Type', s.kind === 'camp' ? 'several' : 'few')], { label: `pack: ${s.kind}` })
  }
  const place = lvl.addScript('PlaceEnemies', px(cx), px(cy), [P.int('Radius', 9999), P.str('Race', spec.race)])
  const onStart = lvl.addScript('ScriptLink', px(cx) + 32, px(cy), [], { executeOnStart: true, triggerTimes: 1, label: 'place enemies' })
  const spots = [...packs, ...(sites?.sites ?? []).map((s) => s.pack)].map((p) => ({ x: px(p.x) + 8, y: px(p.y) + 8, radius: MIX_RADIUS }))
  const areas = spec.mix === undefined ? [] : mixAreas(spec.mix, spots, [])
  lvl.link(onStart, place, areas.length > 0 ? 500 + MAIN_PACKS_MS : 500)
  addMixAreas(lvl, onStart, 500, areas, fronts.map((p) => placed[packs.indexOf(p)]))

  // a dark biome lights its way
  if (biome.env.includes('night')) {
    for (const t of [arrival, exit, ...packs, ...(sites?.sites ?? []).map((s) => s.goal)]) addLight(lvl, px(t.x) + 8, px(t.y) + 8, [0.55, 0.5, 0.4, 0], 220)
  }
  return { level: lvl, sites: sites?.sites ?? [], grid, arrival, exit }
}

/** The main trail, one tile wider to the left and below. */
function widenTrail(grid: WorldGrid): void {
  const on: Tile[] = []
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) if (grid.has(x, y, WorldGrid.PATH)) on.push({ x, y })
  for (const t of on) for (const [x, y] of [[t.x - 1, t.y], [t.x, t.y + 1]]) if (grid.walkable(x, y)) grid.set(x, y, WorldGrid.PATH | WorldGrid.TRAIL)
}

/**
 * The oasis's pieces. HW2's desert (aridara) has no water; these are the stock
 * coasts' (outdoor-levels.md, The stock coasts' palette): clear water over the
 * sand, light foam on its first row, the water step sound, a ring of
 * `grass_1_sparse` (which draws over the desert grounds; `grass_1_default`
 * would draw under them), palms and reeds.
 */
const OASIS = {
  water: 'tilesets/water_clear.tileset',
  foam: 'tilesets/_splash_less_32.tileset',
  step: 'tilesets/_____step_water_dummy.tileset',
  grass: 'tilesets/grass_1_sparse.tileset',
  palm: 'doodads/terrain/tree_palm.unit',
  cover: ['doodads/terrain/grass_reed.unit', 'doodads/terrain/grass_1_thin.unit', 'doodads/terrain/bush_trimmed.unit']
} as const

interface Oasis {
  /** row-major grid indices */
  pool: Set<number>
  /** the grass round the pool */
  ring: Set<number>
}

/**
 * The oasis: an elliptical pool on free ground well off the trail, a grass
 * ring two tiles wide round it, palms on the ring's outer row and reeds on
 * its inner one. The pool is `SOLID` and the ring `RESERVED`, so the
 * scatter leaves them be. Null when no spot has room (every free tile is
 * tried once: bounded).
 */
function placeOasis(rand: Rand, grid: WorldGrid, props: Array<{ path: string; x: number; y: number }>): Oasis | null {
  const { width: W, height: H } = grid
  const rx = 3 + rand.nextFloat() * 1.5
  const ry = 2.2 + rand.nextFloat()
  const inPool = (c: Tile, x: number, y: number) => ((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2 <= 1
  // the pool and its ring, and a tile more, all on free ground
  const reach = { x: Math.ceil(rx) + 3, y: Math.ceil(ry) + 3 }
  const fits: Tile[] = []
  for (let y = reach.y; y < H - reach.y; y++) {
    for (let x = reach.x; x < W - reach.x; x++) {
      let ok = true
      for (let dy = -reach.y; dy <= reach.y && ok; dy++) for (let dx = -reach.x; dx <= reach.x && ok; dx++) if (!grid.free(x + dx, y + dy)) ok = false
      if (ok) fits.push({ x, y })
    }
  }
  if (fits.length === 0) return null
  const c = fits[rand.iRand(0, fits.length)]
  const pool = new Set<number>()
  const ring = new Set<number>()
  const ringRow = new Map<number, number>()
  for (let y = c.y - reach.y; y <= c.y + reach.y; y++) {
    for (let x = c.x - reach.x; x <= c.x + reach.x; x++) {
      if (inPool(c, x, y)) {
        pool.add(y * W + x)
        continue
      }
      // rows out from the pool, by the widest ellipse that still holds the tile
      for (let k = 1; k <= 2; k++) {
        if (((x - c.x) / (rx + k)) ** 2 + ((y - c.y) / (ry + k)) ** 2 <= 1) {
          ring.add(y * W + x)
          ringRow.set(y * W + x, k)
          break
        }
      }
    }
  }
  for (const i of pool) grid.set(i % W, Math.floor(i / W), WorldGrid.SOLID)
  const outer = [...ring].filter((i) => ringRow.get(i) === 2)
  const inner = [...ring].filter((i) => ringRow.get(i) === 1)
  const palms = rand.iRand(4, 8)
  for (let k = 0; k < palms && outer.length > 0; k++) {
    const [i] = outer.splice(rand.iRand(0, outer.length), 1)
    const t = { x: i % W, y: Math.floor(i / W) }
    if (!grid.discAll(t, 1, (x, y) => grid.free(x, y))) continue
    props.push({ path: OASIS.palm, x: t.x + 0.5, y: t.y + 0.5 })
    grid.markDisc(t, 1, WorldGrid.SOLID)
  }
  const tufts = rand.iRand(5, 10)
  for (let k = 0; k < tufts && inner.length > 0; k++) {
    const [i] = inner.splice(rand.iRand(0, inner.length), 1)
    props.push({ path: OASIS.cover[rand.iRand(0, OASIS.cover.length)], x: (i % W) + rand.nextFloat(), y: Math.floor(i / W) + rand.nextFloat() })
  }
  for (const i of ring) if (grid.free(i % W, Math.floor(i / W))) grid.set(i % W, Math.floor(i / W), WorldGrid.RESERVED)
  return { pool, ring }
}

const BOAT = 'doodads/generic/boat.unit'
const FLOTSAM = [
  'doodads/generic/containers/barrel_wood.unit',
  'doodads/generic/containers/crate_wood_16x16.unit',
  'doodads/terrain/plank_burried.unit',
  'doodads/terrain/plank_burried_small.unit'
]

/** The boat's footprint in tiles round its anchor: its collision boxes span x -38…71, y -40…30 px. */
const BOAT_FOOT = { x0: -3, x1: 4, y0: -3, y1: 1 }

/**
 * The shipwreck: a rowboat beached beside the arrival, on free sand, and
 * flotsam strewn round it, all off the trail. Searches rows and columns
 * outward from beside the arrival (bounded). False when the beach has no room.
 */
function placeWreck(rand: Rand, grid: WorldGrid, arrival: Tile, props: Array<{ path: string; x: number; y: number }>): boolean {
  const side = rand.nextFloat() < 0.5 ? -1 : 1
  const fits = (t: Tile) => {
    for (let y = t.y + BOAT_FOOT.y0; y <= t.y + BOAT_FOOT.y1; y++) for (let x = t.x + BOAT_FOOT.x0; x <= t.x + BOAT_FOOT.x1; x++) if (!grid.free(x, y)) return false
    return true
  }
  let boat: Tile | null = null
  for (let dy = 0; dy <= 8 && boat === null; dy++) {
    for (let dx = 0; dx <= 12 && boat === null; dx++) {
      for (const s of [side, -side]) {
        const t = { x: arrival.x + s * (6 + dx), y: arrival.y - dy }
        if (boat === null && fits(t)) boat = t
      }
    }
  }
  if (boat === null) return false
  props.push({ path: BOAT, x: boat.x, y: boat.y })
  for (let y = boat.y + BOAT_FOOT.y0; y <= boat.y + BOAT_FOOT.y1; y++) for (let x = boat.x + BOAT_FOOT.x0; x <= boat.x + BOAT_FOOT.x1; x++) grid.set(x, y, WorldGrid.SOLID)
  for (let k = 0; k < 24 && props.length < 8; k++) {
    const t = { x: arrival.x + rand.iRand(-8, 9), y: arrival.y + rand.iRand(-6, 4) }
    if (!grid.discAll(t, 1, (x, y) => grid.free(x, y))) continue
    props.push({ path: FLOTSAM[rand.iRand(0, FLOTSAM.length)], x: t.x + 0.5, y: t.y + 0.5 })
    grid.markDisc(t, 1, WorldGrid.SOLID)
  }
  return true
}

/** The walkable tile nearest `t` (rings outward, bounded by the grid), or null. */
function nearestWalkable(grid: WorldGrid, t: Tile): Tile | null {
  const max = Math.max(grid.width, grid.height)
  for (let r = 0; r < max; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const x = t.x + dx
        const y = t.y + dy
        if (grid.free(x, y) && grid.discAll({ x, y }, 1, (a, b) => grid.walkable(a, b))) return { x, y }
      }
    }
  }
  return null
}

/**
 * A few of the biome's clumps on an outcrop's top, off its rim, so it reads
 * as a crag and not a flat slab. Out of reach, so they block nothing.
 */
function cropTop(rand: Rand, biome: BiomeDef, inCrop: (x: number, y: number) => boolean, o: Outcrop): Array<{ path: string; x: number; y: number }> {
  if (biome.clumps.length === 0) return []
  const spots: Tile[] = []
  // the bottom row carries the face's lip
  for (let y = o.y0; y < o.y1; y++) {
    for (let x = o.x0; x <= o.x1; x++) {
      let inner = true
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inCrop(x + dx, y + dy)) inner = false
      if (inner) spots.push({ x, y })
    }
  }
  const out: Array<{ path: string; x: number; y: number }> = []
  const want = Math.min(spots.length, rand.iRand(2, 5))
  for (let k = 0; k < want; k++) {
    const [t] = spots.splice(rand.iRand(0, spots.length), 1)
    out.push({ path: pick(rand, biome.clumps).path, x: t.x + 0.5, y: t.y + 0.5 })
  }
  return out
}

/**
 * `count` pack spots, each 4–7 tiles off the trail at an even share of the
 * way from the arrival to the exit. Null when one finds no free ground.
 */
function placePacks(rand: Rand, grid: WorldGrid, arrival: Tile, count: number): Tile[] | null {
  if (count <= 0) return []
  const { width, height } = grid
  // walking distance from the arrival, over the trail's corridor
  const dist = new Int32Array(width * height).fill(-1)
  const queue = [arrival.y * width + arrival.x]
  dist[queue[0]] = 0
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]
    const x = i % width
    const y = (i - x) / width
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1]
    ]) {
      if (!grid.has(nx, ny, WorldGrid.PATH) || !grid.walkable(nx, ny)) continue
      const j = ny * width + nx
      if (dist[j] !== -1) continue
      dist[j] = dist[i] + 1
      queue.push(j)
    }
  }
  const far = Math.max(...dist)
  const out: Tile[] = []
  for (let k = 1; k <= count; k++) {
    const want = Math.round((far * k) / (count + 1))
    const on = queue.find((i) => dist[i] === want)
    if (on === undefined) return null
    const base = { x: on % width, y: Math.floor(on / width) }
    let spot: Tile | null = null
    for (let tries = 0; tries < 40 && spot === null; tries++) {
      const angle = rand.nextFloat() * Math.PI * 2
      const r = 4 + rand.iRand(0, 4)
      const s = { x: Math.round(base.x + Math.cos(angle) * r), y: Math.round(base.y + Math.sin(angle) * r) }
      if (grid.discAll(s, 1, (x, y) => grid.free(x, y))) spot = s
    }
    if (spot === null) return null
    out.push(spot)
  }
  return out
}

function paintTiles(rand: Rand, spec: OutdoorZoneSpec, mask: IslandMask, grid: WorldGrid, isBeach: (y: number) => boolean, oasis: Oasis | null): TileLayers {
  const { width: W, height: H } = mask
  const biome = spec.biome
  const cx = Math.floor(W / 2)
  const tiles = new TileLayers(tilesetSize)
  const land: Array<[number, number]> = []
  const low: Array<[number, number]> = []
  const neckEnd = (x: number, y: number) =>
    Math.abs(x - cx) <= NECK && ((spec.exit === 'neck' && y < 0) || (spec.arrival === 'neck' && y >= H))
  for (let y = -PAD; y < H + PAD; y++) {
    for (let x = -PAD; x < W + PAD; x++) {
      const inside = x >= 0 && y >= 0 && x < W && y < H
      if ((inside && grid.has(x, y, WorldGrid.LAND)) || neckEnd(x, y)) land.push([x, y])
      else low.push([x, y])
    }
  }
  tiles.paint16(biome.ground, land, [1, 1, 1, 1])
  const free = (x: number, y: number) => grid.has(x, y, WorldGrid.LAND) && !grid.has(x, y, WorldGrid.TRAIL | WorldGrid.CLIFF)
  if (biome.ground2 !== undefined) {
    const noise = new ValueNoise(rand, W, H, 12, 2)
    const second = land.filter(([x, y]) => free(x, y) && noise.at(x, y) > 0.58)
    tiles.paint16(biome.ground2, second)
    // a sparse fringe round it softens its stepped edge, as the stock coasts do
    if (biome.ground2Edge !== undefined) {
      const inSecond = new Set(second.map(([x, y]) => y * W + x))
      const near = (x: number, y: number) => {
        for (let dy = -EDGE; dy <= EDGE; dy++) for (let dx = -EDGE; dx <= EDGE; dx++) if (inSecond.has((y + dy) * W + x + dx) && x + dx >= 0 && x + dx < W) return true
        return false
      }
      tiles.paint16(biome.ground2Edge, land.filter(([x, y]) => free(x, y) && !inSecond.has(y * W + x) && near(x, y)))
    }
  }
  for (const patch of biome.patches) {
    const noise = new ValueNoise(rand, W, H, 6, 2)
    tiles.paint16(patch, land.filter(([x, y]) => free(x, y) && noise.at(x, y) > 0.68))
  }
  const trail: Array<[number, number]> = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid.has(x, y, WorldGrid.TRAIL)) trail.push([x, y])
  // the trail runs on out of a neck
  for (const [x, y] of land) if (neckEnd(x, y) && Math.abs(x - cx) <= 1) trail.push([x, y])
  tiles.paint16(biome.trail, trail)
  tiles.paint16(biome.low, low)
  if (oasis !== null) {
    const cells = (set: Set<number>): Array<[number, number]> => [...set].map((i) => [i % W, Math.floor(i / W)])
    const pool = cells(oasis.pool)
    tiles.paint16(OASIS.grass, cells(oasis.ring))
    tiles.paint16(OASIS.water, pool)
    tiles.paint16(OASIS.step, pool)
    // foam on the first water row
    const shore = pool.filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !oasis.pool.has((y + dy) * W + x + dx)))
    tiles.paint16(OASIS.foam, shore)
  }
  if (biome.foam !== undefined) {
    const d = lowDistance(mask)
    tiles.paint16(
      biome.foam,
      low.filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H && isBeach(y) && d[y * W + x] === 1)
    )
  }
  return tiles
}

/** 8-neighbour distance from land for every low cell in the grid, up to 4; 0 on land, 5 beyond. */
function lowDistance(mask: IslandMask): Uint8Array {
  const { width: W, height: H } = mask
  const d = new Uint8Array(W * H).fill(5)
  for (let i = 0; i < d.length; i++) if (mask.land[i] === 1) d[i] = 0
  for (let step = 1; step <= 4; step++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (d[y * W + x] !== 5) continue
        let near = false
        for (let dy = -1; dy <= 1 && !near; dy++) {
          for (let dx = -1; dx <= 1 && !near; dx++) {
            const nx = x + dx
            const ny = y + dy
            if (nx >= 0 && ny >= 0 && nx < W && ny < H && d[ny * W + nx] === step - 1) near = true
          }
        }
        if (near) d[y * W + x] = step
      }
    }
  }
  return d
}

/**
 * The biome's `lowScatter` over the low ground, from the third row out (a
 * south cliff face hangs over the first two) to the grid's edge.
 */
function lowProps(rand: Rand, spec: OutdoorZoneSpec, mask: IslandMask, isBeach: (y: number) => boolean): Array<{ path: string; x: number; y: number }> {
  const entries = spec.biome.lowScatter
  if (entries === undefined || entries.length === 0) return []
  const { width: W, height: H } = mask
  const d = lowDistance(mask)
  const out: Array<{ path: string; x: number; y: number }> = []
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (d[y * W + x] < 3 || isBeach(y) || rand.nextFloat() >= LOW_SCATTER_SHARE) continue
      const e = pick(rand, entries)
      out.push({ path: e.path, x: x * 16 + 8, y: y * 16 + 8 })
    }
  }
  return out
}

/**
 * The fence: on the first low row round the cliffs, `BEACH_WADE` tiles out
 * along a beach (closed off where the beach meets the cliffs), and across
 * the far end of each neck.
 */
function fences(mask: IslandMask, W: number, H: number, cx: number, isBeach: (y: number) => boolean, northNeck: boolean, southNeck: boolean) {
  const d = lowDistance(mask)
  const beachTop = H - MARGIN - BEACH_ROWS
  const isFence = (x: number, y: number) => {
    const v = d[y * W + x]
    if (v === 0 || v === 5) return false
    if (!isBeach(y)) return v === 1 || (isBeach(y + 1) && y === beachTop - 1 && v <= BEACH_WADE)
    return v === BEACH_WADE
  }
  const out = fenceRuns(W, H, isFence)
  const across = { x: px(cx) + 8, w: px(2 * NECK + 7), h: 32 }
  if (northNeck) out.push({ ...across, y: -16 })
  if (southNeck) out.push({ ...across, y: px(H) + 16 })
  return out
}
