import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { CHOICES, DEFAULT_PARAMETERS, generateCampaign, parseParameters, renderParameters } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { solidShapes } from '../src/generator/catalog/arenas'
import { HW2_UNIT_SET, hw2AssetExists } from '../src/generator/catalog/assets'
import { FLOOR_LOOKS, FLOOR_LOOK_IDS } from '../src/generator/catalog/floorLooks'
import type { FloorLook } from '../src/generator/catalog/floorLooks'
import { renderLevel } from '../src/generator/hw2/levelWriter'
import { GAP_H, GAP_W } from '../src/generator/levels/floorLayout'
import type { LayoutRoom } from '../src/generator/levels/floorLayout'
import { HW2_ROOT } from './hw2Install'
import { floorOf } from './sweeps/floorSweep'
import { UnitShapes } from './walkability'

const SIZES = ['small', 'medium', 'large'] as const
const looks = FLOOR_LOOK_IDS.map((id): [string, FloorLook] => [id, FLOOR_LOOKS[id]])
const acts = (params: Partial<CampaignParameters>, seed: number) => {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.summary.acts
}

/** every prop a look can put down, in rooms from the smallest to the biggest */
function propsOf(look: FloorLook): Array<{ unit: string; scene?: string; flat: boolean }> {
  const rooms = [look.shape.room.min, look.shape.room.max].map(([w, h]): LayoutRoom => ({ cx: 30, cy: 30, x0: 20, y0: 20, x1: 19 + w, y1: 19 + h, w, h, role: 'room', depth: 1, ways: 1 }))
  return [
    ...look.kinds.flatMap((k) => rooms.flatMap((r) => k.props(r).map((p) => ({ unit: p.unit, scene: p.scene, flat: false })))),
    ...look.scatter.flatMap((s) => s.units.map((unit) => ({ unit, scene: s.scene, flat: s.where === 'floor' }))),
    ...look.hung.map((h) => ({ unit: `doodads/${h.unit}.unit`, scene: h.scene, flat: true }))
  ]
}

describe('our own floor looks', () => {
  it('are made of pieces the game has', () => {
    for (const [id, look] of looks) {
      for (const t of [look.floor, ...look.ground.map((g) => g.tileset)]) expect(hw2AssetExists(t), `${id}: ${t}`).toBe(true)
      const doors = look.doors ?? look.walls
      for (const u of [...propsOf(look).map((p) => p.unit), ...['n', 's'].map((d) => `doodads/walls/${doors}/_exit_${d}.unit`)]) expect(HW2_UNIT_SET.has(u), `${id}: ${u}`).toBe(true)
      expect(HW2_UNIT_SET.has(`doodads/walls/${look.walls}/_secret_dst_v.unit`), id).toBe(look.secrets)
      expect(hw2AssetExists(look.environment), look.environment).toBe(true)
      for (const n of look.actNames) expect(n.length, n).toBeLessThanOrEqual(30)
    }
  })

  it('leave room for walls and their faces between rooms', () => {
    for (const [id, { shape }] of looks) {
      expect(shape.room.max[0], id).toBeLessThanOrEqual(shape.cell[0] - GAP_W)
      expect(shape.room.max[1], id).toBeLessThanOrEqual(shape.cell[1] - GAP_H)
      expect(shape.way[0], id).toBeGreaterThanOrEqual(3)
    }
  })

  it('give the same floor for the same seed, another for another, and hold as much as the stock ones', () => {
    for (const [id, look] of looks) {
      const text = (seed: number): string => renderLevel(floorOf(look, 'small', seed).level)
      expect(text(5), id).toBe(text(5))
      expect(text(5), id).not.toBe(text(6))
      for (const size of SIZES) {
        for (const seed of [1, 2, 3]) {
          const { level, layout } = floorOf(look, size, seed)
          const at = `${id} ${size} ${seed}`
          expect(layout.packs.length, at).toBe({ small: 3, medium: 6, large: 8 }[size])
          expect(layout.rewards.length, at).toBe({ small: 2, medium: 3, large: 5 }[size])
          expect(layout.quests.length, at).toBe(4)
          // the exit is a walk away from the arrival
          expect(layout.rooms.find((r) => r.role === 'exit')!.depth, at).toBeGreaterThanOrEqual(2)
          expect(level.units.length, at).toBeLessThan(2000)
        }
      }
    }
  }, 60_000)
})

