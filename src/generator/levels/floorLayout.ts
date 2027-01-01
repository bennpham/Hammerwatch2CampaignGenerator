import { Rand } from '../core/rand'
import { makeNoise } from '../catalog/arenas'
import type { Noise } from '../catalog/arenas'
import type { RoomSize } from '../catalog/randomCave'
import { TILE } from '../hw2/model'
import { px } from './common'
import type { Point } from './common'

/**
 * The ground plan of a built floor (`builtFloor.ts`): which 16-px tiles are
 * open, and what goes where. One algorithm for every look; its `LayoutShape`
 * makes it halls, caves, canals or a maze:
 *
 * - rooms sit on a coarse grid, one per cell, each around its cell's centre, so
 *   the straight way between two neighbours always meets both;
 * - a path of cells climbs from the arrival in the bottom row to the top row,
 *   more cells join until the floor is big enough, a spanning tree links them
 *   all, and `loops` adds ways round;
 * - the exit is the top-row room that is the most rooms away from the arrival;
 * - whatever a body two tiles wide can't walk to becomes wall, so no floor has
 *   a pinch, a nook or a shut-off part.
 *
 * Made when the campaign is planned (side quests need the floor's spots), from
 * a seed of its own. Pure.
 */

export interface LayoutShape {
  /** tiles per coarse cell */
  cell: readonly [width: number, height: number]
  /** coarse columns and rows, and how many of the cells hold a room */
  grid: Readonly<Record<RoomSize, readonly [cols: number, rows: number, rooms: number]>>
  /** a room's size in tiles; at most the cell less `GAP_W`, `GAP_H` */
  room: { readonly min: readonly [number, number]; readonly max: readonly [number, number] }
  /** width of a way between two rooms, in tiles (one more for a level one: the wall below hides its last rows) */
  way: readonly [number, number]
  /** chance of one more way between two neighbours that the tree left apart */
  loops: number
  /** chance that a way is as wide as the two rooms allow: they grow together into a hall */
  open: number
  /** clipped corners, in tiles */
  cut: number
  /** how uneven the walls are: 0 straight, 0.6 a cave */
  ragged: number
  /** chance of wall pillars in a room with space for them */
  pillars: number
}

export interface LayoutRoom {
  /** the middle of its cell, in tiles: always open */
  cx: number
  cy: number
  /** first and last open tile, before corners and ragged walls */
  x0: number
  y0: number
  x1: number
  y1: number
  w: number
  h: number
  role: 'arrival' | 'exit' | 'room'
  /** rooms between it and the arrival */
  depth: number
  /** how many ways lead here: 1 is a dead end */
  ways: number
}

export interface LayoutTile {
  x: number
  y: number
}

export type PackType = 'few' | 'several' | 'pack' | 'lots'

export interface FloorLayout {
  size: RoomSize
  width: number
  height: number
  rooms: LayoutRoom[]
  noise: Noise
  /** wall; everything outside is */
  solid: (x: number, y: number) => boolean
  /** on a way between two rooms, the part inside the rooms included */
  way: (x: number, y: number) => boolean
  /** wall line without a piece: behind a door, and a breakable wall */
  reserved: (x: number, y: number) => boolean
  /** the doors' art is four tiles wide: `x` its first tile, `y` the row of its doorway (two tiles) next to the room */
  arrivalDoor: LayoutTile
  exitDoor: LayoutTile
  /** closets behind a breakable wall tile, off the way */
  secrets: Array<{ wall: LayoutTile; treasure: Point }>
  /** in pixels, as are the rewards and the quest spots */
  packs: Array<Point & { type: PackType }>
  rewards: Point[]
  quests: Point[]
}

/** solid tiles left between two rooms of neighbouring cells: room for a wall and, above a room, its face */
export const GAP_W = 3
export const GAP_H = 5
/** around the whole floor: the doors' art and its walls */
const MARGIN = 7
/** rooms from the arrival to the exit, at least (the best of the tries if none gets there) */
const MIN_DEPTH: Readonly<Record<RoomSize, number>> = { small: 3, medium: 4, large: 5 }
const TRIES = 24
/** tiles between two spots */
const SPOT_GAP = 4

