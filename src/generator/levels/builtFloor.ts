import { Rand } from '../core/rand'
import { solidShapes } from '../catalog/arenas'
import type { SolidShape } from '../catalog/arenas'
import { HW2_UNIT_SET, tilesetSize } from '../catalog/assets'
import type { FloorCell, FloorLook, RoomKind } from '../catalog/floorLooks'
import { START_FROM_ABOVE, START_FROM_BELOW } from '../catalog/randomCave'
import { Hw2Level, P, TILE } from '../hw2/model'
import { TileLayers } from '../hw2/tiles'
import { placeWalls } from '../hw2/walls'
import { LEVEL_SETUP, addFloorGoals, addLoot, addTierAndEnemies, floorMixAreas } from './caveFloor'
import { MIX_RADIUS, addMixAreas } from './mixed'
import type { CaveFloorSpec, ExitTarget } from './caveFloor'
import { addLight, px } from './common'
import type { FloorLayout, LayoutRoom } from './floorLayout'
import { Ground } from './ground'

/**
 * One act floor built by us, tile by tile, in the look of an official dungeon
 * the game has no random rooms for (`catalog/floorLooks.ts`), on a ground plan
 * from `floorLayout.ts`.
 *
 * It is played like the random caves (`caveFloor.ts`): the same start events,
 * tiers, loot prefabs and caps, the same number of enemy packs per size, the
 * same StartIDs at both doors. The difference is that everything is known here:
 * nothing is drawn in the game, so the way from door to door is checked before
 * the level ships.
 *
 * The doors are the wall set's own `_exit_s` and `_exit_n`, with the sensor in
 * the doorway and the arrival before it, as in the official crypt
 * (`crypt_1.lvl`). Pure; the furnishing draws from the spec's `dressSeed` only.
 */

export type BuiltFloorSpec = Omit<CaveFloorSpec, 'theme' | 'room' | 'size' | 'exit' | 'start'> & {
  look: FloorLook
  layout: FloorLayout
  /** furnishing and scatter */
  dressSeed: number
}

const REWARD = 'prefabs/loot/special_treasure_level_random.pfb'
const HIDDEN_REWARD = 'prefabs/loot/special_treasure_hidden_room.pfb'
/** tiles kept clear round a pack, a reward and a quest spot */
const SPOT_CLEAR = 1.6
const TRIES_PER_PROP = 12
/** tiles between the middles of two rooms side by side, at most */
const NEXT_DOOR = 30
/** a big enemy's body, in pixels: no prop may shut a pack in */
const PACK_BODY = 10
/** tiles between scattered props */
const PROP_GAP = 1.3
/** how far the arrival stands from its door, in pixels */
const STEP_IN = 40

