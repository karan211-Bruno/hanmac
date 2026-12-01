import { contextBridge, ipcRenderer } from 'electron'
import type {
  AiChunk,
  ExportPayload,
  HanMacAPI,
  MenuAction,
  PrintPayload,
  SaveHwpxPayload,
  SaveTooPayload
} from '../shared/types'

const api: HanMacAPI = {
  openDialog: () => ipcRenderer.invoke('dialog:open'),
  openGdocDialog: () => ipcRenderer.invoke('dialog:open-gdoc'),
  listLocalGdocs: () => ipcRenderer.invoke('file:list-local-gdocs'),
  openPath: (path: string) => ipcRenderer.invoke('file:open-path', path),
  openCloudUrl: (urlOrId: string) => ipcRenderer.invoke('file:open-cloud-url', urlOrId),
  parseBuffer: (data: ArrayBuffer, name: string) =>
    ipcRenderer.invoke('file:parse-buffer', data, name),
  analyzeFurigana: (text: string) => ipcRenderer.invoke('text:furigana', text),
  saveToo: (payload: SaveTooPayload) => ipcRenderer.invoke('file:save-too', payload),
  saveHwpx: (payload: SaveHwpxPayload) => ipcRenderer.invoke('file:save-hwpx', payload),
  saveDocx: (payload: SaveHwpxPayload) => ipcRenderer.invoke('file:save-docx', payload),
  exportFile: (payload: ExportPayload) => ipcRenderer.invoke('file:export', payload),
  printDocument: (payload: PrintPayload) => ipcRenderer.invoke('file:print', payload),
  listSystemFonts: () => ipcRenderer.invoke('system:list-fonts'),
  getSettings: () => ipcRenderer.invoke('app:get-settings'),
  setSettings: (patch) => ipcRenderer.invoke('app:set-settings', patch),
  getRecent: () => ipcRenderer.invoke('app:get-recent'),
  aiModels: (provider) => ipcRenderer.invoke('ai:models', provider),
  aiChat: (payload) => ipcRenderer.invoke('ai:chat', payload),
  aiCancel: (requestId: string) => ipcRenderer.invoke('ai:cancel', requestId),
  detectAi: () => ipcRenderer.invoke('ai:detect'),
  sendToExternalAi: (appTarget: string, promptText: string) =>
    ipcRenderer.invoke('ai:send-external', appTarget, promptText),
  onAiChunk: (callback: (chunk: AiChunk) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, chunk: AiChunk): void => callback(chunk)
    ipcRenderer.on('ai:chunk', listener)
    return () => ipcRenderer.removeListener('ai:chunk', listener)
  },
  onMenuAction: (callback: (action: MenuAction) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, action: MenuAction): void =>
      callback(action)
    ipcRenderer.on('menu:action', listener)
    return () => ipcRenderer.removeListener('menu:action', listener)
  },
  setTitle: (title: string, dirty: boolean) =>
    ipcRenderer.send('window:set-title', title, dirty),
  setFullScreen: (fullscreen: boolean) =>
    ipcRenderer.invoke('window:set-fullscreen', fullscreen),
  setKeepScreenOn: (enabled: boolean) =>
    ipcRenderer.invoke('window:set-keep-screen-on', enabled),
  confirmDiscard: () => ipcRenderer.invoke('dialog:confirm-discard'),
  showItemInFolder: (path: string) => ipcRenderer.invoke('shell:show-item', path),
  getVersion: () => ipcRenderer.invoke('app:version'),
  platform: process.platform
}

contextBridge.exposeInMainWorld('hanmac', api)
