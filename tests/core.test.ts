import { describe, expect, it } from 'vitest'
import { Rand } from '../src/generator/core/rand'
import { placeWalls } from '../src/generator/hw2/walls'
import { HW2_UNIT_SET } from '../src/generator/catalog/assets'
import { scenarioLogoBase64 } from '../src/generator/hw2/logo'

describe('Rand', () => {
  it('keeps the ported stream (seeds must keep producing the same campaigns)', () => {
    const r = new Rand(42)
    expect([r.nextInt(100), r.nextInt(100), r.nextInt(100)]).toEqual([30, 63, 48])
    expect(new Rand(42).nextInt(16)).toBe(new Rand(42).nextInt(16))
  })
})

describe('placeWalls', () => {
  it('rings an open grid with pieces that all exist', () => {
    const walls = placeWalls({ width: 8, height: 6, solid: () => false, reserved: () => false }, 'cave_light', (p) => HW2_UNIT_SET.has(p))
    expect(walls.length).toBeGreaterThan(8)
    for (const w of walls) expect(HW2_UNIT_SET.has(w.path)).toBe(true)
  })
})

describe('logo', () => {
  it('is a deterministic PNG', () => {
    const a = scenarioLogoBase64(7)
    expect(a).toBe(scenarioLogoBase64(7))
    expect(a).not.toBe(scenarioLogoBase64(8))
    expect(Buffer.from(a, 'base64').subarray(1, 4).toString('latin1')).toBe('PNG')
  })
})
