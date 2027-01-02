import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMETERS, generateCampaign } from '../src/generator'
import type { CampaignParameters } from '../src/generator'
import { Rand } from '../src/generator/core/rand'
import { readLevel } from '../src/generator/hw2/levelReader'
import type { Hw2Level, Hw2Script } from '../src/generator/hw2/model'
import { compass, openCrops, openHint } from '../src/generator/outdoor/open'

const run = (params: Partial<CampaignParameters>, seed = 42) => {
  const r = generateCampaign({ ...DEFAULT_PARAMETERS, acts: 2, floorsPerAct: 1, ...params }, seed)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
const isZone = (path: string): boolean => /\/act\d+_outside\.lvl$/.test(path)
const zonesOf = (r: ReturnType<typeof run>): Hw2Level[] => r.files.filter((f) => isZone(f.path)).map((f) => readLevel(f.content).level)
const value = (s: Hw2Script, name: string): unknown => s.params.find((p) => p.name === name)?.value
const ids = (s: Hw2Script, name: string): number[] => (value(s, name) as number[] | undefined) ?? []

/** Plays the guidance of a zone: links in the order of their delays, CheckFlag and SetFlag as the game runs them. */
function play(lvl: Hw2Level, flags: Set<string>) {
  const byId = new Map(lvl.scripts.map((s) => [s.id, s]))
  const queue: Array<{ at: number; id: number }> = []
  const log: Array<{ at: number; what: string }> = []
  const fire = (s: Hw2Script, at: number): void => {
    if (s.cls === 'WaypointAdd') log.push({ at, what: 'marker' })
    if (s.cls === 'ExploreMinimap') log.push({ at, what: 'map' })
    if (s.cls === 'AnnounceText') log.push({ at, what: String(value(s, 'Text')) })
    if (s.cls === 'SetFlag') flags.add(String(value(s, 'Flag')))
    if (s.cls === 'CheckFlag') for (const id of ids(s, flags.has(String(value(s, 'Flag'))) ? 'OnTrue' : 'OnFalse')) fire(byId.get(id)!, at)
    for (const [id, delay] of s.connections) {
      if (delay === 0) fire(byId.get(id)!, at)
      else queue.push({ at: at + delay, id })
    }
  }
  return {
    log,
    start: (label: string, at: number) => fire(lvl.scripts.find((s) => s.label === label)!, at),
    until: (end: number) => {
      for (let steps = 0; steps < 1000; steps++) {
        const next = queue.filter((q) => q.at <= end).sort((a, b) => a.at - b.at)[0]
        if (next === undefined) return
        queue.splice(queue.indexOf(next), 1)
        fire(byId.get(next.id)!, next.at)
      }
    }
  }
}

describe('open world (option openWorld)', () => {
  it('is off by default, and changes only the zones before the acts', () => {
    expect(DEFAULT_PARAMETERS.openWorld).toBe(false)
    const off = run({ start: 'road' })
    const on = run({ start: 'road', openWorld: true })
    expect(on.summary).toEqual(off.summary)
    expect(on.files.map((f) => f.path)).toEqual(off.files.map((f) => f.path))
    const changed = on.files.filter((f, i) => f.content !== off.files[i].content).map((f) => f.path.split('/').pop())
    expect(changed).toEqual(['act1_outside.lvl', 'act2_outside.lvl'])
    expect(run({ start: 'road', openWorld: true }).files).toEqual(on.files)
  })

  it('does nothing without outdoor zones', () => {
    expect(run({ actZones: false, openWorld: true }).files).toEqual(run({ actZones: false }).files)
  })

  it('goes with every size, total war, mixed enemies and a town per act', () => {
    for (const zoneSize of ['small', 'medium', 'large'] as const) {
      const zones = zonesOf(run({ openWorld: true, zoneSize, totalWar: true, mixedEnemies: true, hub: 'acts' }, 7))
      expect(zones).toHaveLength(2)
      for (const z of zones) expect(z.scripts.some((s) => s.label === 'front')).toBe(true)
    }
  })

  it('hints at first, and marks the way once a player finds it: one marker, whatever the clock does', () => {
    for (const zone of zonesOf(run({ openWorld: true }))) {
      const flags = new Set<string>()
      const first = play(zone, flags)
      first.start('guidance', 0)
      first.until(60_000)
      expect(first.log.map((l) => l.what)).toEqual([expect.stringMatching(/^The cave mouth /)])
      first.start('search: in sight', 60_000)
      first.start('search: in sight', 61_000)
      first.until(600_000)
      expect(first.log.slice(1)).toEqual([{ at: 60_000, what: 'marker' }, { at: 60_000, what: 'map' }])
      // a second visit knows the way at once
      const again = play(zone, flags)
      again.start('guidance', 0)
      again.start('search: in sight', 5000)
      again.until(600_000)
      expect(again.log.map((l) => l.what)).toEqual(['marker', 'map', expect.stringMatching(/^Find the cave mouth into /)])
    }
  })

  it('marks the way by itself when the search takes long, so nobody stays lost', () => {
    for (const [zoneSize, after] of [['small', 120_000], ['medium', 150_000], ['large', 180_000]] as const) {
      const [zone] = zonesOf(run({ openWorld: true, zoneSize }))
      const p = play(zone, new Set())
      p.start('guidance', 0)
      p.until(after - 1)
      expect(p.log).toHaveLength(1)
      p.until(after)
      p.start('search: in sight', after + 1000)
      p.until(600_000)
      expect(p.log.slice(1).map((l) => l.what).sort()).toEqual(['The cave mouth is marked now.', 'map', 'marker'])
    }
  })

  it('gives each act a flag of its own, so one found way does not give away the next', () => {
    const flags = zonesOf(run({ openWorld: true })).map((z) => z.scripts.filter((s) => s.cls === 'SetFlag' && /_way$/.test(String(value(s, 'Flag')))).map((s) => value(s, 'Flag')))
    expect(flags).toEqual([['hw2cg_42_act1_way'], ['hw2cg_42_act2_way']])
  })

  it('puts the way down all round the compass', () => {
    const rand = new Rand(1)
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) {
      const { arrival, exit } = openCrops(rand, 84, 84, 5, 10)
      for (const o of [arrival, exit]) expect(o.x0 >= 8 && o.x1 < 76 && o.y0 >= 8 && o.y1 < 69).toBe(true)
      seen.add(compass({ x: arrival.x0, y: arrival.y0 }, { x: exit.x0, y: exit.y0 }))
    }
    expect(seen.size).toBe(8)
    expect(compass({ x: 0, y: 0 }, { x: 10, y: -10 })).toBe('north-east')
    expect(compass({ x: 0, y: 0 }, { x: -10, y: 1 })).toBe('west')
  })

  it('keeps every hint to the length an announcement holds', () => {
    const t = { x: 0, y: 0 }
    for (const kind of ['plateau', 'camp', 'shrine', 'clearing'] as const) expect(openHint({ x: 50, y: 50 }, t, [{ kind, at: t, entrance: t, goal: t, pack: t }]).length).toBeLessThanOrEqual(50)
    expect(openHint({ x: 50, y: 50 }, t, [])).toBe('The cave mouth lies to the north-west.')
  })
})
