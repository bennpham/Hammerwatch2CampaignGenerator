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
export interface InstallPatch {
  /** scenario- and asset-relative path, e.g. `scripts/Data/Player.as` */
  file: string
  /** literal text that must occur exactly once in the user's copy */
  find: string
  replace: string
  /** one line for logs */
  note: string
}