export function buildFloor(spec: BuiltFloorSpec): Hw2Level {
  const { look, layout } = spec
  const lvl = new Hw2Level(look.environment)
  lvl.gameMode = { cls: 'DungeonGameMode', defaultRegion: look.region }

  // --- the start chain, as on the random floors ----------------------------------------------
  const areas = floorMixAreas(spec, layout.packs.map((p) => ({ x: p.x, y: p.y, radius: MIX_RADIUS })))
  const enemies = addTierAndEnemies(lvl, spec.tier, spec.race, areas.length > 0)
  const ready = lvl.addScript('ScriptLink', 0, 176, [], { executeOnStart: true, label: layout.size })
  addLoot(lvl, layout.size, spec.lootChance, ready)

  const trapSpots = furnish(lvl, spec)

  // --- enemies, rewards, hidden closets --------------------------------------------------------
  for (const p of layout.packs) lvl.addScript('EnemyPlacement', p.x, p.y, [P.int('Spread', 32), P.str('Type', p.type)], { label: p.type })
  for (const at of layout.rewards) lvl.prefabs.push({ path: REWARD, x: at.x, y: at.y })
  for (const s of layout.secrets) {
    const at = { x: px(s.wall.x), y: px(s.wall.y) }
    const wall = lvl.addUnit(`doodads/walls/${look.walls}/_secret_dst_v.unit`, at.x, at.y)
    lvl.prefabs.push({ path: HIDDEN_REWARD, x: s.treasure.x, y: s.treasure.y })
    // the official closets pay when their wall breaks, too (secret_small_n_system.pfb)
    const broken = lvl.addScript('UnitDestroyedTrigger', at.x, at.y + 32, [P.ids('Units', [wall.id])], { triggerTimes: 1, label: 'closet opened' })
    lvl.link(broken, lvl.addScript('GlobalEventRanged', s.treasure.x, s.treasure.y, [P.str('EventName', 'spawn_hidden_room_reward'), P.int('Radius', 16)], { label: 'spawn_hidden_room_reward' }))
  }
  if (look.wallTraps !== undefined) for (const t of trapSpots) lvl.prefabs.push({ path: look.wallTraps.prefab, x: t.x, y: t.y })

  // --- the doors ---------------------------------------------------------------------------------
  const doors = `doodads/walls/${look.doors ?? look.walls}`
  const south = { x: px(layout.arrivalDoor.x), y: px(layout.arrivalDoor.y + 1) }
  const north = { x: px(layout.exitDoor.x), y: px(layout.exitDoor.y) }
  lvl.addUnit(`${doors}/_exit_s.unit`, south.x, south.y, { start: { kind: 'string', value: 'up' } })
  lvl.addUnit(`${doors}/_exit_n.unit`, north.x, north.y, { start: { kind: 'string', value: 'dn' } })
  lvl.addScript('LevelStart', south.x + 32, south.y - STEP_IN, [P.str('StartID', START_FROM_ABOVE)], { label: START_FROM_ABOVE })
  lvl.addScript('LevelStart', north.x + 32, north.y + STEP_IN, [P.str('StartID', START_FROM_BELOW)], { label: START_FROM_BELOW })
  if (spec.up !== null) addDoor(lvl, south, spec.up, 'up')
  addDoor(lvl, north, spec.down, 'down')

  const fronts = addFloorGoals(lvl, spec, {
    reveal: { x: px(layout.width / 2), y: px(layout.height / 2), radius: px(Math.max(layout.width, layout.height)) },
    forward: { x: north.x + 32, y: north.y + 8 },
    spots: layout.quests
  })
  addMixAreas(lvl, enemies, 0, areas, fronts)
  lvl.prefabs.push({ path: LEVEL_SETUP, x: 0, y: -544 })
  return lvl
}

/** An exit in a doorway: everyone steps into it. */
function addDoor(lvl: Hw2Level, door: { x: number; y: number }, to: ExitTarget & { resetLevel?: boolean }, label: string): void {
  const sensor = lvl.addRectSensor(door.x + 32, door.y + 8, 32, 16)
  lvl.addScript(
    'AllPlayersLevelExit',
    door.x + 104,
    door.y + 8,
    [
      P.ids('Areas', [sensor.id]),
      P.str('Level', to.level),
      P.str('StartID', to.startId),
      P.float('TimeTravelHours', 0),
      ...(to.resetLevel === true ? [P.bool('ResetLevel', true)] : [])
    ],
    { label }
  )
}

const inRoom = (r: LayoutRoom, x: number, y: number): boolean => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1

/** Every room's kind: dealt from a shuffled pack of them, so all get used, and unlike the rooms beside it when it can be. */
function dealKinds(rand: Rand, rooms: readonly LayoutRoom[], kinds: readonly RoomKind[]): Map<LayoutRoom, RoomKind> {
  const out = new Map<LayoutRoom, RoomKind>()
  let deck: RoomKind[] = []
  for (const r of rooms) {
    const beside = new Set([...out].filter(([o]) => Math.abs(o.cx - r.cx) + Math.abs(o.cy - r.cy) < NEXT_DOOR).map(([, k]) => k))
    const fits = (k: RoomKind): boolean => k.least === undefined || (r.w >= k.least[0] && r.h >= k.least[1])
    const good = (k: RoomKind): boolean => fits(k) && !beside.has(k)
    if (!deck.some(good)) {
      const fresh = [...kinds]
      for (let i = fresh.length - 1; i > 0; i--) {
        const j = rand.nextInt(i + 1)
        ;[fresh[i], fresh[j]] = [fresh[j], fresh[i]]
      }
      deck = [...deck, ...fresh]
    }
    const found = deck.findIndex(good)
    const [kind] = deck.splice(found >= 0 ? found : Math.max(0, deck.findIndex(fits)), 1)
    out.set(r, kind)
  }
  return out
}

