import { contextBridge, ipcRenderer } from 'electron'
import type { AppSettings, RendererApi } from '../shared/ipc'
import type { CampaignParameters } from '../generator'

const api: RendererApi = {
  getInitialState: () => ipcRenderer.invoke('app:init'),
  generate: (params: CampaignParameters, seed?: number) => ipcRenderer.invoke('campaign:generate', params, seed),
  installToHammerwatch: () => ipcRenderer.invoke('campaign:install'),
  exportFolder: () => ipcRenderer.invoke('campaign:export-folder'),
  exportZip: () => ipcRenderer.invoke('campaign:export-zip'),
  pickHammerwatchPath: () => ipcRenderer.invoke('settings:pick-path'),
  loadParameters: () => ipcRenderer.invoke('params:load'),
  saveParameters: (params: CampaignParameters, seed?: number) => ipcRenderer.invoke('params:save', params, seed),
  saveSettings: (settings: AppSettings) => ipcRenderer.invoke('settings:save', settings)
}

contextBridge.exposeInMainWorld('api', api)
