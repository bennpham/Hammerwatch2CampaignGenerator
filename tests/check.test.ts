import { describe, expect, it } from 'vitest'
import { checkScenario, exitTargets, levelStarts } from '../src/generator/check'
import { Hw2Level, P } from '../src/generator/hw2/model'

function level(build: (l: Hw2Level) => void): Hw2Level {
  const l = new Hw2Level('effects/env/grotto.env')
  l.addScript('LevelStart', 0, 0)
  build(l)
  return l
}

describe('checkScenario', () => {
  it('passes a sound pair of levels', () => {
    const a = level((l) => {
      const s = l.addCircleSensor(0, 0, 20)
      l.addScript('AllPlayersLevelExit', 0, 0, [P.ids('Areas', [s.id]), P.str('Level', 'levels/t/b.lvl'), P.str('StartID', 'from_a')])
    })
    const b = level((l) => l.addScript('LevelStart', 0, 0, [P.str('StartID', 'from_a')]))
    const files = [
      { path: 'levels/t/a.lvl', level: a },
      { path: 'levels/t/b.lvl', level: b }
    ]
    expect(checkScenario(files, { startLevels: ['levels/t/a.lvl'] })).toEqual([])
    expect(exitTargets(a)).toEqual([{ level: 'levels/t/b.lvl', startId: 'from_a', from: 'AllPlayersLevelExit#3' }])
    expect([...levelStarts(b)].sort()).toEqual(['', 'from_a'])
  })

  it('rejects duplicate ids, including a script that reuses a unit id', () => {
    const l = level((x) => x.addUnit('doodads/generic/well.unit', 0, 0))
    l.scripts.push({ ...l.scripts[0], id: l.units[0].id })
    const problems = checkScenario([{ path: 'levels/t/a.lvl', level: l }])
    expect(problems.some((p) => p.includes(`duplicate id ${l.units[0].id}`))).toBe(true)
  })

  it('rejects unknown assets but accepts the scenario files', () => {
    const l = level((x) => {
      x.addUnit('doodads/generic/nope.unit', 0, 0)
      x.addUnit('actors/npcs/t_elder.unit', 0, 0)
    })
    const problems = checkScenario([{ path: 'levels/t/a.lvl', level: l }], { ownFiles: ['actors/npcs/t_elder.unit'] })
    expect(problems).toEqual(['levels/t/a.lvl: unknown unit doodads/generic/nope.unit'])
  })

  it('rejects exits, travel and starts that land nowhere', () => {
    const l = level((x) => {
      x.addScript('AllPlayersLevelExit', 0, 0, [P.str('Level', 'levels/t/a.lvl'), P.str('StartID', 'missing')])
    })
    const problems = checkScenario([{ path: 'levels/t/a.lvl', level: l }], {
      travel: [{ id: 'w', destinations: [{ level: 'levels/t/zzz.lvl', spawnId: '' }] }],
      startLevels: ['levels/t/none.lvl']
    })
    expect(problems).toHaveLength(3)
  })

  it('wants respawn names as .lang keys, real waypoint sprites and short announcements', () => {
    const l = level((x) => {
      x.addScript('SetRespawnPoint', 0, 0, [P.str('SpawnId', ''), P.int('SpawnpointType', 1), P.str('Name', 'Town')])
      x.addScript('SetRespawnPoint', 0, 0, [P.str('SpawnId', ''), P.int('SpawnpointType', 1), P.str('Name', '.t.unknown')])
      x.addScript('SetRespawnPoint', 0, 0, [P.str('SpawnId', ''), P.int('SpawnpointType', 1), P.str('Name', '.t.town')])
      x.addScript('WaypointAdd', 0, 0, [P.str('Sprite', 'waypoint')])
      x.addScript('WaypointAdd', 0, 0, [P.str('Sprite', 'waypoint-player-ping')])
      x.addScript('AnnounceText', 0, 0, [P.str('Title', 'x'.repeat(31)), P.str('Text', 'y'.repeat(51))])
    })
    const problems = checkScenario([{ path: 'levels/t/a.lvl', level: l }], { langKeys: ['t.town'] })
    expect(problems).toHaveLength(5)
  })
})