/** Tiles, walls, props and lights. Returns where the look's wall traps go, in pixels at the wall's foot. */
function furnish(lvl: Hw2Level, spec: BuiltFloorSpec): Array<{ x: number; y: number }> {
  const { look, layout } = spec
  const { width, height, solid, rooms } = layout
  const rand = new Rand(spec.dressSeed)
  const kinds = dealKinds(rand, rooms, look.kinds)
  const roomAt = (x: number, y: number): LayoutRoom | null => rooms.find((r) => inRoom(r, x, y)) ?? null

  // --- ground ----------------------------------------------------------------------------------------
  const floor: Array<[number, number]> = []
  const cells = new Map<number, FloorCell>()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (solid(x, y)) continue
      floor.push([x, y])
      let rim = 1
      const near = (d: number): boolean => {
        for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.max(Math.abs(i), Math.abs(j)) === d && solid(x + i, y + j)) return true
        return false
      }
      while (rim < 4 && !near(rim)) rim++
      const room = roomAt(x, y)
      cells.set(y * width + x, {
        x,
        y,
        n: layout.noise,
        way: layout.way(x, y),
        rim,
        room,
        kind: room === null ? '' : kinds.get(room)!.id,
        dx: room === null ? 0 : x + 0.5 - (room.x0 + room.x1 + 1) / 2,
        dy: room === null ? 0 : y + 0.5 - (room.y0 + room.y1 - 1) / 2
      })
    }
  }
  const has = (g: FloorLook['ground'][number], x: number, y: number): boolean => {
    const c = cells.get(y * width + x)
    return c !== undefined && g.at(c)
  }
  const under = look.ground.filter((g) => g.under === true)
  const tiles = new TileLayers(tilesetSize)
  tiles.paint16(look.floor, floor, [2, 3, 2, 2], under.length === 0 ? undefined : (x, y) => under.some((g) => has(g, x, y)))
  for (const g of look.ground) tiles.paint16(g.tileset, floor.filter(([x, y]) => has(g, x, y)))
  lvl.tileCells = tiles.cells()

  // --- walls ------------------------------------------------------------------------------------------
  const missing: string[] = []
  for (const piece of placeWalls({ width, height, solid, reserved: layout.reserved }, look.walls, (p) => HW2_UNIT_SET.has(p), (p) => missing.push(p))) lvl.addUnit(piece.path, piece.x, piece.y)
  if (missing.length > 0) throw new Error(`wall set ${look.walls} has no ${missing[0]}`)

  // --- props: never on a spot, never shutting anything off -------------------------------------------------
  const ground = new Ground(solid, width, height)
  const packGround = new Ground(solid, width, height, PACK_BODY)
  const spots = [...layout.packs, ...layout.rewards, ...layout.quests]
  const taken: Array<[number, number, number]> = [
    ...spots.map((p): [number, number, number] => [p.x / TILE, p.y / TILE, SPOT_CLEAR]),
    [layout.arrivalDoor.x + 2, layout.arrivalDoor.y - 1.5, 3.2],
    [layout.exitDoor.x + 2, layout.exitDoor.y + 2.5, 3.2],
    ...layout.secrets.flatMap((s): Array<[number, number, number]> => [
      [s.wall.x + 0.5, s.wall.y + 0.5, 2.2],
      [s.treasure.x / TILE, s.treasure.y / TILE, 3.5]
    ])
  ]
  const clear = (x: number, y: number, by: number): boolean => taken.every(([a, b, r]) => Math.hypot(a - x, b - y) >= r + by)
  /** whether a shape reaches into where a pack, a reward or a target stands, however far its prop's middle is */
  const near = (s: SolidShape, x: number, y: number): boolean => {
    const [x0, y0, x1, y1] = s.length === 4 ? s : [s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]
    return spots.some((p) => Math.hypot(Math.max(px(x) + x0 - p.x, 0, p.x - px(x) - x1), Math.max(px(y) + y0 - p.y, 0, p.y - px(y) - y1)) < TILE)
  }
  const add = (unit: string, x: number, y: number, scene: string | undefined): boolean => {
    const at = { x: Math.round(px(x)), y: Math.round(px(y)) }
    const blocks = solidShapes(unit, scene)
    if (!ground.place(blocks, at.x, at.y)) return false
    if (!packGround.place(blocks, at.x, at.y)) {
      ground.undo()
      return false
    }
    lvl.addUnit(unit, at.x, at.y, scene === undefined ? undefined : { start: { kind: 'string', value: scene } })
    return true
  }
  for (const r of rooms) {
    for (const p of kinds.get(r)!.props(r)) {
      const blocks = solidShapes(p.unit, p.scene)
      const reach = blocks.length === 0 ? 0 : Math.max(...blocks.map((s) => (s.length === 4 ? Math.max(s[2] - s[0], s[3] - s[1]) / 2 : s[2]))) / TILE
      if (blocks.length > 0 && (!clear(p.x, p.y, reach * 0.6) || blocks.some((s) => near(s, p.x, p.y)))) continue
      if (add(p.unit, p.x, p.y, p.scene) && !p.unit.includes('/carpeting/')) taken.push([p.x, p.y, Math.max(0.5, reach)])
    }
  }

  // --- on the walls --------------------------------------------------------------------------------------------
  const feet: Array<{ x: number; y: number }> = []
  for (const r of rooms) {
    const seen: Array<[number, number]> = []
    for (let x = r.x0 + 1; x <= r.x1 - 1; x++) {
      // the foot of the wall over this column: two rows of face above it, and floor to stand on below
      let y = r.y0
      while (y < r.cy && solid(x, y)) y++
      const flat = [x - 1, x, x + 1].every((i) => !solid(i, y) && solid(i, y - 1) && solid(i, y - 2) && solid(i, y - 3) && !layout.reserved(i, y - 1) && !layout.reserved(i, y - 2))
      if (flat) seen.push([x, y])
    }
    const used: number[] = []
    for (const h of look.hung) {
      if (seen.length === 0) break
      const n = Math.max(1, Math.floor(r.w / h.every))
      if (h.every > r.w && rand.nextInt(2) === 0) continue
      for (let i = 0; i < n; i++) {
        const want = r.x0 + ((i + 0.5) * r.w) / n
        const at = seen.filter(([x]) => used.every((u) => Math.abs(u - x) >= 3)).sort((a, b) => Math.abs(a[0] - want) - Math.abs(b[0] - want))[0]
        if (at === undefined || Math.abs(at[0] - want) > h.every / 2) continue
        used.push(at[0])
        lvl.addUnit(`doodads/${h.unit}.unit`, px(at[0]) + 8, px(at[1]) + 6, h.scene === undefined ? undefined : { start: { kind: 'string', value: h.scene } })
      }
    }
    if (r.role !== 'arrival') for (const [x, y] of seen) if (used.every((u) => Math.abs(u - x) >= 2)) feet.push({ x: px(x) + 8, y: px(y - 1) })
  }

  // --- scatter ---------------------------------------------------------------------------------------------------
  for (const s of look.scatter) {
    const count = Math.round((s.per100 * floor.length) / 100)
    for (let n = 0; n < count; n++) {
      for (let t = 0; t < TRIES_PER_PROP; t++) {
        const [tx, ty] = floor[rand.nextInt(floor.length)]
        const [x, y] = [tx + rand.nextFloat(), ty + rand.nextFloat()]
        const unit = s.units[rand.nextInt(s.units.length)]
        const rim = cells.get(ty * width + tx)!.rim
        if (s.where === 'edge') {
          // by a wall, but never hidden behind the south one's face, nor in a way between rooms
          if (rim > 2 || layout.way(tx, ty) || solid(tx, ty + 1) || solid(tx, ty + 2) || !clear(x, y, PROP_GAP / 2)) continue
        } else if (rim === 1) continue
        if (!add(unit, x, y, s.scene)) continue
        if (s.where === 'edge') taken.push([x, y, PROP_GAP / 2])
        break
      }
    }
  }

  // --- a light in every room, and at both doors ------------------------------------------------------------------
  const glow: [number, number, number, number] = [look.light[0], look.light[1], look.light[2], 0]
  for (const r of rooms) addLight(lvl, px((r.x0 + r.x1 + 1) / 2), px((r.y0 + r.y1 + 1) / 2), glow, px(Math.max(r.w, r.h)) * 1.5)

  if (look.wallTraps === undefined) return []
  const out: Array<{ x: number; y: number }> = []
  for (let n = 0; n < look.wallTraps.count && feet.length > 0; n++) out.push(feet.splice(rand.nextInt(feet.length), 1)[0])
  return out
}

