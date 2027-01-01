import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { OpenDialogOptions, SaveDialogOptions } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import JSZip from 'jszip'
import { CHOICES, DEFAULT_PRESET, ENDGAME_START, LIMITS, MULTIPLIER_RANGES, PRESETS, PRESET_GROUPS, generateCampaign, parseParameters, renderParameters } from '../generator'
import type { CampaignParameters, GeneratedFile, InstallPatch } from '../generator'
import type { ActionResult, AppSettings, GenerateResponse, InitialState, LoadParametersResult } from '../shared/ipc'
import { applyInstallPatches, installScenario, writeScenario } from './packer'
import { loadSettings, saveSettings } from './settings'

/** The last generated campaign, kept in the main process for install/export. */
let last: { scenarioId: string; files: GeneratedFile[]; patches: InstallPatch[] } | null = null

const NOTHING = 'Generate a campaign first.'

export function registerIpcHandlers(getWindow: () => BrowserWindow | null): void {
  let settings: AppSettings = loadSettings()
  const openDialog = (opts: OpenDialogOptions) => {
    const win = getWindow()
    return win ? dialog.showOpenDialog(win, opts) : dialog.showOpenDialog(opts)
  }
  const saveDialog = (opts: SaveDialogOptions) => {
    const win = getWindow()
    return win ? dialog.showSaveDialog(win, opts) : dialog.showSaveDialog(opts)
  }

  ipcMain.handle(
    'app:init',
    (): InitialState => ({
      settings,
      defaults: DEFAULT_PRESET.params,
      presets: PRESETS,
      presetGroups: PRESET_GROUPS,
      choices: CHOICES,
      limits: LIMITS,
      multipliers: MULTIPLIER_RANGES,
      endgame: ENDGAME_START
    })
  )

  ipcMain.handle('campaign:generate', (_e, params: CampaignParameters, seed?: number): GenerateResponse => {
    const r = generateCampaign(params, seed)
    if (!r.ok) {
      last = null
      return r
    }
    last = { scenarioId: r.scenarioId, files: r.files, patches: r.patches }
    return { ok: true, scenarioId: r.scenarioId, seed: r.seed, summary: r.summary, fileCount: r.files.length }
  })

  ipcMain.handle('campaign:install', async (): Promise<ActionResult> => {
    if (last === null) return { ok: false, message: NOTHING }
    return installScenario(settings.hammerwatchPath, last.scenarioId, last.files, settings.keepSource, last.patches)
  })

  ipcMain.handle('campaign:export-folder', async (): Promise<ActionResult> => {
    if (last === null) return { ok: false, message: NOTHING }
    const files = withPatches(last, settings.hammerwatchPath)
    if (!files.ok) return files
    const pick = await openDialog({ properties: ['openDirectory', 'createDirectory'] })
    if (pick.canceled || pick.filePaths.length === 0) return { ok: false, message: 'Export cancelled.' }
    const target = join(pick.filePaths[0], last.scenarioId)
    await writeScenario(target, files.files)
    return { ok: true, message: `Exported to ${target}. Copy it into Hammerwatch 2/scenarios and run PACKAGER.exe -l ${last.scenarioId}.`, outputPath: target }
  })

  ipcMain.handle('campaign:export-zip', async (): Promise<ActionResult> => {
    if (last === null) return { ok: false, message: NOTHING }
    const files = withPatches(last, settings.hammerwatchPath)
    if (!files.ok) return files
    const pick = await saveDialog({ defaultPath: `${last.scenarioId}.zip`, filters: [{ name: 'Zip', extensions: ['zip'] }] })
    if (pick.canceled || pick.filePath === undefined) return { ok: false, message: 'Export cancelled.' }
    const zip = new JSZip()
    for (const f of files.files) zip.file(`${last.scenarioId}/${f.path}`, f.content, f.encoding === 'base64' ? { base64: true } : {})
    await writeFile(pick.filePath, await zip.generateAsync({ type: 'nodebuffer' }))
    return { ok: true, message: `Saved ${pick.filePath}.`, outputPath: pick.filePath }
  })

  const textFile = [{ name: 'Parameters', extensions: ['txt'] }]
  ipcMain.handle('params:load', async (): Promise<LoadParametersResult> => {
    const pick = await openDialog({ title: 'Load parameters', properties: ['openFile'], filters: textFile })
    if (pick.canceled || pick.filePaths.length === 0) return { ok: false, message: '' }
    try {
      const r = parseParameters(await readFile(pick.filePaths[0], 'utf-8'))
      return r.ok ? { ...r, message: `Loaded ${pick.filePaths[0]}.` } : { ok: false, message: [`${pick.filePaths[0]} wasn't loaded:`, ...r.errors].join('\n') }
    } catch (e) {
      return { ok: false, message: `Couldn't read ${pick.filePaths[0]}: ${(e as Error).message}` }
    }
  })

  ipcMain.handle('params:save', async (_e, params: CampaignParameters, seed?: number): Promise<ActionResult> => {
    const pick = await saveDialog({ title: 'Save parameters', defaultPath: 'parameters.txt', filters: textFile })
    if (pick.canceled || pick.filePath === undefined || pick.filePath === '') return { ok: false, message: '' }
    try {
      await writeFile(pick.filePath, renderParameters(params, seed))
      return { ok: true, message: `Saved ${pick.filePath}.`, outputPath: pick.filePath }
    } catch (e) {
      return { ok: false, message: `Couldn't write ${pick.filePath}: ${(e as Error).message}` }
    }
  })

  ipcMain.handle('settings:pick-path', async (): Promise<string | null> => {
    const pick = await openDialog({ title: 'Hammerwatch 2 folder', properties: ['openDirectory'] })
    return pick.canceled || pick.filePaths.length === 0 ? null : pick.filePaths[0]
  })

  ipcMain.handle('settings:save', (_e, next: AppSettings): void => {
    settings = { ...settings, ...next }
    saveSettings(settings)
  })
}

/** An export carries the install-time patches too, made from the user's install (CLAUDE.md invariant 8). */
function withPatches(
  campaign: { files: GeneratedFile[]; patches: InstallPatch[] },
  hw2Path: string
): { ok: true; files: GeneratedFile[] } | { ok: false; message: string } {
  const patched = applyInstallPatches(hw2Path, campaign.patches)
  return patched.ok ? { ok: true, files: [...campaign.files, ...patched.files] } : patched
}
