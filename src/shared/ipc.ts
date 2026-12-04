import type { CampaignParameters, CampaignSummary } from '../generator'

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

export interface InitialState {
  settings: AppSettings
  defaults: CampaignParameters
  themes: Array<{ id: string; label: string }>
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
  saveSettings(settings: AppSettings): Promise<void>
}
