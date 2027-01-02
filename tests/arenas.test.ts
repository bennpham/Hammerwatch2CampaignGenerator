import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { ARENA_H, ARENA_LOOKS, ARENA_W, solidShapes } from '../src/generator/catalog/arenas'
import { HW2_UNIT_SET, hw2AssetExists } from '../src/generator/catalog/assets'
import { BOSSES, COMPANIONS } from '../src/generator/catalog/bosses'
import { floorTheme } from '../src/generator/catalog/themes'
import { renderLevel } from '../src/generator/hw2/levelWriter'
import type { Hw2Level } from '../src/generator/hw2/model'
import { buildBossArena } from '../src/generator/levels/bossArena'
import { ARENA_HELP } from '../src/generator/levels/war'
import type { ArenaHelp } from '../src/generator/levels/war'
import { HW2_ROOT } from './hw2Install'
import { PLAYER_RADIUS, UnitShapes, WalkMap, walkMap } from './walkability'

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8]
/** ragged rooms: a prop placed by hand may meet a wall there, and is left out */
const CAVES = ['sinkage', 'shock_widow', 'doombringer']
const text = { title: 't', text: 't' }
const arena = (id: string, dressSeed: number, more: { help?: ArenaHelp; crowd?: boolean } = {}): Hw2Level =>
  buildBossArena({
    theme: floorTheme('cave_light')!,
    boss: BOSSES.find((b) => b.id === id)!,
    companions: more.crowd === true ? COMPANIONS.filter((b) => b.id !== id).slice(0, 3) : undefined,
    help: more.help,
    dressSeed,
    victoryFlag: 'v',
    home: { level: 'levels/x/town.lvl', startId: 'back' },
    onward: { level: 'levels/x/next.lvl', startId: 'in', resetLevel: true },
    announce: text,
    fight: text,
    victory: text,
    debugKill: true,
    testKit: { buff: 'tweak/x_testkit.sval:invulnerable' }
  })

describe('boss arena looks', () => {
  it('gives every boss a look of its own, from pieces the game has', () => {
    expect(Object.keys(ARENA_LOOKS).sort()).toEqual(BOSSES.map((b) => b.id).sort())
    expect(new Set(Object.values(ARENA_LOOKS).map((l) => `${l.floor} ${l.label}`)).size).toBe(BOSSES.length)
    for (const look of Object.values(ARENA_LOOKS)) {
      for (const t of [look.floor, ...look.ground.map((g) => g.tileset)]) expect(hw2AssetExists(t), t).toBe(true)
      for (const u of [...look.props.map((p) => p.unit), ...look.scatter.flatMap((s) => s.units)]) expect(HW2_UNIT_SET.has(u), u).toBe(true)
    }
  })

  it('is the same for the same seed, and another room for another', () => {
    for (const b of BOSSES) {
      expect(renderLevel(arena(b.id, 5))).toBe(renderLevel(arena(b.id, 5)))
      if (ARENA_LOOKS[b.id].scatter.length > 0) expect(renderLevel(arena(b.id, 5))).not.toBe(renderLevel(arena(b.id, 6)))
    }
  })

  it('stays light enough: a few hundred units, no more lights than the stock arenas', () => {
    for (const b of BOSSES) {
      const l = arena(b.id, 1)
      expect(l.units.length, b.id).toBeLessThan(600)
      expect(l.units.filter((u) => u.path.includes('/lights/')).length, b.id).toBeLessThanOrEqual(30)
    }
  })
})

