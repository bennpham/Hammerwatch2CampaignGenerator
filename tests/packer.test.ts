import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { findHw2Install, hasHscMagic, isHw2Install, steamLibraryCandidates, writeScenario } from '../src/main/packer'

describe('packer', () => {
  it('recognises an install by HW2.exe and PACKAGER.exe', () => {
    const has = new Set(['G/HW2.exe', 'G/PACKAGER.exe'].map((p) => join(p)))
    expect(isHw2Install('G', (p) => has.has(p))).toBe(true)
    expect(isHw2Install('G', () => false)).toBe(false)
    expect(isHw2Install('', () => true)).toBe(false)
  })

  it('reads extra Steam libraries from libraryfolders.vdf', () => {
    const vdf = '"libraryfolders" { "1" { "path" "E:\\Games\\Steam" } }'
    const roots = steamLibraryCandidates('win32', (p) => (p.startsWith('C:') && p.endsWith('libraryfolders.vdf') ? vdf : null))
    expect(roots).toContain('E:/Games/Steam')
    expect(findHw2Install(() => false, roots)).toBeNull()
  })

  it('writes text and base64 files', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hw2gen-'))
    try {
      await writeScenario(dir, [
        { path: 'a/b.txt', content: 'hi' },
        { path: 'c.bin', content: Buffer.from('HW2S').toString('base64'), encoding: 'base64' }
      ])
      expect(readFileSync(join(dir, 'a/b.txt'), 'utf-8')).toBe('hi')
      expect(hasHscMagic(join(dir, 'c.bin'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

