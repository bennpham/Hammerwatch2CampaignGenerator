import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { StateValue } from '../src/generator/hw2/model'

/**
 * Where a player can walk in a level made of stock units: reads each unit's
 * collision shapes from the game install (its default scenes, or its `start`
 * scene) and marks every cell a player's body can't stand in. Conservative
 * where a unit picks one of several scenes at random (all of them count).
 * Doors count as open; water and missing ground don't block (the game's don't).
 */

type Shape = { kind: 'circle'; x: number; y: number; r: number } | { kind: 'poly'; pts: Array<[number, number]> }

interface Node {
  tag: string
  attrs: Record<string, string>
  children: Node[]
  text: string
}

export interface Placed {
  path: string
  x: number
  y: number
  state?: Record<string, StateValue>
}

/** `player.inc`: the body circle */
export const PLAYER_RADIUS = 5.5

export class UnitShapes {
  private readonly cache = new Map<string, Shape[]>()
  private readonly trees = new Map<string, Node | null>()

  constructor(private readonly assets: string) {}

  shapes(path: string, start = ''): Shape[] {
    const key = `${path}|${start}`
    let out = this.cache.get(key)
    if (out === undefined) {
      out = this.read(path, start)
      this.cache.set(key, out)
    }
    return out
  }

  private read(path: string, start: string): Shape[] {
    const scenes = this.tree(path)
    if (scenes === null) return []
    const names = (scenes.attrs[start === '' ? 'default' : start] ?? start).split(/\s+/).filter((n) => n !== '')
    const all = scenes.children.filter((c) => c.tag === 'scene')
    const picked = names.length > 0 ? all.filter((s) => names.includes(s.attrs['name'] ?? '')) : all.slice(0, 1)
    return (picked.length > 0 ? picked : all.slice(0, 1)).flatMap((s) => this.ofScene(path, s, 0))
  }

  private ofScene(path: string, scene: Node, depth: number): Shape[] {
    if (depth > 6) return []
    const out: Shape[] = []
    for (const c of scene.children) {
      if (c.tag === 'scene' && c.attrs['src'] !== undefined) {
        const [file, name] = c.attrs['src'].includes(':') ? c.attrs['src'].split(':') : [path, c.attrs['src']]
        const target = this.tree(file)?.children.find((s) => s.attrs['name'] === name)
        if (target !== undefined) out.push(...this.ofScene(file, target, depth + 1))
      }
      if (c.tag !== 'collision' || c.attrs['sensor'] === 'true') continue
      for (const s of c.children) {
        if (s.attrs['sensor'] === 'true') continue
        const [ox, oy] = (s.attrs['offset'] ?? '0 0').split(/\s+/).map(Number)
        if (s.tag === 'circle') out.push({ kind: 'circle', x: ox, y: oy, r: Number(s.attrs['radius']) })
        else if (s.tag === 'rect') {
          const [x, y, w, h] = s.text.trim().split(/\s+/).map(Number)
          out.push({ kind: 'poly', pts: [[x + ox, y + oy], [x + w + ox, y + oy], [x + w + ox, y + h + oy], [x + ox, y + h + oy]] })
        } else if (s.tag === 'polygon') {
          out.push({ kind: 'poly', pts: s.children.filter((p) => p.tag === 'point').map((p) => p.text.trim().split(/\s+/).map(Number) as [number, number]).map(([x, y]) => [x + ox, y + oy]) })
        }
      }
    }
    return out
  }

  /** The unit's `<scenes>` element, preprocessor applied. */
  private tree(path: string): Node | null {
    let t = this.trees.get(path)
    if (t === undefined) {
      const text = existsSync(join(this.assets, path)) && path.endsWith('.unit') ? this.expand(path, new Set(['GAME']), 0) : ''
      const find = (n: Node): Node | null => (n.tag === 'scenes' ? n : n.children.reduce<Node | null>((f, c) => f ?? find(c), null))
      t = find(parseXml(text))
      this.trees.set(path, t)
    }
    return t
  }

  private expand(path: string, defs: Set<string>, depth: number): string {
    const file = join(this.assets, path)
    if (depth > 8 || !existsSync(file)) return ''
    const out: string[] = []
    // one entry per open %if: whether this branch is live, and whether an earlier branch was taken
    const stack: Array<{ live: boolean; done: boolean }> = []
    const live = () => stack.every((s) => s.live)
    const holds = (expr: string) =>
      expr.split('||').some((any) => any.split('&&').every((t) => { const n = t.trim(); return n.startsWith('!') ? !defs.has(n.slice(1).trim()) : defs.has(n) }))
    for (const line of readFileSync(file, 'utf-8').split(/\r?\n/)) {
      const m = /^\s*%([a-z]+|\/\/)\s*(.*?)\s*$/.exec(line)
      if (m === null) {
        if (live()) out.push(line)
        continue
      }
      const [, word, rest] = m
      const top = stack[stack.length - 1]
      if (word === 'if') stack.push({ live: holds(rest), done: holds(rest) })
      else if (word === 'elif' && top) [top.live, top.done] = [!top.done && holds(rest), top.done || holds(rest)]
      else if (word === 'else' && top) [top.live, top.done] = [!top.done, true]
      else if (word === 'endif') stack.pop()
      else if (!live()) continue
      else if (word === 'define') defs.add(rest.split(/\s+/)[0])
      else if (word === 'include') out.push(this.expand(rest.replace(/^"|".*$/g, ''), defs, depth + 1))
    }
    return out.join('\n')
  }
}

