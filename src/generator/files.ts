/** A file of the scenario folder, scenario-relative. Binary files arrive base64. */
export interface GeneratedFile {
  path: string
  content: string
  encoding?: 'utf-8' | 'base64'
}

/**
 * A base-game file the scenario overrides with a small edit. The generator
 * never ships game files (CLAUDE.md invariant 8): it hands back the edit, and
 * the installer applies it to the user's own `unpacked_assets_<n>/<file>`,
 * writing the result at the same scenario-relative path.
 */
export interface FilePatch {
  kind?: 'patch'
  /** scenario- and asset-relative path, e.g. `scripts/Data/Player.as` */
  file: string
  /** literal text that must occur exactly once in the user's copy */
  find: string
  replace: string
  /** one line for logs */
  note: string
}

/**
 * A stock town: the scenery of a rectangle of an official level, read from the
 * user's own `scenarios/hammerwatch2/levels/<source>` at install time and put
 * under `overlay`, our own level with the services in it (`hw2/townImport.ts`).
 * The result replaces the generated file at `file`.
 */
export interface TownImport {
  kind: 'town'
  /** scenario-relative path of the level to replace */
  file: string
  /** level path under the official scenario's `levels/` */
  source: string
  /** the play area, in the stock level's pixels */
  area: { x0: number; y0: number; x1: number; y1: number }
  /** the generated level, as SVAL text */
  overlay: string
  /** a burning town: its houses are set on fire with our own fire unit, away from the `clear` spots */
  burn?: { clear: ReadonlyArray<{ x: number; y: number }>; fire: string }
  /** one line for logs */
  note: string
}

/** Work the installer does with the user's own game files. */
export type InstallPatch = FilePatch | TownImport
