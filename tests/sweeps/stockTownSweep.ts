import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../../src/generator'
import type { TownImport } from '../../src/generator'
import { tilesetSize } from '../../src/generator/catalog/assets'
import { stockTown } from '../../src/generator/catalog/stockTowns'
import type { StockTownId } from '../../src/generator/catalog/stockTowns'
import { checkScenario } from '../../src/generator/check'
import { readLevel } from '../../src/generator/hw2/levelReader'
import type { Hw2Level } from '../../src/generator/hw2/model'
import { decodeRle } from '../../src/generator/hw2/tiles'
import { IMPORT_MARGIN, importTown, isTownPrefab } from '../../src/generator/hw2/townImport'
import { HW2_ROOT } from '../hw2Install'
import { UnitShapes, walkMap } from '../walkability'

/** One stock town, built from the install and walked. A file per town, so they run side by side. */
export function stockTownSweep(id: StockTownId): void {
  const t = stockTown(id)!
  const official = join(HW2_ROOT ?? '', 'scenarios', 'hammerwatch2', 'levels', t.source)
  const ASSETS = join(HW2_ROOT ?? '', 'unpacked_assets_137')
  describe.skipIf(HW2_ROOT === null || !existsSync(official))('stock towns, built from the install', () => {
    it.each([false, true])(`${id}, burning %s: every service is free, dry and in walking reach of the arrival`, (burningTown) => {
      const r = generateCampaign({ ...DEFAULT_PARAMETERS, start: 'road', actZones: false, acts: 2, floorsPerAct: 1, town: id, sideQuests: 'some', burningTown }, 42)
      if (!r.ok) throw new Error(r.errors.join('\n'))
      const built = importTown(r.patches.find((p): p is TownImport => p.kind === 'town')!, readFileSync(official, 'utf-8'))
      if (!built.ok) throw new Error(built.message)
      const { level } = readLevel(built.content)
      const own = readLevel(r.files.find((f) => f.path.endsWith('/town.lvl'))!.content).level

      // nothing of the official story comes along: our scripts only, our people only, one id each
      expect(level.scripts.map((s) => s.id)).toEqual(own.scripts.map((s) => s.id))
      expect(level.units.filter((u) => u.path.startsWith('actors/') && !u.path.includes(r.scenarioId))).toEqual([])
      const ids = [...level.units.map((u) => u.id), ...level.scripts.map((s) => s.id)]
      expect(new Set(ids).size).toBe(ids.length)
      expect(checkScenario([{ path: 'levels/t/town.lvl', level: { ...level, scripts: [] } as never }], { startLevels: [] }).filter((p) => /asset|missing/i.test(p))).toEqual([])
      // the prefabs that stay only shuffle their furniture: no people, exits, shops, dialogs, flags or quests
      for (const path of new Set(level.prefabs.map((p) => p.path))) {
        expect(isTownPrefab(path)).toBe(true)
        const pf = readLevel(readFileSync(join(ASSETS, path), 'utf-8')).level
        expect(pf.units.filter((u) => u.path.startsWith('actors/')), path).toEqual([])
        // (a ground prefab may spawn other ground)
        const ground = (s: (typeof pf.scripts)[number]) => s.cls === 'SpawnPrefab' && s.params.some((p) => p.name === 'Prefab' && p.kind === 'string' && p.value.startsWith('prefabs/__levels/theme_'))
        const scripts = pf.scripts.filter((s) => !ground(s)).map((s) => s.cls).filter((c) => /Exit|Travel|Start|Shop|Dialog|Flag|Quest|Time|Spawn|Respawn|Sleep/.test(c))
        if (!path.startsWith('prefabs/misc/')) expect(scripts, path).toEqual([])
      }

      const l = t.layout
      const area = l.area!
      // the scenery reaches past the hedge on every side
      const xs = level.tileCells.flatMap((c) => [c.x - 256, c.x + 256])
      expect(Math.min(...xs)).toBeLessThanOrEqual(area.x0 - 256)
      expect(Math.max(...xs)).toBeGreaterThanOrEqual(area.x1 + 256)

      // the player can reach everything, and nothing stands on anything
      const M = 64
      const map = walkMap(ASSETS, { x0: area.x0 - M, y0: area.y0 - M, x1: area.x1 + M, y1: area.y1 + M }, [...level.units.filter((u) => !u.path.startsWith('actors/') && !OURS.test(u.path)), ...level.statics], level.prefabs, new UnitShapes(ASSETS))
      const reach = map.reach(l.fromStart.x, l.fromStart.y)
      const spots: Array<[string, { x: number; y: number }, number]> = [
        ['fromStart', l.fromStart, 16], ['townReturn', l.townReturn, 16], ['fromAct', l.fromAct, 16], ['entrance', l.entrance, 24], ['waystone', l.waystone, 24],
        ['well', l.well, 24], ['shop', l.shop, 24], ['shop front', { x: l.shop.x, y: l.shop.y + 28 }, 16], ['keeper', { x: l.shop.x, y: l.shop.y - 20 }, 12], ['giver', l.giver, 16], ['trainer', l.trainer, 16],
        ...l.stash!.map((p, i): [string, { x: number; y: number }, number] => [`gear ${i + 1}`, p, 24]),
        ...l.folk.map((p, i): [string, { x: number; y: number }, number] => [`folk ${i + 1}`, p, 16])
      ]
      const bad: string[] = []
      for (const [name, p, radius] of spots) {
        for (let dy = -radius; dy <= radius; dy += 8) for (let dx = -radius; dx <= radius; dx += 8) if (dx * dx + dy * dy <= radius * radius && reach[map.index(p.x + dx, p.y + dy)] !== 1) { bad.push(`${name} at ${p.x},${p.y}: blocked by ${dx},${dy}`); dy = 99; break }
      }
      const wet = waterAt(level)
      for (const [name, p] of spots) if (wet(p.x, p.y)) bad.push(`${name} at ${p.x},${p.y}: in the water`)
      const people = spots.filter(([n]) => !/front|keeper/.test(n))
      people.forEach(([a, p], i) => people.slice(i + 1).forEach(([b, q]) => { if (Math.hypot(p.x - q.x, p.y - q.y) < 48) bad.push(`${a} and ${b} are too close`) }))
      expect(bad).toEqual([])
      // the hedge has no gap: nothing past it is reached
      for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) if ((i === 0 || j === 0 || i === map.w - 1 || j === map.h - 1) && reach[j * map.w + i] === 1) throw new Error(`the hedge leaks at cell ${i},${j}`)
      expect(IMPORT_MARGIN).toBeGreaterThanOrEqual(400)
    }, 120_000)
  })
}

/** Whether a spot is painted with water (and no dock over it). */
function waterAt(level: Hw2Level): (x: number, y: number) => boolean {
  return (x, y) => {
    const on = level.tileCells.flatMap((c) =>
      c.datasets.filter((d) => {
        const size = tilesetSize(d.tileset)
        const side = 512 / size
        const [i, j] = [Math.floor((x - c.x + 256) / size), Math.floor((y - c.y + 256) / size)]
        return i >= 0 && j >= 0 && i < side && j < side && decodeRle(d.rle, side)[j * side + i]
      })
    )
    return on.some((d) => /\/water_/.test(d.tileset)) && !on.some((d) => /dock/.test(d.tileset))
  }
}

/** our own services, which stand on the spots being checked */
const OURS = /generic\/(counter_wood|well|obelisk|exit_hole)\.unit$/