/** About what the game's random rooms of each size hold (level-building-assets.md), so the looks differ and the fight doesn't. */
const PACKS: Readonly<Record<RoomSize, readonly PackType[]>> = {
  small: ['few', 'several', 'few'],
  medium: ['several', 'few', 'few', 'several', 'few', 'pack'],
  large: ['several', 'few', 'few', 'several', 'few', 'pack', 'several', 'few']
}
const REWARDS: Readonly<Record<RoomSize, number>> = { small: 2, medium: 3, large: 5 }
const SECRETS: Readonly<Record<RoomSize, number>> = { small: 1, medium: 2, large: 2 }
const QUESTS = 4

interface Cell {
  col: number
  row: number
  links: Cell[]
  depth: number
}

/** The coarse cells and their links. */
function planCells(rand: Rand, shape: LayoutShape, size: RoomSize): { cells: Cell[]; start: Cell; exit: Cell } {
  const [cols, rows, count] = shape.grid[size]
  const grid: Array<Cell | null> = Array.from({ length: cols * rows }, () => null)
  const at = (col: number, row: number): Cell | null => (col < 0 || row < 0 || col >= cols || row >= rows ? null : grid[row * cols + col])
  const cells: Cell[] = []
  const add = (col: number, row: number): Cell => {
    const known = at(col, row)
    if (known !== null) return known
    const c: Cell = { col, row, links: [], depth: -1 }
    grid[row * cols + col] = c
    cells.push(c)
    return c
  }
  // up from the bottom row, sideways as often as not
  const start = add(rand.nextInt(cols), rows - 1)
  let col = start.col
  for (let row = rows - 1; row > 0; row--) {
    const to = rand.nextInt(cols)
    while (col !== to) {
      col += Math.sign(to - col)
      add(col, row)
    }
    add(col, row - 1)
  }
  const sides = (c: Cell): Array<[number, number]> => [[c.col + 1, c.row], [c.col - 1, c.row], [c.col, c.row + 1], [c.col, c.row - 1]]
  while (cells.length < Math.min(count, cols * rows)) {
    const free = cells.flatMap(sides).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && at(x, y) === null)
    add(...free[rand.nextInt(free.length)])
  }
  const near = (c: Cell): Cell[] => sides(c).map(([x, y]) => at(x, y)).filter((n): n is Cell => n !== null)
  const join = (a: Cell, b: Cell): void => {
    a.links.push(b)
    b.links.push(a)
  }
  // a spanning tree, depth first: long ways
  const done = new Set([start])
  const stack = [start]
  while (stack.length > 0) {
    const c = stack[stack.length - 1]
    const next = near(c).filter((n) => !done.has(n))
    if (next.length === 0) {
      stack.pop()
      continue
    }
    const n = next[rand.nextInt(next.length)]
    join(c, n)
    done.add(n)
    stack.push(n)
  }
  for (const c of cells) {
    for (const n of near(c)) if ((n.col > c.col || n.row > c.row) && !c.links.includes(n) && rand.nextFloat() < shape.loops) join(c, n)
  }
  start.depth = 0
  const queue = [start]
  for (const c of queue) {
    for (const n of c.links) {
      if (n.depth >= 0) continue
      n.depth = c.depth + 1
      queue.push(n)
    }
  }
  const exit = cells.filter((c) => c.row === 0).reduce((best, c) => (c.depth > best.depth ? c : best))
  return { cells, start, exit }
}

export function planFloorLayout(shape: LayoutShape, size: RoomSize, seed: number, secrets = true): FloorLayout {
  const rand = new Rand(seed)
  let plan = planCells(rand, shape, size)
  for (let t = 1; t < TRIES && plan.exit.depth < MIN_DEPTH[size]; t++) {
    const other = planCells(rand, shape, size)
    if (other.exit.depth > plan.exit.depth) plan = other
  }
  return carve(rand, shape, size, plan, secrets)
}

