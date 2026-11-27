/** Contract between the Electron main process and the renderer. */

export interface ActionResult {
  ok: boolean
  message: string
  outputPath?: string
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RendererApi {}
