import type { Rand } from '../core/rand'
import { ValueNoise } from './noise'
import { coastPiece } from './coast'

/**
 * A zone's land mask: one flag per 16-px tile, row-major, true = land.
 * Ported from the AE generator (`world/island.ts`), plus forced land.
 *
 * Value noise with a radial falloff from the centre decides the rough shape,
 * `coast` (0–100) scaling how far the noise may push the edge in or out.
 * Then it is cleaned until the cliff set can draw every edge cell:
 *
 * - land within `margin` tiles of the map edge is water;
 * - only the largest land mass is kept, and every lake inside it filled;
 * - a water gap narrower than the cliff art needs is filled (a south face hangs
 *   two rows into the water below it, so three rows between land; two across);
 * - a land strip too thin to carry two facing cliffs is removed;
 * - any edge cell no piece fits (`coastPiece` returns null) is removed.
 *
 * `forced` cells are always land and never cleaned away: the necks that run
 * off the map edge to the exit and the arrival. Outside the grid the mask
 * repeats its edge row or column (`maskAt`), so a neck reaching the edge has
 * no cliff across its end.
 *
 * Bounded: the cleaning runs at most `MAX_PASSES` times. A mask that is still
 * not clean then returns null, and the caller retries with fresh draws.
 */

export interface IslandMask {
  width: number
  height: number
  land: Uint8Array
}

export interface IslandOptions {
  /** radius of land always kept round the centre */
  core?: number
  /** cells that are always land */
  forced?: (x: number, y: number) => boolean
}

const MAX_PASSES = 24
const CORE_RADIUS = 10

/** Land at (x, y); outside the grid, the nearest edge cell. */
export function maskAt(mask: IslandMask, x: number, y: number): boolean {
  const cx = Math.max(0, Math.min(mask.width - 1, x))
  const cy = Math.max(0, Math.min(mask.height - 1, y))
  return mask.land[cy * mask.width + cx] === 1
}

export function buildIsland(rand: Rand, width: number, height: number, margin: number, coast: number, opts: IslandOptions = {}): IslandMask | null {
  const core = opts.core ?? CORE_RADIUS
  const forced = opts.forced ?? (() => false)
  const noise = new ValueNoise(rand, width, height, Math.max(8, Math.round(Math.min(width, height) / 8)), 3)
  const land = new Uint8Array(width * height)
  const cx = (width - 1) / 2
  const cy = (height - 1) / 2
  const rx = Math.max(1, width / 2 - margin)
  const ry = Math.max(1, height / 2 - margin)
  const rough = 0.15 + (Math.max(0, Math.min(100, coast)) / 100) * 0.6
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry)
      const h = 1 - d + (noise.at(x, y) - 0.5) * 2 * rough
      const kept = Math.hypot(x - cx, y - cy) <= core || forced(x, y)
      land[y * width + x] = kept || h > 0.12 ? 1 : 0
    }
  }
  const mask: IslandMask = { width, height, land }
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const changed = clean(mask, margin, forced)
    if (!changed) return landCount(mask) > 0 ? mask : null
  }
  return null
}

function landCount(mask: IslandMask): number {
  let n = 0
  for (const v of mask.land) n += v
  return n
}

/** One cleaning pass. Returns whether anything changed. */
function clean(mask: IslandMask, margin: number, forced: (x: number, y: number) => boolean): boolean {
  const { width, height, land } = mask
  const before = land.slice()
  const at = (x: number, y: number) => maskAt(mask, x, y)
  const drop = (x: number, y: number) => {
    if (!forced(x, y)) land[y * width + x] = 0
  }

  // the margin
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < margin || y < margin || x >= width - margin || y >= height - margin) drop(x, y)
    }
  }
  keepLargest(mask)
  fillLakes(mask)

  // narrow water gaps: fewer than 3 rows between land above and below, 2 across
  for (let x = 0; x < width; x++) fillGaps(height, (i) => at(x, i), (i) => (land[i * width + x] = 1), 3)
  for (let y = 0; y < height; y++) fillGaps(width, (i) => at(i, y), (i) => (land[y * width + i] = 1), 2)
  // thin land: fewer than 3 tiles across either way
  for (let x = 0; x < width; x++) clearThin(height, (i) => at(x, i), (i) => drop(x, i), 3)
  for (let y = 0; y < height; y++) clearThin(width, (i) => at(i, y), (i) => drop(i, y), 3)

  // any edge cell the cliff set has no piece for
  const misfits: Array<[number, number]> = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (land[y * width + x] === 1 && coastPiece(at, x, y) === null) misfits.push([x, y])
    }
  }
  for (const [x, y] of misfits) drop(x, y)

  for (let i = 0; i < land.length; i++) if (land[i] !== before[i]) return true
  return false
}

/** Fill every water run shorter than `min` that has land at both ends. */
function fillGaps(n: number, isLand: (i: number) => boolean, set: (i: number) => void, min: number): void {
  let i = 0
  while (i < n) {
    if (isLand(i)) {
      i++
      continue
    }
    let j = i
    while (j < n && !isLand(j)) j++
    if (i > 0 && j < n && j - i < min) for (let k = i; k < j; k++) set(k)
    i = j
  }
}

/** Clear every land run shorter than `min`. */
function clearThin(n: number, isLand: (i: number) => boolean, clear: (i: number) => void, min: number): void {
  let i = 0
  while (i < n) {
    if (!isLand(i)) {
      i++
      continue
    }
    let j = i
    while (j < n && isLand(j)) j++
    if (j - i < min) for (let k = i; k < j; k++) clear(k)
    i = j
  }
}

/** Keep only the largest 4-connected land mass. */
function keepLargest(mask: IslandMask): void {
  const { width, height, land } = mask
  const label = new Int32Array(width * height).fill(-1)
  let best = -1
  let bestSize = 0
  let next = 0
  const stack: number[] = []
  for (let start = 0; start < land.length; start++) {
    if (land[start] !== 1 || label[start] !== -1) continue
    let size = 0
    label[start] = next
    stack.push(start)
    while (stack.length > 0) {
      const i = stack.pop()!
      size++
      const x = i % width
      const y = (i - x) / width
      for (const [nx, ny] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1]
      ]) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        const j = ny * width + nx
        if (land[j] === 1 && label[j] === -1) {
          label[j] = next
          stack.push(j)
        }
      }
    }
    if (size > bestSize) {
      bestSize = size
      best = next
    }
    next++
  }
  for (let i = 0; i < land.length; i++) if (land[i] === 1 && label[i] !== best) land[i] = 0
}

/** Turn every water region that doesn't reach the map edge into land. */
function fillLakes(mask: IslandMask): void {
  const { width, height, land } = mask
  const sea = new Uint8Array(width * height)
  const stack: number[] = []
  for (let x = 0; x < width; x++) {
    stack.push(x, (height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    stack.push(y * width, y * width + width - 1)
  }
  while (stack.length > 0) {
    const i = stack.pop()!
    if (sea[i] === 1 || land[i] === 1) continue
    sea[i] = 1
    const x = i % width
    const y = (i - x) / width
    if (x > 0) stack.push(i - 1)
    if (x < width - 1) stack.push(i + 1)
    if (y > 0) stack.push(i - width)
    if (y < height - 1) stack.push(i + width)
  }
  for (let i = 0; i < land.length; i++) if (land[i] === 0 && sea[i] === 0) land[i] = 1
}
