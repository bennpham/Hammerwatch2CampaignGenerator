import type { TownImport } from '../files'
import { readLevel } from './levelReader'
import { renderLevel } from './levelWriter'
import { LIT, TOWN_FIRE, addTownFires } from '../levels/siege'

/**
 * A stock town, built at install time out of the user's own official campaign
 * (CLAUDE.md invariant 8: no game file is ever shipped or kept in the repo).
 *
 * The generator writes the town's own level as always, but with nothing but
 * our services in it: the hole, the waystone, the stall, our NPCs, the starts
 * and a hedge round the play area. `importTown` then adds the scenery of a
 * rectangle of a stock level: its ground, buildings, trees and props.
 *
 * What stays behind is everything that would tie the place to the official
 * story: every script (exits, shops, quests, schedules by the hour, night
 * raids), every actor, every pickup, and every prefab that isn't plain
 * scenery. So nothing in the town is locked by the time of day (invariant 10).
 *
 * Pure: text in, text out, so it is tested without packing anything.
 */

/** scenery kept past the play area, so the screen never shows the void beyond the hedge */
export const IMPORT_MARGIN = 416

/** scenery prefabs: houses and taverns (their scripts only shuffle furniture), trees, logs, and the ledges the regions are built of */
const PREFABS = /^prefabs\/(houses\/(house_|tavern_)|misc\/(tree_|log_)|__levels\/theme_)/
/** units left out: people and beasts, pickups, editor texts and markers, and sensors, which nothing listens to any more */
const NOT_SCENERY = /^(actors|items|gui|system|players)\/|^special\/(_origin|minimap)\.unit$|^:Physics_/

export function isTownScenery(path: string): boolean {
  return !NOT_SCENERY.test(path)
}

export function isTownPrefab(path: string): boolean {
  return PREFABS.test(path)
}

export function importTown(town: TownImport, source: string): { ok: true; content: string } | { ok: false; message: string } {
  const own = readLevel(town.overlay)
  if (own.unknownParams.length > 0) return { ok: false, message: `the generated town has unreadable parameters: ${own.unknownParams.join(', ')}` }
  const lvl = own.level
  const stock = readLevel(source).level
  const { x0, y0, x1, y1 } = town.area
  const near = (o: { x: number; y: number }) => o.x >= x0 - IMPORT_MARGIN && o.x <= x1 + IMPORT_MARGIN && o.y >= y0 - IMPORT_MARGIN && o.y <= y1 + IMPORT_MARGIN
  // a cell's position is its centre, 256 px from its edges
  lvl.tileCells = stock.tileCells.filter((c) => c.x + 256 > x0 - IMPORT_MARGIN && c.x - 256 < x1 + IMPORT_MARGIN && c.y + 256 > y0 - IMPORT_MARGIN && c.y - 256 < y1 + IMPORT_MARGIN)
  const units = stock.units.filter((u) => near(u) && isTownScenery(u.path))
  const statics = stock.statics.filter((u) => near(u) && isTownScenery(u.path))
  if (lvl.tileCells.length === 0 || units.length + statics.length < 100) return { ok: false, message: 'the stock level no longer has a town there (did a game update move it?)' }
  // fresh ids from our own counter, so nothing collides (invariant 6); no script of ours names these
  for (const u of units) lvl.addUnit(u.path, u.x, u.y, u.state)
  lvl.statics.push(...statics)
  lvl.prefabs.push(...stock.prefabs.filter((p) => near(p) && isTownPrefab(p.path)))
  if (town.burn !== undefined) {
    for (const p of lvl.prefabs) if (p.path === 'prefabs/misc/tree_oak_apple.pfb') p.path = 'prefabs/misc/tree_oak_burned.pfb'
    for (const u of lvl.units) if (u.path === TOWN_FIRE) u.state = LIT
    const inside = (o: { x: number; y: number }) => o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1
    addTownFires(lvl, [...lvl.prefabs, ...[...lvl.units, ...lvl.statics].filter(inside)], town.burn.clear, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, town.burn.fire)
  }
  return { ok: true, content: renderLevel(lvl) }
}
