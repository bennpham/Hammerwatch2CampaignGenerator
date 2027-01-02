import type { FilePatch } from '../files'

/**
 * Progression numbers and the XP patch (docs/discovery/progression.md).
 *
 * - The curve is `LevelExperience(L) = 1000 · L²`, cumulative, so reaching
 *   level N takes `1000 · (N-1)²` XP [VERIFIED, `PlayerRecord.as:1260`].
 * - Kill XP is multiplied by `Tweak::ExperienceScale = XPScale · …`
 *   (`Player.as:215`); quest rewards and script XP bypass it [VERIFIED].
 *   Overriding `scripts/Data/Player.as` with a patched `XPScale` works [IN-GAME, P5].
 */

export const MAX_LEVEL = 50

/** Total XP a fresh level-1 character needs to reach `level`. */
export function xpToReachLevel(level: number): number {
  return 1000 * (level - 1) ** 2
}

/** The non-Switch `XPScale` line of `scripts/Data/Player.as` (the `CONSOLE_SWITCH` one reads 1.1f). [VERIFIED, build 137] */
export const XP_SCALE_LINE = 'const float XPScale = 1.0f;'

/** An AngelScript float literal: `2.0f`, `1.5f`, `0.75f`. */
export function floatLiteral(x: number): string {
  const r = Math.round(x * 100) / 100
  return `${Number.isInteger(r) ? r.toFixed(1) : String(r)}f`
}

/** The install-time `Player.as` patch for kill XP ×`multiplier`; none at ×1. */
export function xpScalePatch(multiplier: number): FilePatch | null {
  if (multiplier === 1) return null
  return {
    file: 'scripts/Data/Player.as',
    find: XP_SCALE_LINE,
    replace: `const float XPScale = ${floatLiteral(multiplier)};`,
    note: `kill XP ×${Math.round(multiplier * 100) / 100} (XPScale 1.0f → ${floatLiteral(multiplier)})`
  }
}

/** Lines that occur once in build 137 [VERIFIED; a test checks the install]; the `CONSOLE_SWITCH` ones differ. */
export const ENEMY_HP_LINE = 'const float EnemyHPMul = 1.0f;'
export const ENEMY_CAP_LINE = 'const float EnemyPlacementAmountMaxMul = 1.0f;'
export const ENEMY_AMOUNT_LINE = 'int num = Modifiers::lerp(scheme.m_amount, randf());'

/**
 * The install-time patches for tougher and more enemies; none at ×1.
 *
 * - Health: `GetMaxHp` of every enemy, boss and allied soldier multiplies by `Tweak::EnemyHealthMul`, which is
 *   `EnemyHPMul` times the difficulty's factor (`Misc.as`).
 * - Numbers: `PlaceEnemies` rolls a pack's size from its scheme. The game's own `EnemyPlacementAmount*Mul` only
 *   move the limits per kind of enemy, so the roll is patched, and the upper limits go up with it.
 */
export function enemyScalePatches(health: number, count: number): FilePatch[] {
  const out: FilePatch[] = []
  const times = (x: number): string => `×${Math.round(x * 100) / 100}`
  if (health !== 1) {
    out.push({ file: 'scripts/Data/Misc.as', find: ENEMY_HP_LINE, replace: `const float EnemyHPMul = ${floatLiteral(health)};`, note: `enemy health ${times(health)}` })
  }
  if (count !== 1) {
    out.push({ file: 'scripts/Data/Misc.as', find: ENEMY_CAP_LINE, replace: `const float EnemyPlacementAmountMaxMul = ${floatLiteral(Math.ceil(count))};`, note: `limits per kind of enemy ${times(Math.ceil(count))}` })
    out.push({
      file: 'scripts/WorldScript/Actors/PlaceEnemies.as',
      find: ENEMY_AMOUNT_LINE,
      replace: `int num = int(Modifiers::lerp(scheme.m_amount, randf()) * ${floatLiteral(count)} + 0.5f);`,
      note: `enemies per pack ${times(count)}`
    })
  }
  return out
}

/** A quest XP reward under the XP multiplier: the patch doesn't reach quest XP, so the generator scales it. */
export function scaledQuestXp(amount: number, multiplier: number): number {
  return Math.round(amount * multiplier)
}
