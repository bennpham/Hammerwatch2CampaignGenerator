import type { CampaignParameters, CampaignSummary, Choice, ListOption, MultiplierOption, Preset, PresetGroup } from '../generator'

/** Contract between the Electron main process and the renderer. */

export interface AppSettings {
  /** Hammerwatch 2 install folder */
  hammerwatchPath: string
  /** keep the unpacked source (outside scenarios/) after installing */
  keepSource: boolean
}

export interface ActionResult {
  ok: boolean
  message: string
  outputPath?: string
}

export type NumberOption = { [K in keyof CampaignParameters]: CampaignParameters[K] extends number ? K : never }[keyof CampaignParameters]

/** an empty message: the user closed the file dialog */
export type LoadParametersResult = { ok: true; message: string; params: CampaignParameters; seed: number | undefined } | { ok: false; message: string }

export interface InitialState {
  settings: AppSettings
  /** the default preset's options */
  defaults: CampaignParameters
  presets: readonly Preset[]
  presetGroups: ReadonlyArray<{ id: PresetGroup; label: string }>
  /** what the list options can hold */
  choices: Readonly<Record<ListOption, readonly Choice[]>>
  /** smallest and largest value of the whole-number options */
  limits: Readonly<Record<Exclude<NumberOption, MultiplierOption>, readonly [number, number]>>
  multipliers: Readonly<Record<MultiplierOption, readonly [number, number]>>
  /** the "Endgame start" preset's start options */
  endgame: Pick<CampaignParameters, 'startLevel' | 'startTier' | 'startGold' | 'startGear'>
}

export type GenerateResponse =
  | { ok: true; scenarioId: string; seed: number; summary: CampaignSummary; fileCount: number }
  | { ok: false; errors: string[] }

export interface RendererApi {
  getInitialState(): Promise<InitialState>
  generate(params: CampaignParameters, seed?: number): Promise<GenerateResponse>
  installToHammerwatch(): Promise<ActionResult>
  exportFolder(): Promise<ActionResult>
  exportZip(): Promise<ActionResult>
  pickHammerwatchPath(): Promise<string | null>
  /** read a parameters.txt the user picks */
  loadParameters(): Promise<LoadParametersResult>
  saveParameters(params: CampaignParameters, seed?: number): Promise<ActionResult>
  saveSettings(settings: AppSettings): Promise<void>
}