describe('the looks option', () => {
  const extra = CHOICES.themes.filter((c) => c.extra).map((c) => c.id)

  it('leaves the new looks out until they are asked for', () => {
    for (const seed of [1, 2, 3]) for (const a of acts({ acts: 8 }, seed)) expect(extra).not.toContain(a.theme)
  })

  it('uses every new look once before any twice', () => {
    const themes = acts({ acts: 8, floorsPerAct: 1, themes: extra }, 7).map((a) => a.theme)
    expect(new Set(themes).size).toBe(8)
    for (const t of themes) expect(extra).toContain(t)
  })

  it('has words for the usual lists', () => {
    const themes = (word: string): string[] => {
      const r = parseParameters(`themes = ${word}`)
      if (!r.ok) throw new Error(r.errors.join())
      return r.params.themes
    }
    expect([themes('classic'), themes('all'), themes('')]).toEqual([[], [], []])
    expect(themes('new')).toEqual(extra)
    expect(themes('every')).toEqual(CHOICES.themes.map((c) => c.id))
    expect(renderParameters(DEFAULT_PARAMETERS)).toContain('\nthemes = classic\n')
  })
})

const assets = join(HW2_ROOT ?? '', 'unpacked_assets_137')
describe.skipIf(HW2_ROOT === null)('our own floor looks, against the game files', () => {
  // each file once: the looks share many props, and a cold disk is slow
  const texts = new Map<string, string>()
  const read = (path: string): string => {
    const text = texts.get(path) ?? readFileSync(join(assets, path), 'utf-8')
    texts.set(path, text)
    return text
  }

  it('draw each ground over the floor, unless it is marked as under it', () => {
    const layers = new Map([...read('tilesets/layers.inc').matchAll(/%replace\s+"([^"]+)"\s+"([^"]+)"/g)].map((m) => [m[1], Number(m[2])]))
    const layerOf = (t: string): number => {
      const name = /<tileset\s[^>]*?\slayer="([^"]*)"/.exec(read(t))![1]
      return layers.get(name) ?? Number(name)
    }
    for (const [id, look] of looks) {
      const floor = layerOf(look.floor)
      let last = floor
      for (const g of look.ground) {
        const layer = layerOf(g.tileset)
        expect(Number.isFinite(layer), g.tileset).toBe(true)
        if (g.under === true) expect(layer, `${id} ${g.tileset}`).toBeLessThan(floor)
        else {
          expect(layer, `${id} ${g.tileset}`).toBeGreaterThan(floor)
          expect(layer, `${id} ${g.tileset} order`).toBeGreaterThanOrEqual(last)
          last = layer
        }
      }
    }
  })

  it('use start scenes the props have, and nothing you can pick up', () => {
    for (const [id, look] of looks) {
      for (const { unit, scene } of propsOf(look)) {
        expect(texts.has(unit) || existsSync(join(assets, unit)), unit).toBe(true)
        const xml = read(unit)
        expect(/class="(Pickup|Actor|Player)/.test(xml), unit).toBe(false)
        if (scene === undefined || unit.includes('/carpeting/')) continue
        const start = /<scenes([^>]*)>/.exec(xml)![1]
        expect(new RegExp(`(^|\\s)${scene}\\s*=`).test(start), `${id}: ${unit} has no start scene ${scene}`).toBe(true)
      }
    }
  })

  it('know what each prop blocks, and scatter only what one can walk through', () => {
    const shapes = new UnitShapes(assets)
    const box = (all: Array<[number, number, number, number]>): number[] =>
      all.length === 0 ? [] : [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))]
    for (const [id, look] of looks) {
      for (const { unit, scene, flat } of propsOf(look)) {
        const real = shapes.shapes(unit, scene).map((s): [number, number, number, number] =>
          s.kind === 'circle' ? [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r] : [Math.min(...s.pts.map((p) => p[0])), Math.min(...s.pts.map((p) => p[1])), Math.max(...s.pts.map((p) => p[0])), Math.max(...s.pts.map((p) => p[1]))]
        )
        const ours = solidShapes(unit, scene).map((s): [number, number, number, number] => (s.length === 4 ? [...s] : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]))
        box(real).forEach((v, i) => expect(box(ours)[i], `${id}: ${unit} ${scene ?? ''}`).toBeCloseTo(v, 1))
        expect(box(ours).length, unit).toBe(box(real).length)
        if (flat) expect(ours, `${id}: ${unit}`).toEqual([])
      }
    }
  })
})