const assets = join(HW2_ROOT ?? '', 'unpacked_assets_137')
describe.skipIf(HW2_ROOT === null)('boss arena looks, against the game files', () => {
  const read = (path: string): string => readFileSync(join(assets, path), 'utf-8')

  it('draws each ground over the floor, unless it is marked as under it', () => {
    const layers = new Map([...read('tilesets/layers.inc').matchAll(/%replace\s+"([^"]+)"\s+"([^"]+)"/g)].map((m) => [m[1], Number(m[2])]))
    const layerOf = (t: string): number => {
      const name = /<tileset\s[^>]*?\slayer="([^"]*)"/.exec(read(t))![1]
      return layers.get(name) ?? Number(name)
    }
    for (const [id, look] of Object.entries(ARENA_LOOKS)) {
      const floor = layerOf(look.floor)
      let last = floor
      for (const g of look.ground) {
        const layer = layerOf(g.tileset)
        expect(Number.isFinite(layer), g.tileset).toBe(true)
        if (g.under === true) expect(layer, `${id} ${g.tileset}`).toBeLessThan(floor)
        else {
          expect(layer, `${id} ${g.tileset}`).toBeGreaterThan(floor)
          expect(layer, `${id} ${g.tileset} order`).toBeGreaterThan(last)
          last = layer
        }
      }
    }
  })

  it('uses start scenes the props have, and nothing you can pick up', () => {
    for (const [id, look] of Object.entries(ARENA_LOOKS)) {
      const used = [...look.props.map((p) => ({ unit: p.unit, scene: p.scene })), ...look.scatter.flatMap((s) => s.units.map((unit) => ({ unit, scene: s.scene })))]
      for (const { unit, scene } of used) {
        expect(existsSync(join(assets, unit)), unit).toBe(true)
        const xml = read(unit)
        expect(/class="(Pickup|Actor|Player)/.test(xml), unit).toBe(false)
        if (scene === undefined || unit.includes('/carpeting/')) continue
        const start = /<scenes([^>]*)>/.exec(xml)![1]
        expect(new RegExp(`(^|\\s)${scene}\\s*=`).test(start), `${id}: ${unit} has no start scene ${scene}`).toBe(true)
      }
    }
  })

  const shapes = new UnitShapes(assets)

  it('knows what each prop blocks', () => {
    // the outline of what blocks, whatever shapes it is made of
    const box = (all: Array<[number, number, number, number]>): number[] =>
      all.length === 0 ? [] : [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))]
    for (const [id, look] of Object.entries(ARENA_LOOKS)) {
      const used = [...look.props.map((p) => ({ unit: p.unit, scene: p.scene })), ...look.scatter.flatMap((s) => s.units.map((unit) => ({ unit, scene: s.scene })))]
      for (const { unit, scene } of used) {
        const real = shapes.shapes(unit, scene).map((s): [number, number, number, number] =>
          s.kind === 'circle' ? [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r] : [Math.min(...s.pts.map((p) => p[0])), Math.min(...s.pts.map((p) => p[1])), Math.max(...s.pts.map((p) => p[0])), Math.max(...s.pts.map((p) => p[1]))]
        )
        const ours = solidShapes(unit, scene).map((s): [number, number, number, number] => (s.length === 4 ? [...s] : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]))
        expect(box(ours), `${id}: ${unit} ${scene ?? ''}`).toEqual(box(real))
      }
    }
  })
  const area = { x0: -32, y0: -32, x1: ARENA_W * 16 + 32, y1: ARENA_H * 16 + 32 }
  // a boss's body: the widest walking one here, with room to spare
  const BOSS_RADIUS = 20
  /**
   * Within the outline we give a prop: a gap in the reader's idea of a hull
   * (the game closes a polygon's points into a convex one), not floor.
   */
  const inProp = (l: Hw2Level, x: number, y: number): boolean =>
    l.units.some((u) => {
      const start = u.state?.['start']
      return (u.path.startsWith('doodads/') ? solidShapes(u.path, start?.kind === 'string' ? start.value : undefined) : []).some((s) => {
        const [x0, y0, x1, y1] = s.length === 4 ? s : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]
        return x > u.x + x0 - PLAYER_RADIUS && x < u.x + x1 + PLAYER_RADIUS && y > u.y + y0 - PLAYER_RADIUS && y < u.y + y1 + PLAYER_RADIUS
      })
    })
  const wide = (l: Hw2Level): WalkMap => {
    const map = new WalkMap(area)
    for (const u of l.units) {
      const start = u.state?.['start']
      if (u.path.endsWith('.unit')) for (const s of shapes.shapes(u.path, start?.kind === 'string' ? start.value : '')) map.add(s, u.x, u.y, BOSS_RADIUS)
    }
    return map
  }

  for (const b of BOSSES) {
    it(`keeps ${b.name}'s fight clear, and everything within reach`, () => {
      for (const seed of SEEDS) {
        const l = arena(b.id, seed, { help: ARENA_HELP.master, crowd: true })
        const at = `${b.id} seed ${seed}`
        const map = walkMap(assets, area, l.units, [], shapes)
        const start = l.scripts.find((s) => s.cls === 'LevelStart')!
        const reached = map.reach(start.x, start.y)
        // everything that spawns, every patrol node and hole, and both statues' use spots
        const spots = l.scripts.filter((s) => s.cls === 'SpawnUnit' || (s.cls === 'PathNode' && s.label === 'malgar_wp'))
        expect(spots.length, at).toBeGreaterThan(4)
        for (const s of spots) expect(reached[map.index(s.x, s.y)], `${at}: ${s.label ?? s.cls} at ${s.x / 16},${s.y / 16}`).toBe(1)
        // no pocket the party could be thrown into and not walk out of
        const room = map.reach(ARENA_W * 8, ARENA_H * 8)
        const outside = map.reach(area.x0 + 4, area.y0 + 4)
        const pockets: string[] = []
        for (let j = 0; j < map.h; j++) {
          for (let i = 0; i < map.w; i++) {
            const k = j * map.w + i
            const [x, y] = [area.x0 + (i + 0.5) * map.cell, area.y0 + (j + 0.5) * map.cell]
            if (map.blocked[k] === 0 && room[k] === 0 && outside[k] === 0 && !inProp(l, x, y)) pockets.push(`${(x / 16).toFixed(1)},${(y / 16).toFixed(1)}`)
          }
        }
        expect(pockets, `${at}: closed pockets`).toEqual([])
        // nothing the look places by hand in a built hall was left out for want of room
        if (!CAVES.includes(b.id)) for (const p of new Set(ARENA_LOOKS[b.id].props.map((q) => q.unit))) expect(l.units.filter((u) => u.path === p).length, `${at}: ${p}`).toBeGreaterThanOrEqual(ARENA_LOOKS[b.id].props.filter((q) => q.unit === p).length)
        // a boss can follow the party anywhere in the hall and down to the way in
        const big = wide(l)
        const roam = big.reach(ARENA_W * 8, 13 * 16)
        const walkers = l.scripts.filter((s) => s.cls === 'PathNode' && s.label === 'malgar_wp').concat(start)
        for (const s of walkers) expect(roam[big.index(s.x, s.y)], `${at}: a boss can't get to ${s.x / 16},${s.y / 16}`).toBe(1)
      }
    })
  }
})