function parseXml(text: string): Node {
  const root: Node = { tag: '', attrs: {}, children: [], text: '' }
  const stack = [root]
  const re = /<(\/?)([\w-]+)((?:\s+[\w-]+\s*=\s*"[^"]*")*)\s*(\/?)>|([^<]+)/g
  for (const m of text.replace(/<!--[\s\S]*?-->/g, '').matchAll(re)) {
    const top = stack[stack.length - 1]
    if (m[5] !== undefined) top.text += m[5]
    else if (m[1] === '/') {
      if (stack.length > 1) stack.pop()
    } else {
      const attrs = Object.fromEntries([...m[3].matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map((a) => [a[1], a[2]]))
      const node: Node = { tag: m[2], attrs, children: [], text: '' }
      top.children.push(node)
      if (m[4] !== '/') stack.push(node)
    }
  }
  return root
}

export interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Cells of `cell` px over a rectangle: which ones a player's body can stand in, and a flood fill. */
export class WalkMap {
  readonly w: number
  readonly h: number
  readonly blocked: Uint8Array

  constructor(readonly area: Rect, readonly cell = 8) {
    this.w = Math.ceil((area.x1 - area.x0) / cell)
    this.h = Math.ceil((area.y1 - area.y0) / cell)
    this.blocked = new Uint8Array(this.w * this.h)
  }

  private centre(i: number, j: number): [number, number] {
    return [this.area.x0 + (i + 0.5) * this.cell, this.area.y0 + (j + 0.5) * this.cell]
  }

  add(shape: Shape, ox: number, oy: number, radius = PLAYER_RADIUS): void {
    const pts: Array<[number, number]> = shape.kind === 'circle' ? [[shape.x - shape.r, shape.y - shape.r], [shape.x + shape.r, shape.y + shape.r]] : shape.pts
    if (pts.length === 0) return
    const lo = (k: 0 | 1, o: number, a: number) => Math.floor((Math.min(...pts.map((p) => p[k])) + o - radius - a) / this.cell)
    const hi = (k: 0 | 1, o: number, a: number) => Math.ceil((Math.max(...pts.map((p) => p[k])) + o + radius - a) / this.cell)
    for (let j = Math.max(0, lo(1, oy, this.area.y0)); j <= Math.min(this.h - 1, hi(1, oy, this.area.y0)); j++) {
      for (let i = Math.max(0, lo(0, ox, this.area.x0)); i <= Math.min(this.w - 1, hi(0, ox, this.area.x0)); i++) {
        const [cx, cy] = this.centre(i, j)
        if (touches(shape, cx - ox, cy - oy, radius)) this.blocked[j * this.w + i] = 1
      }
    }
  }

  index(x: number, y: number): number {
    const i = Math.floor((x - this.area.x0) / this.cell)
    const j = Math.floor((y - this.area.y0) / this.cell)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i
  }

  /** Every cell a player can walk to from (x, y): 1 = reached. */
  reach(x: number, y: number): Uint8Array {
    const seen = new Uint8Array(this.w * this.h)
    const start = this.index(x, y)
    if (start < 0 || this.blocked[start] === 1) return seen
    const stack = [start]
    seen[start] = 1
    while (stack.length > 0) {
      const k = stack.pop()!
      const i = k % this.w
      const j = (k - i) / this.w
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= this.w || b >= this.h) continue
        const n = b * this.w + a
        if (seen[n] === 1 || this.blocked[n] === 1) continue
        seen[n] = 1
        stack.push(n)
      }
    }
    return seen
  }
}

function touches(s: Shape, x: number, y: number, r: number): boolean {
  if (s.kind === 'circle') return Math.hypot(x - s.x, y - s.y) < s.r + r
  let inside = false
  for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
    const [ax, ay] = s.pts[i]
    const [bx, by] = s.pts[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
    const len = (bx - ax) ** 2 + (by - ay) ** 2
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len))
    if (Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))) < r) return true
  }
  return inside
}

/** A map of placed units (and the units of placed prefabs, one level deep into their own prefabs). */
export function walkMap(assets: string, area: Rect, units: readonly Placed[], prefabs: ReadonlyArray<{ path: string; x: number; y: number }>, shapes = new UnitShapes(assets), cell = 8): WalkMap {
  const map = new WalkMap(area, cell)
  const put = (u: Placed, ox: number, oy: number) => {
    if (u.path.startsWith('doodads/doors/')) return
    if (u.path === ':Physics_Rectangle') {
      const size = u.state?.['size']
      if (u.state?.['sensor']?.value !== false || size?.kind !== 'vec2') return
      const [w, h] = size.value
      map.add({ kind: 'poly', pts: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] }, u.x + ox, u.y + oy)
      return
    }
    const start = u.state?.['start']
    for (const s of shapes.shapes(u.path, start?.kind === 'string' ? start.value : '')) map.add(s, u.x + ox, u.y + oy)
  }
  const prefab = (path: string, ox: number, oy: number, depth: number): void => {
    const file = join(assets, path)
    if (depth > 3 || !existsSync(file)) return
    const l = readLevel(readFileSync(file, 'utf-8')).level
    for (const u of [...l.units, ...l.statics]) put(u, ox, oy)
    for (const p of l.prefabs) prefab(p.path, ox + p.x, oy + p.y, depth + 1)
    // ground prefabs draw one of several pieces when the level starts: count them all
    for (const s of l.scripts) {
      const piece = s.cls === 'SpawnPrefab' ? s.params.find((q) => q.name === 'Prefab') : undefined
      if (piece?.kind === 'string') prefab(piece.value, ox + s.x, oy + s.y, depth + 1)
    }
  }
  for (const u of units) put(u, 0, 0)
  for (const p of prefabs) prefab(p.path, p.x, p.y, 0)
  return map
}
