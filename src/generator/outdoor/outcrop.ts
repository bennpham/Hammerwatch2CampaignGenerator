import type { Rand } from '../core/rand'

/**
 * A rock outcrop: a box of rows `y0..y1`, each row cut in from the left and
 * right by its inset, so the top rounds off (hw2cg_62: a plain box looked
 * odd). Insets shrink by at most one a row, and the two bottom rows (the
 * south face, with the cave mouth or the stairs) run the full width, so every
 * edge cell takes a cliff piece.
 */
export interface Outcrop {
  x0: number
  y0: number
  x1: number
  y1: number
  left: number[]
  right: number[]
}

/** the outcrop round a cave mouth, in tiles */
export const OUTCROP_W = 10
export const OUTCROP_H = 6

/** An outcrop centred on column `cx`, its top row at `y0`, its top corners rounded off at random. `w` is even. */
export function outcropAt(rand: Rand, cx: number, y0: number, w = OUTCROP_W, h = OUTCROP_H): Outcrop {
  const x0 = cx - w / 2
  const side = (): number[] => {
    const out = [rand.iRand(1, 4)]
    for (let r = 1; r < h; r++) {
      // rows left before the full-width face
      const left = h - 2 - r
      const prev = out[r - 1]
      out.push(prev > left ? Math.max(0, prev - 1) : Math.max(0, prev - (rand.nextFloat() < 0.5 ? 1 : 0)))
    }
    return out
  }
  return { x0, y0, x1: x0 + w - 1, y1: y0 + h - 1, left: side(), right: side() }
}

export function inOutcrop(o: Outcrop, x: number, y: number): boolean {
  return y >= o.y0 && y <= o.y1 && x >= o.x0 + o.left[y - o.y0] && x <= o.x1 - o.right[y - o.y0]
}