function carve(rand: Rand, shape: LayoutShape, size: RoomSize, plan: ReturnType<typeof planCells>, secrets: boolean): FloorLayout {
  const [cols, rows] = shape.grid[size]
  const [cw, ch] = shape.cell
  const width = cols * cw + 2 * MARGIN
  const height = rows * ch + 2 * MARGIN
  const noise = makeNoise(rand)
  const idx = (x: number, y: number): number => y * width + x
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height
  let open = new Uint8Array(width * height)
  const way = new Uint8Array(width * height)
  /** never walled again: the ways, the rooms' middles and the floor before the doors */
  const keep = new Uint8Array(width * height)
  const between = (lo: number, hi: number): number => (hi <= lo ? lo : lo + rand.nextInt(hi - lo + 1))

  // --- the rooms ---------------------------------------------------------------------------
  /** how far a room reaches from its cell's middle on every side: the widest way fits there */
  const core = Math.ceil((shape.way[1] + 1) / 2) + shape.cut
  const rooms = new Map<Cell, LayoutRoom>()
  for (const c of plan.cells) {
    const mid = { x: MARGIN + c.col * cw + Math.floor(cw / 2), y: MARGIN + c.row * ch + Math.floor(ch / 2) }
    /** first and last tile along one axis: within the cell less its gap, and around the middle */
    const span = (lo: number, hi: number, middle: number, cell: number, gap: number): [number, number] => {
      const len = Math.max(2 * core + 1, Math.min(cell - gap, between(lo, hi)))
      const from = middle - Math.floor((cell - gap) / 2)
      const first = between(Math.max(from, middle + core - len + 1), Math.min(middle - core, from + cell - gap - len))
      return [first, first + len - 1]
    }
    const [x0, x1] = span(shape.room.min[0], shape.room.max[0], mid.x, cw, GAP_W)
    const [y0, y1] = span(shape.room.min[1], shape.room.max[1], mid.y, ch, GAP_H)
    const role = c === plan.start ? 'arrival' : c === plan.exit ? 'exit' : 'room'
    const r: LayoutRoom = { cx: mid.x, cy: mid.y, x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, role, depth: c.depth, ways: c.links.length }
    rooms.set(c, r)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (Math.min(x - x0, x1 - x) + Math.min(y - y0, y1 - y) < shape.cut) continue
        if (shape.ragged > 0) {
          const u = Math.abs(x + 0.5 - (x0 + x1 + 1) / 2) / (r.w / 2 + 0.5)
          const v = Math.abs(y + 0.5 - (y0 + y1 + 1) / 2) / (r.h / 2 + 0.5)
          if (u ** 3 + v ** 3 > 1.1 - shape.ragged * noise(x / 3.5, y / 3.5)) continue
        }
        open[idx(x, y)] = 1
      }
    }
    for (let y = mid.y - 1; y <= mid.y + 1; y++) for (let x = mid.x - 1; x <= mid.x + 1; x++) open[idx(x, y)] = keep[idx(x, y)] = 1
  }

  // --- the ways ----------------------------------------------------------------------------
  const clear = (x0: number, y0: number, x1: number, y1: number): void => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) open[idx(x, y)] = way[idx(x, y)] = keep[idx(x, y)] = 1
    }
  }
  for (const [c, a] of rooms) {
    for (const n of c.links) {
      if (n.col < c.col || n.row < c.row) continue
      const b = rooms.get(n)!
      const level = n.row === c.row
      // the rows (or columns) both rooms have, less their corners
      const lo = (level ? Math.max(a.y0, b.y0) : Math.max(a.x0, b.x0)) + shape.cut
      const hi = (level ? Math.min(a.y1, b.y1) : Math.min(a.x1, b.x1)) - shape.cut
      const all = hi - lo + 1
      const wide = rand.nextFloat() < shape.open ? all : Math.min(all, between(shape.way[0], shape.way[1]) + (level ? 1 : 0))
      const first = between(lo, lo + all - wide)
      const last = first + wide - 1
      if (level) {
        clear(a.cx, first, b.cx, last)
        for (const r of [a, b]) clear(r.cx - 1, r.cy, r.cx + 1, first)
      } else {
        clear(first, a.cy, last, b.cy)
        for (const r of [a, b]) clear(r.cx, r.cy - 1, first, r.cy + 1)
      }
    }
  }
  if (shape.ragged > 0) {
    // uneven walls along the ways too
    const wider: number[] = []
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (open[idx(x, y)] === 1 || noise(x / 2.5 + 30, y / 2.5) < 0.5) continue
        if (way[idx(x - 1, y)] + way[idx(x + 1, y)] + way[idx(x, y - 1)] + way[idx(x, y + 1)] > 0) wider.push(idx(x, y))
      }
    }
    for (const i of wider) open[i] = 1
  }

  // --- the doors: in the arrival's south wall and the exit's north wall ---------------------
  const arrival = rooms.get(plan.start)!
  const exit = rooms.get(plan.exit)!
  const doorAt = (r: LayoutRoom): number => between(r.x0 + shape.cut, r.x1 - shape.cut - 3)
  const arrivalDoor = { x: doorAt(arrival), y: arrival.y1 + 1 }
  const exitDoor = { x: doorAt(exit), y: exit.y0 - 1 }
  for (const [door, inward, r] of [[arrivalDoor, -1, arrival], [exitDoor, 1, exit]] as const) {
    clear(Math.max(r.x0, door.x - 1), door.y + inward, Math.min(r.x1, door.x + 4), door.y + 4 * inward)
    clear(door.x + 1, door.y + inward, door.x + 2, r.cy)
    clear(door.x + 1, r.cy - 1, r.cx, r.cy + 1)
  }

  // --- pillars -----------------------------------------------------------------------------
  for (const r of rooms.values()) {
    if (rand.nextFloat() >= shape.pillars || r.w < 13 || r.h < 13) continue
    const fx = rand.nextInt(2) === 0 ? [0.25] : r.w >= 18 ? [0.12, 0.32] : [0.18]
    const fy = r.h >= 16 && rand.nextInt(2) === 0 ? [0.12, 0.4] : [0.22]
    for (const u of fx) {
      for (const v of fy) {
        const dx = 2 + Math.round(u * (r.w - 5))
        const dy = 2 + Math.round(v * (r.h - 5))
        for (const x of new Set([r.x0 + dx, r.x1 - dx - 1])) {
          for (const y of new Set([r.y0 + dy, r.y1 - dy - 1])) {
            let blocks = true
            for (let j = -2; j <= 3; j++) for (let i = -2; i <= 3; i++) if (open[idx(x + i, y + j)] === 0) blocks = false
            for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) if (keep[idx(x + i, y + j)] === 1) blocks = false
            if (blocks) for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) open[idx(x + i, y + j)] = 0
          }
        }
      }
    }
  }

  // --- tidy: no splinters, no slots, nothing a body two tiles wide can't reach ----------------
  const isOpen = (x: number, y: number): boolean => inside(x, y) && open[idx(x, y)] === 1
  if (shape.ragged > 0) {
    for (let pass = 0; pass < 3; pass++) {
      const next = open.slice()
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const h = Number(isOpen(x - 1, y)) + Number(isOpen(x + 1, y))
          const v = Number(isOpen(x, y - 1)) + Number(isOpen(x, y + 1))
          if (isOpen(x, y)) {
            if ((h === 0 || v === 0) && keep[idx(x, y)] === 0) next[idx(x, y)] = 0
          } else if (h === 2 || v === 2) next[idx(x, y)] = 1
        }
      }
      open = next
    }
  }
  const fits = (x: number, y: number): boolean => isOpen(x, y) && isOpen(x + 1, y) && isOpen(x, y + 1) && isOpen(x + 1, y + 1)
  const reached = new Uint8Array(width * height)
  const walked = new Uint8Array(width * height)
  const queue: Array<[number, number]> = [[arrival.cx, arrival.cy]]
  walked[idx(arrival.cx, arrival.cy)] = 1
  while (queue.length > 0) {
    const [x, y] = queue.pop()!
    reached[idx(x, y)] = reached[idx(x + 1, y)] = reached[idx(x, y + 1)] = reached[idx(x + 1, y + 1)] = 1
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (!fits(a, b) || walked[idx(a, b)] === 1) continue
      walked[idx(a, b)] = 1
      queue.push([a, b])
    }
  }
  open = reached

  // --- doorways: two tiles of floor in the wall line, and the row behind them without wall pieces
  const reserved = new Set<number>()
  for (const x of [1, 2]) {
    open[idx(arrivalDoor.x + x, arrivalDoor.y)] = open[idx(arrivalDoor.x + x, arrivalDoor.y + 1)] = 1
    open[idx(exitDoor.x + x, exitDoor.y)] = 1
  }
  for (let x = 0; x < 4; x++) {
    reserved.add(idx(arrivalDoor.x + x, arrivalDoor.y + 2))
    reserved.add(idx(exitDoor.x + x, exitDoor.y - 1))
  }

  // --- what stands where -------------------------------------------------------------------
  const list = [...rooms.values()]
  const taken: LayoutTile[] = []
  const roomy = (x: number, y: number): boolean => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!isOpen(x + i, y + j)) return false
    return true
  }
  /** a free spot in a room, off every other one; `corner`: by the walls, else some steps from the middle, where the room's showpiece stands */
  const spot = (r: LayoutRoom, corner: boolean): Point | null => {
    let best: LayoutTile | null = null
    let bestAway = -Infinity
    for (let t = 0; t < 40; t++) {
      const x = between(r.x0 + 1, r.x1 - 1)
      const y = between(r.y0 + 1, r.y1 - 3)
      if (!roomy(x, y) || (corner && way[idx(x, y)] === 1 && t < 30)) continue
      if (taken.some((q) => Math.hypot(q.x - x, q.y - y) < SPOT_GAP)) continue
      const from = Math.hypot(x - (r.x0 + r.x1) / 2, y - (r.y0 + r.y1) / 2)
      const away = corner ? from : -Math.abs(from - 5)
      if (away > bestAway) [best, bestAway] = [{ x, y }, away]
      if (!corner && t >= 8) break
    }
    if (best === null) return null
    taken.push(best)
    return { x: px(best.x) + TILE / 2, y: px(best.y) + TILE / 2 }
  }
  const shuffled = <T>(xs: readonly T[]): T[] => {
    const out = [...xs]
    for (let i = out.length - 1; i > 0; i--) {
      const j = rand.nextInt(i + 1)
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  const beyond = list.filter((r) => r.role !== 'arrival')
  // the exit is guarded first; then every room once before any twice
  const order = [exit, ...shuffled(beyond.filter((r) => r !== exit))]
  const packs: FloorLayout['packs'] = []
  PACKS[size].forEach((type, i) => {
    const at = spot(order[i % order.length], false)
    if (at !== null) packs.push({ ...at, type })
  })
  const some = (n: number, from: readonly LayoutRoom[]): Point[] => {
    const out: Point[] = []
    for (let i = 0; i < 2 * from.length && out.length < n; i++) {
      const at = spot(from[i % from.length], true)
      if (at !== null) out.push(at)
    }
    return out
  }
  // dead ends pay for the detour
  const rewards = some(REWARDS[size], shuffled(beyond).sort((a, b) => a.ways - b.ways))
  const quests = some(Math.min(QUESTS, beyond.length), shuffled(beyond))

  const closets: FloorLayout['secrets'] = []
  if (secrets) {
    const rock = (x: number, y: number): boolean => inside(x, y) && open[idx(x, y)] === 0 && !reserved.has(idx(x, y))
    for (const r of shuffled(beyond)) {
      if (closets.length === SECRETS[size]) break
      const found = closet(rand, r, rock, isOpen)
      if (found === null) continue
      for (let y = found.y0; y < found.y0 + CLOSET; y++) for (let x = found.x0; x < found.x0 + CLOSET; x++) open[idx(x, y)] = 1
      reserved.add(idx(found.wall.x, found.wall.y))
      closets.push({ wall: found.wall, treasure: { x: px(found.x0 + CLOSET / 2), y: px(found.y0 + 1) + TILE / 2 } })
    }
  }

  return {
    size,
    width,
    height,
    rooms: list,
    noise,
    solid: (x, y) => !isOpen(x, y),
    way: (x, y) => inside(x, y) && way[idx(x, y)] === 1,
    reserved: (x, y) => inside(x, y) && reserved.has(idx(x, y)),
    arrivalDoor,
    exitDoor,
    secrets: closets,
    packs,
    rewards,
    quests
  }
}

/** a closet's side, in tiles */
const CLOSET = 4

/** Room for a closet beside a room's west or east wall, one wall tile away, with solid ground all round it. */
function closet(rand: Rand, r: LayoutRoom, rock: (x: number, y: number) => boolean, isOpen: (x: number, y: number) => boolean): { x0: number; y0: number; wall: LayoutTile } | null {
  for (let t = 0; t < 16; t++) {
    const east = rand.nextInt(2) === 1
    const inward = east ? -1 : 1
    const y = r.y0 + 3 + rand.nextInt(Math.max(1, r.h - 7))
    // the wall line on that row: the last solid tile before the room's floor
    let x = east ? r.x1 + 1 : r.x0 - 1
    for (let k = 0; k < 4 && !isOpen(x + inward, y); k++) x += inward
    if (!rock(x, y) || !isOpen(x + inward, y)) continue
    const x0 = east ? x + 1 : x - CLOSET
    const y0 = y - 2
    let fine = true
    // solid: the wall line, two tiles behind and below, and three above for the face of its own wall
    for (let j = y0 - 3; j < y0 + CLOSET + 2; j++) for (let i = east ? x : x0 - 2; i <= (east ? x0 + CLOSET + 1 : x); i++) if (!rock(i, j)) fine = false
    if (fine) return { x0, y0, wall: { x, y } }
  }
  return null
}
