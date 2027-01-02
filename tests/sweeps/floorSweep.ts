import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { solidShapes } from '../../src/generator/catalog/arenas'
import { FLOOR_LOOKS } from '../../src/generator/catalog/floorLooks'
import type { FloorLook, FloorLookId } from '../../src/generator/catalog/floorLooks'
import type { Hw2Level } from '../../src/generator/hw2/model'
import { buildFloor } from '../../src/generator/levels/builtFloor'
import { planFloorLayout } from '../../src/generator/levels/floorLayout'
import type { FloorLayout } from '../../src/generator/levels/floorLayout'
import { HW2_ROOT } from '../hw2Install'
import { PLAYER_RADIUS, UnitShapes, WalkMap, walkMap } from '../walkability'

const SIZES = ['small', 'medium', 'large'] as const
const SEEDS = [1, 2, 3, 4, 5, 6]
/** a big enemy's body: packs must get from where they stand to the party, and back out of any room */
const PACK_RADIUS = 10

export function floorOf(look: FloorLook, size: (typeof SIZES)[number], seed: number): { level: Hw2Level; layout: FloorLayout } {
  const text = { title: 't', text: 't' }
  const layout = planFloorLayout(look.shape, size, seed, look.secrets)
  const level = buildFloor({
    look,
    layout,
    dressSeed: seed + 1000,
    tier: 'apprentice',
    race: 'beetle',
    lootChance: 1,
    up: { level: 'levels/x/a.lvl', startId: 'a' },
    down: { level: 'levels/x/b.lvl', startId: 'b', resetLevel: true },
    setFlags: [],
    finishQuests: [],
    sideQuests: [],
    announce: text
  })
  return { level, layout }
}

/**
 * Walk real floors of each look with the game's own collision shapes: in at
 * either door, to every pack, reward and quest spot, and out at the other.
 * One test file per few looks, so vitest's workers share the load.
 */
export function floorSweep(ids: readonly FloorLookId[]): void {
  const assets = join(HW2_ROOT ?? '', 'unpacked_assets_137')
  describe.skipIf(HW2_ROOT === null)('built floors, walked', () => {
    const shapes = new UnitShapes(assets)
    for (const id of ids) {
      it.each(SIZES)(`${id}, %s: no dead lock, no pocket, nothing out of reach`, (size) => {
        for (const seed of SEEDS) {
          const { level: l, layout } = floorOf(FLOOR_LOOKS[id], size, seed)
          const at = `${id} ${size} ${seed}`
          const area = { x0: -32, y0: -32, x1: layout.width * 16 + 32, y1: layout.height * 16 + 32 }
          const map = walkMap(assets, area, l.units, [], shapes)
          const [down, up] = ['random-instance', 'random_secondary-instance'].map((s) => l.scripts.find((n) => n.cls === 'LevelStart' && n.label === s)!)
          const reached = map.reach(down.x, down.y)
          const can = (x: number, y: number): number => reached[map.index(x, y)]
          expect(can(up.x, up.y), `${at}: from door to door`).toBe(1)
          const sensors = l.units.filter((u) => u.path === ':Physics_Rectangle' && u.state?.['sensor']?.value !== false)
          expect(sensors.length, at).toBeGreaterThanOrEqual(2)
          // somewhere in the 16-px deep sensor: the south door's wall starts right behind it
          for (const s of sensors) expect(Math.max(can(s.x, s.y - 6), can(s.x, s.y + 6)), `${at}: door sensor at ${s.x / 16},${s.y / 16}`).toBe(1)
          for (const p of [...layout.packs, ...layout.rewards, ...layout.quests]) expect(can(p.x, p.y), `${at}: spot at ${p.x / 16},${p.y / 16}`).toBe(1)

          // the closets are shut, and only by their breakable wall
          // (finer cells: the gap it leaves is one tile, as in the stock levels)
          const open = walkMap(assets, area, l.units.filter((u) => !u.path.endsWith('_secret_dst_v.unit')), [], shapes, 4)
          const inside = open.reach(down.x, down.y)
          for (const s of layout.secrets) {
            expect(can(s.treasure.x, s.treasure.y), `${at}: closet open`).toBe(0)
            expect(inside[open.index(s.treasure.x, s.treasure.y)], `${at}: closet walled up`).toBe(1)
          }
          const outside = map.reach(area.x0 + 4, area.y0 + 4)
          expect(outside[map.index(down.x, down.y)], `${at}: the floor leaks`).toBe(0)
          const pockets: string[] = []
          const inCloset = (x: number, y: number): boolean => layout.secrets.some((s) => Math.max(Math.abs(s.treasure.x - x), Math.abs(s.treasure.y - y)) < 48)
          for (let y = area.y0 + 4; y < area.y1; y += 8) {
            for (let x = area.x0 + 4; x < area.x1; x += 8) {
              const k = map.index(x, y)
              if (!layout.solid(Math.floor(x / 16), Math.floor(y / 16)) && map.blocked[k] === 0 && reached[k] === 0 && !inCloset(x, y) && !inProp(l, x, y)) pockets.push(`${x / 16},${y / 16}`)
            }
          }
          expect(pockets, `${at}: closed pockets`).toEqual([])

          // the packs are not stuck where they stand
          const big = new WalkMap(area)
          for (const u of l.units) {
            const start = u.state?.['start']
            if (u.path.endsWith('.unit')) for (const s of shapes.shapes(u.path, start?.kind === 'string' ? start.value : '')) big.add(s, u.x, u.y, PACK_RADIUS)
          }
          const roam = big.reach(down.x, down.y)
          for (const p of [...layout.packs, up]) expect(roam[big.index(p.x, p.y)], `${at}: a pack is stuck at ${p.x / 16},${p.y / 16}`).toBe(1)
        }
      }, 120_000)
    }
  })
}

/** Within the outline we give a prop: a gap in the reader's idea of a hull, not floor. */
function inProp(l: Hw2Level, x: number, y: number): boolean {
  return l.units.some((u) => {
    if (!u.path.startsWith('doodads/')) return false
    const start = u.state?.['start']
    return solidShapes(u.path, start?.kind === 'string' ? start.value : undefined).some((s) => {
      const [x0, y0, x1, y1] = s.length === 4 ? s : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]
      return x > u.x + x0 - PLAYER_RADIUS && x < u.x + x1 + PLAYER_RADIUS && y > u.y + y0 - PLAYER_RADIUS && y < u.y + y1 + PLAYER_RADIUS
    })
  })
}
