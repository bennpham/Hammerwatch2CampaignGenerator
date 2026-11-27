import { contextBridge } from 'electron'
import type { RendererApi } from '../shared/ipc'

const api: RendererApi = {}

contextBridge.exposeInMainWorld('api', api)
