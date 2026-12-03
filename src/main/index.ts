import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  powerSaveBlocker,
  session,
  shell,
  type MenuItemConstructorOptions
} from 'electron'
import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import { promisify } from 'node:util'
import { parseHwp, HwpError } from './formats/hwp'
import { buildHwpx, parseHwpx, HwpxError } from './formats/hwpx'
import { chat, detectAvailableAi, listModels, sendToExternalAi } from './ai'
import {
  addRecent,
  clearRecent,
  getFullSettings,
  getPublicSettings,
  getRecent,
  updateSettings
} from './store'
import {
  detectCfbKind,
  isCfbBytes,
  parseDocBinary,
  parsePub,
  parseRtf
} from '../shared/docAndPub'
import { buildDocx, isDocxArchive, parseDocx, DocxError } from '../shared/docx'
import { buildHwp5, buildPub, buildRtfDoc } from '../shared/exportFormats'
import { buildToo, isTooBytes, parseToo } from '../shared/tooFormat'
import { buildEpub } from '../shared/epub'
import {
  parseGdocFileContent,
  resolveCloudDocumentInput,
  type GdocDescriptor
} from '../shared/googleDocs'
import {
  alignFuriganaTokens,
  analyzeFuriganaOffline,
  type FuriganaSegment,
  type FuriganaToken
} from '../shared/furigana'
import { blocksToHtml, blocksToText, escapeHtml, textToHtml } from '../shared/hwpxHtml'
import { DEFAULT_PAGE_SETUP, PAPER_MM } from '../shared/pageSetup'
import type {
  AiChatRequest,
  AiChunk,
  AiProvider,
  ExportPayload,
  ExportResult,
  LocalGdocItem,
  MenuAction,
  OpenMeta,
  OpenResult,
  PageSetupConfig,
  PrintPayload,
  SaveHwpxPayload,
  SaveResult,
  SaveTooPayload
} from '../shared/types'

const execFileAsync = promisify(execFile)

app.setName('Tooword')

let mainWindow: BrowserWindow | null = null
let pendingOpenPath: string | null = null
let isDirty = false
let sleepBlockerId: number | null = null

function updateKeepScreenOn(enabled: boolean): boolean {
  if (enabled) {
    if (sleepBlockerId === null || !powerSaveBlocker.isStarted(sleepBlockerId)) {
      sleepBlockerId = powerSaveBlocker.start('prevent-display-sleep')
    }
    return powerSaveBlocker.isStarted(sleepBlockerId)
  }
  if (sleepBlockerId !== null) {
    if (powerSaveBlocker.isStarted(sleepBlockerId)) {
      powerSaveBlocker.stop(sleepBlockerId)
    }
    sleepBlockerId = null
  }
  return false
}

const aiControllers = new Map<string, AbortController>()

app.on('open-file', (event, path) => {
  event.preventDefault()
  if (mainWindow) {
    mainWindow.webContents.send('menu:action', { type: 'open-path', path } satisfies MenuAction)
    mainWindow.show()
    mainWindow.focus()
  } else {
    pendingOpenPath = path
  }
})

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
    const path = fileFromArgv(argv)
    if (path) mainWindow.webContents.send('menu:action', { type: 'open-path', path })
  })

  app.whenReady().then(() => {
    app.setAboutPanelOptions({
      applicationName: 'Tooword',
      applicationVersion: app.getVersion(),
      copyright: 'HWP · HWPX · DOC · DOCX · 구글독스 · MS Publisher · AI 워드프로세서'
    })

    const iconPath = app.isPackaged
      ? join(process.resourcesPath, 'icon.png')
      : join(__dirname, '../../resources/icon.png')
    if (process.platform === 'darwin' && existsSync(iconPath)) {
      app.dock?.setIcon(iconPath)
    }

    registerIpc()
    createWindow()
    buildMenu()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => {
    updateKeepScreenOn(false)
    for (const controller of aiControllers.values()) controller.abort()
  })
}

function getAppIconPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(__dirname, '../../resources/icon.png')
}

function createWindow(): void {
  isDirty = false
  const iconPath = getAppIconPath()
  const win = new BrowserWindow({
    width: 1360,
    height: 920,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: '#ece9e1',
    title: 'Tooword',
    ...(process.platform !== 'darwin' && existsSync(iconPath) ? { icon: iconPath } : {}),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    acceptFirstMouse: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow = win
  win.once('ready-to-show', () => win.show())
  void win.webContents.setVisualZoomLevelLimits(1, 1)
  win.webContents.on('zoom-changed', (_event, zoomDirection) => {
    win.webContents.send('menu:action', {
      type: zoomDirection === 'in' ? 'zoom-in' : 'zoom-out'
    } satisfies MenuAction)
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    event.preventDefault()
    if (/^https?:/i.test(url)) void shell.openExternal(url)
  })

  win.on('close', (event) => {
    if (!isDirty) return
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['닫기', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '저장하지 않은 변경 사항이 있습니다.',
      detail: '그래도 창을 닫을까요? 취소를 누르고 먼저 저장할 수 있습니다.'
    })
    if (choice !== 0) event.preventDefault()
  })

  win.on('closed', () => {
    updateKeepScreenOn(false)
    mainWindow = null
    isDirty = false
  })

  win.on('leave-full-screen', () => {
    if (process.platform === 'darwin') {
      win.setWindowButtonVisibility(true)
    }
  })

  win.webContents.on('did-finish-load', () => {
    const path = pendingOpenPath ?? fileFromArgv(process.argv)
    if (path) {
      pendingOpenPath = null
      win.webContents.send('menu:action', { type: 'open-path', path } satisfies MenuAction)
    }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// MARK: - IPC

function registerIpc(): void {
  ipcMain.handle('dialog:open', async (): Promise<OpenResult | null> => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '문서 열기',
      properties: ['openFile'],
      filters: [
        {
          name: '지원하는 모든 문서',
          extensions: [
            'Too',
            'too',
            'hwp',
            'hwpx',
            'docx',
            'doc',
            'pub',
            'gdoc',
            'rtf',
            'html',
            'htm',
            'txt',
            'md',
            'markdown'
          ]
        },
        { name: 'Tooword 문서 (.Too)', extensions: ['Too', 'too'] },
        { name: '한글 문서 (HWP, HWPX)', extensions: ['hwp', 'hwpx'] },
        {
          name: 'Microsoft Word · Publisher (DOCX, DOC, PUB)',
          extensions: ['docx', 'doc', 'pub', 'rtf']
        },
        { name: 'Google Docs (.gdoc)', extensions: ['gdoc'] },
        { name: '모든 파일', extensions: ['*'] }
      ]
    })
    if (result.canceled || !result.filePaths[0]) return null
    return openFile(result.filePaths[0])
  })

  ipcMain.handle('dialog:open-gdoc', async (): Promise<OpenResult | null> => {
    if (!mainWindow) return null
    const defaultPath = findGoogleDriveRoot()
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Finder에서 Google Docs(.gdoc) 파일 열기',
      defaultPath,
      properties: ['openFile'],
      filters: [
        { name: 'Google Docs (.gdoc)', extensions: ['gdoc'] },
        {
          name: '지원하는 모든 문서',
          extensions: [
            'gdoc',
            'hwp',
            'hwpx',
            'docx',
            'doc',
            'pub',
            'rtf',
            'html',
            'htm',
            'txt',
            'md',
            'markdown'
          ]
        },
        { name: '모든 파일', extensions: ['*'] }
      ]
    })
    if (result.canceled || !result.filePaths[0]) return null
    return openFile(result.filePaths[0])
  })

  ipcMain.handle('file:list-local-gdocs', async (): Promise<LocalGdocItem[]> => {
    return listLocalGdocFiles()
  })

  ipcMain.handle('file:open-path', async (_event, path: string): Promise<OpenResult> => {
    return openFile(path)
  })

  ipcMain.handle('file:open-cloud-url', async (_event, urlOrId: string): Promise<OpenResult> => {
    const descriptor = resolveCloudDocumentInput(urlOrId)
    return fetchCloudDocument(descriptor)
  })

  ipcMain.handle(
    'file:parse-buffer',
    async (_event, data: ArrayBuffer, name: string): Promise<OpenResult> => {
      const buffer = Buffer.from(data)
      return parseBuffer(buffer, name)
    }
  )

  ipcMain.handle('text:furigana', async (_event, text: string): Promise<FuriganaSegment[]> => {
    return analyzeJapaneseFurigana(text)
  })

  ipcMain.handle(
    'file:save-too',
    async (_event, payload: SaveTooPayload): Promise<SaveResult | null> => {
      const bytes = buildToo(payload.blocks, payload.html, payload.title)
      let target = payload.defaultPath ?? null
      if (target && !/\.too$/i.test(target)) target = null

      if (!target || payload.forceDialog) {
        if (!mainWindow) return null
        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'Tooword 문서(.Too)로 저장',
          defaultPath: target ?? `${safeFileName(payload.title) || '제목 없음'}.Too`,
          filters: [{ name: 'Tooword 문서 (.Too)', extensions: ['Too', 'too'] }]
        })
        if (result.canceled || !result.filePath) return null
        target = result.filePath
      }

      if (!/\.too$/i.test(target)) target += '.Too'
      await writeFile(target, Buffer.from(bytes))
      addRecent(target)
      buildMenu()
      return { path: target, name: basename(target) }
    }
  )

  ipcMain.handle(
    'file:save-hwpx',
    async (_event, payload: SaveHwpxPayload): Promise<SaveResult | null> => {
      const buffer = await buildHwpx(payload.blocks, payload.title)
      let target = payload.defaultPath ?? null
      if (target && /\.(too|hwp|doc|pub|gdoc)$/i.test(target)) target = null

      if (!target || payload.forceDialog) {
        if (!mainWindow) return null
        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'HWPX로 저장',
          defaultPath: target ?? `${safeFileName(payload.title) || '제목 없음'}.hwpx`,
          filters: [{ name: '한글 문서 (HWPX)', extensions: ['hwpx'] }]
        })
        if (result.canceled || !result.filePath) return null
        target = result.filePath
      }

      if (!/\.hwpx$/i.test(target)) target += '.hwpx'
      await writeFile(target, buffer)
      addRecent(target)
      buildMenu()
      return { path: target, name: basename(target) }
    }
  )

  ipcMain.handle(
    'file:save-docx',
    async (_event, payload: SaveHwpxPayload): Promise<SaveResult | null> => {
      const bytes = await buildDocx(payload.blocks, payload.title)
      let target = payload.defaultPath ?? null
      if (target && /\.(too|hwp|hwpx|doc|pub|gdoc)$/i.test(target)) target = null

      if (!target || payload.forceDialog) {
        if (!mainWindow) return null
        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'Word 문서(DOCX)로 저장',
          defaultPath: target ?? `${safeFileName(payload.title) || '제목 없음'}.docx`,
          filters: [{ name: 'Microsoft Word 문서 (DOCX)', extensions: ['docx'] }]
        })
        if (result.canceled || !result.filePath) return null
        target = result.filePath
      }

      if (!/\.docx$/i.test(target)) target += '.docx'
      await writeFile(target, Buffer.from(bytes))
      addRecent(target)
      buildMenu()
      return { path: target, name: basename(target) }
    }
  )

  ipcMain.handle(
    'file:export',
    async (_event, payload: ExportPayload): Promise<ExportResult | null> => {
      if (!mainWindow) return null
      const baseTitle = safeFileName(payload.title) || '제목 없음'
      const hasApplePages = process.platform === 'darwin' && existsSync('/Applications/Pages.app')

      let dialogTitle = '다른 포맷으로 저장하기'
      let extension = 'txt'
      let filterName = '텍스트 문서'
      let defaultPath = payload.defaultPath ?? `${baseTitle}.txt`

      switch (payload.kind) {
        case 'hwp':
          dialogTitle = '다른 포맷으로 저장: HWP (한글)'
          extension = 'hwp'
          filterName = '한글 문서 (HWP 5.0)'
          defaultPath = payload.defaultPath ?? `${baseTitle}.hwp`
          break
        case 'hwpx':
          dialogTitle = '다른 포맷으로 저장: HWPX (한글 표준)'
          extension = 'hwpx'
          filterName = '한글 표준 문서 (HWPX)'
          defaultPath = payload.defaultPath ?? `${baseTitle}.hwpx`
          break
        case 'doc':
          dialogTitle = '다른 포맷으로 저장: Word 97-2004 (DOC)'
          extension = 'doc'
          filterName = 'Microsoft Word 97-2004 문서 (DOC)'
          defaultPath = payload.defaultPath ?? `${baseTitle}.doc`
          break
        case 'docx':
          dialogTitle = '다른 포맷으로 저장: Microsoft Word (DOCX)'
          extension = 'docx'
          filterName = 'Microsoft Word 문서 (DOCX)'
          defaultPath = payload.defaultPath ?? `${baseTitle}.docx`
          break
        case 'gdoc':
          dialogTitle = '다른 포맷으로 저장: 구글독스 (Google Docs 호환)'
          extension = 'docx'
          filterName = 'Google Docs 호환 문서 (DOCX)'
          defaultPath = join(findGoogleDriveRoot(), `${baseTitle} (Google Docs).docx`)
          break
        case 'pages':
          dialogTitle = hasApplePages
            ? '다른 포맷으로 저장: 맥 페이지스 (Apple Pages)'
            : '다른 포맷으로 저장: 맥 페이지스 (Apple Pages 호환)'
          extension = hasApplePages ? 'pages' : 'docx'
          filterName = hasApplePages
            ? 'Apple Pages 문서 (.pages)'
            : 'Apple Pages 호환 문서 (DOCX)'
          defaultPath = hasApplePages
            ? `${baseTitle}.pages`
            : `${baseTitle} (Pages용).docx`
          break
        case 'pub':
          dialogTitle = '다른 포맷으로 저장: Microsoft Publisher (.pub)'
          extension = 'pub'
          filterName = 'Microsoft Publisher 문서 (PUB)'
          defaultPath = payload.defaultPath ?? `${baseTitle}.pub`
          break
        case 'epub':
          dialogTitle = 'EPUB 전자책으로 저장 (Apple Books)'
          extension = 'epub'
          filterName = 'EPUB 전자책 (EPUB)'
          defaultPath = payload.defaultPath ?? `${baseTitle}.epub`
          break
        case 'pdf':
          dialogTitle = 'PDF로 저장'
          extension = 'pdf'
          filterName = 'PDF 문서'
          defaultPath = payload.defaultPath ?? `${baseTitle}.pdf`
          break
        case 'html':
          dialogTitle = '웹 페이지(HTML)로 저장'
          extension = 'html'
          filterName = 'HTML 문서'
          defaultPath = payload.defaultPath ?? `${baseTitle}.html`
          break
        case 'markdown':
          dialogTitle = 'Markdown으로 저장'
          extension = 'md'
          filterName = 'Markdown 문서'
          defaultPath = payload.defaultPath ?? `${baseTitle}.md`
          break
        default:
          dialogTitle = '일반 텍스트로 저장'
          extension = 'txt'
          filterName = '텍스트 문서'
          defaultPath = payload.defaultPath ?? `${baseTitle}.txt`
          break
      }

      const result = await dialog.showSaveDialog(mainWindow, {
        title: dialogTitle,
        defaultPath,
        filters: [{ name: filterName, extensions: [extension] }]
      })
      if (result.canceled || !result.filePath) return null
      let target = result.filePath
      if (!target.toLowerCase().endsWith(`.${extension}`)) {
        target += `.${extension}`
      }

      if (payload.kind === 'pdf') {
        await exportPdf(target, payload.title, payload.html ?? '')
      } else if (payload.kind === 'hwp') {
        const bytes = buildHwp5(payload.blocks ?? [], payload.title)
        await writeFile(target, Buffer.from(bytes))
      } else if (payload.kind === 'hwpx') {
        const buffer = await buildHwpx(payload.blocks ?? [], payload.title)
        await writeFile(target, buffer)
      } else if (payload.kind === 'doc') {
        const docBuf = await buildDocWithMacTextUtil(payload.html ?? '', payload.title)
        if (docBuf) {
          await writeFile(target, docBuf)
        } else {
          const rtfBytes = buildRtfDoc(payload.blocks ?? [], payload.title)
          await writeFile(target, Buffer.from(rtfBytes))
        }
      } else if (payload.kind === 'docx' || payload.kind === 'gdoc') {
        const bytes = await buildDocx(payload.blocks ?? [], payload.title)
        await writeFile(target, Buffer.from(bytes))
      } else if (payload.kind === 'pages') {
        const docxBytes = await buildDocx(payload.blocks ?? [], payload.title)
        if (hasApplePages && /\.pages$/i.test(target)) {
          const ok = await convertDocxToPagesWithAppleScript(Buffer.from(docxBytes), target)
          if (!ok) {
            const fallbackTarget = target.replace(/\.pages$/i, ' (Pages용).docx')
            await writeFile(fallbackTarget, Buffer.from(docxBytes))
            target = fallbackTarget
          }
        } else {
          await writeFile(target, Buffer.from(docxBytes))
        }
      } else if (payload.kind === 'pub') {
        const bytes = buildPub(payload.blocks ?? [], payload.title)
        await writeFile(target, Buffer.from(bytes))
      } else if (payload.kind === 'epub') {
        const bytes = await buildEpub(payload.title, payload.html ?? '')
        await writeFile(target, Buffer.from(bytes))
      } else {
        const content =
          payload.kind === 'html'
            ? payload.html ?? ''
            : payload.kind === 'markdown'
              ? payload.text ?? ''
              : payload.text ?? ''
        await writeFile(target, content, 'utf8')
      }

      addRecent(target)
      buildMenu()
      return { path: target }
    }
  )

  ipcMain.handle('file:print', async (_event, payload: PrintPayload): Promise<boolean> => {
    return printWithNativeDialog(payload.title, payload.html, payload.pageSetup)
  })

  ipcMain.handle('system:list-fonts', async (): Promise<string[]> => {
    return listInstalledSystemFonts()
  })

  ipcMain.handle('app:get-settings', () => getPublicSettings())
  ipcMain.handle('app:set-settings', (_event, patch) => updateSettings(patch))
  ipcMain.handle('app:get-recent', () => getRecent())
  ipcMain.handle('app:version', () => app.getVersion())

  ipcMain.handle('ai:models', async (_event, provider: AiProvider) => {
    return listModels(provider, getFullSettings())
  })

  ipcMain.handle('ai:chat', async (event, request: AiChatRequest): Promise<string> => {
    const controller = new AbortController()
    aiControllers.set(request.requestId, controller)
    const send = (chunk: AiChunk): void => {
      if (!event.sender.isDestroyed()) event.sender.send('ai:chunk', chunk)
    }

    try {
      const text = await chat(request, getFullSettings(), send, controller.signal)
      send({ requestId: request.requestId, done: true })
      return text
    } catch (error) {
      if (controller.signal.aborted) {
        send({ requestId: request.requestId, done: true, aborted: true })
        return ''
      }
      const message = error instanceof Error ? error.message : String(error)
      send({ requestId: request.requestId, error: message, done: true })
      throw new Error(message)
    } finally {
      aiControllers.delete(request.requestId)
    }
  })

  ipcMain.handle('ai:cancel', (_event, requestId: string) => {
    aiControllers.get(requestId)?.abort()
  })

  ipcMain.handle('ai:detect', async () => {
    return detectAvailableAi(getFullSettings())
  })

  ipcMain.handle('ai:send-external', async (_event, appTarget: string, promptText: string) => {
    return sendToExternalAi(appTarget, promptText)
  })

  ipcMain.handle('dialog:confirm-discard', async (): Promise<boolean> => {
    if (!mainWindow) return true
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['저장 안 함', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '저장하지 않은 변경 사항이 있습니다.',
      detail: '계속하면 현재 문서의 변경 사항이 사라집니다.'
    })
    return result.response === 0
  })

  ipcMain.handle('shell:show-item', (_event, path: string) => {
    shell.showItemInFolder(path)
  })

  ipcMain.on('window:set-title', (event, title: string, dirty: boolean) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    isDirty = dirty
    win.setTitle(`${title}${dirty ? ' — 수정됨' : ''} — Tooword`)
    win.setDocumentEdited(dirty)
  })

  ipcMain.handle('window:set-fullscreen', (event, fullscreen: boolean): boolean => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow
    if (!win) return false
    const target = Boolean(fullscreen)
    if (win.isFullScreen() !== target) {
      win.setFullScreen(target)
    }
    if (process.platform === 'darwin') {
      win.setWindowButtonVisibility(!target)
    }
    return win.isFullScreen()
  })

  ipcMain.handle('window:set-keep-screen-on', (_event, enabled: boolean): boolean => {
    return updateKeepScreenOn(Boolean(enabled))
  })
}

// MARK: - 파일 열기

async function openFile(path: string): Promise<OpenResult> {
  const buffer = await readFile(path)
  const result = await parseBuffer(buffer, basename(path), extname(path).toLowerCase())
  result.path = path
  addRecent(path)
  buildMenu()
  return result
}

async function convertWithMacTextUtil(
  buffer: Buffer,
  ext: string
): Promise<{ html: string; text: string } | null> {
  if (process.platform !== 'darwin' || !existsSync('/usr/bin/textutil')) return null
  let tempDir: string | null = null
  try {
    tempDir = await mkdtemp(join(tmpdir(), 'hanmac-doc-'))
    const inputPath = join(tempDir, `input${ext}`)
    const htmlPath = join(tempDir, 'output.html')
    const txtPath = join(tempDir, 'output.txt')
    await writeFile(inputPath, buffer)
    await execFileAsync('/usr/bin/textutil', ['-convert', 'html', '-output', htmlPath, inputPath])
    await execFileAsync('/usr/bin/textutil', ['-convert', 'txt', '-output', txtPath, inputPath])
    const rawHtml = await readFile(htmlPath, 'utf8')
    const text = (await readFile(txtPath, 'utf8')).trim()
    const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
    const bodyHtml = (bodyMatch ? bodyMatch[1] : rawHtml).trim()
    if (!text && !bodyHtml) return null
    return { html: bodyHtml, text }
  } catch {
    return null
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}

async function buildDocWithMacTextUtil(bodyHtml: string, title: string): Promise<Buffer | null> {
  if (process.platform !== 'darwin' || !existsSync('/usr/bin/textutil')) return null
  let tempDir: string | null = null
  try {
    tempDir = await mkdtemp(join(tmpdir(), 'tooword-doc-out-'))
    const htmlPath = join(tempDir, 'input.html')
    const docPath = join(tempDir, 'output.doc')
    const fullHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${escapeHtml(
      title || 'Tooword'
    )}</title></head><body>${bodyHtml}</body></html>`
    await writeFile(htmlPath, fullHtml, 'utf8')
    await execFileAsync('/usr/bin/textutil', [
      '-convert',
      'doc',
      '-inputencoding',
      'UTF-8',
      '-output',
      docPath,
      htmlPath
    ])
    return await readFile(docPath)
  } catch {
    return null
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}

async function convertDocxToPagesWithAppleScript(
  docxBuffer: Buffer,
  targetPagesPath: string
): Promise<boolean> {
  if (process.platform !== 'darwin' || !existsSync('/Applications/Pages.app')) return false
  let tempDir: string | null = null
  try {
    tempDir = await mkdtemp(join(tmpdir(), 'tooword-pages-'))
    const tempDocx = join(tempDir, 'source.docx')
    await writeFile(tempDocx, docxBuffer)
    const esc = (p: string): string => p.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    const script = `
      tell application "Pages"
        set srcDoc to open POSIX file "${esc(tempDocx)}"
        save srcDoc in POSIX file "${esc(targetPagesPath)}"
        close srcDoc saving no
      end tell
    `
    await execFileAsync('/usr/bin/osascript', ['-e', script], { timeout: 20000 })
    return existsSync(targetPagesPath)
  } catch {
    return false
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}

async function fetchCloudDocument(descriptor: GdocDescriptor): Promise<OpenResult> {
  const cloudSession = session.fromPartition('persist:hanmac-cloud')
  const candidateUrls =
    descriptor.kind === 'gdoc'
      ? [
          descriptor.docxExportUrl!,
          descriptor.htmlExportUrl!,
          descriptor.txtExportUrl!
        ].filter(Boolean)
      : [descriptor.directDownloadUrl]

  for (const url of candidateUrls) {
    try {
      const response = await cloudSession.fetch(url, { redirect: 'follow' })
      if (!response.ok) continue
      const finalUrl = response.url || url
      if (/accounts\.google\.com|login\.live\.com|login\.microsoftonline\.com/i.test(finalUrl)) {
        continue
      }
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
      const arrayBuf = await response.arrayBuffer()
      const buf = Buffer.from(arrayBuf)
      if (buf.length === 0) continue

      const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b
      if (isZip && (await isDocxArchive(buf))) {
        const parsed = await parseDocx(buf)
        const text = blocksToText(parsed.blocks)
        const docTitle = descriptor.title || parsed.title || '구글독스 문서'
        return {
          path: null,
          name: `${docTitle}`,
          kind: descriptor.kind === 'gdoc' ? 'gdoc' : 'docx',
          html: blocksToHtml(parsed.blocks),
          text,
          meta: {
            format:
              descriptor.kind === 'gdoc'
                ? 'Google Docs (DOCX 변환)'
                : 'Microsoft 온라인 문서 (DOCX)',
            sections: parsed.sections,
            chars: text.length,
            warning:
              descriptor.kind === 'gdoc'
                ? 'Google Docs 문서를 서식·표와 함께 불러왔습니다. 편집 후 HWPX 또는 DOCX로 저장할 수 있습니다.'
                : '온라인 공유 문서를 불러왔습니다. 편집 후 HWPX 또는 DOCX로 저장할 수 있습니다.'
          }
        }
      }

      // Check if it's another binary format (HWP, HWPX, DOC, PUB)
      if (isZip || isCfbBytes(buf)) {
        const fallbackName = descriptor.title || '온라인 문서'
        return parseBuffer(buf, fallbackName)
      }

      if (contentType.includes('text/html') && url.includes('format=html')) {
        const htmlText = buf.toString('utf8')
        if (!/<input[^>]+type=["']password["']/i.test(htmlText)) {
          const bodyMatch = htmlText.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
          const bodyHtml = bodyMatch ? bodyMatch[1] : htmlText
          const plain = stripHtml(bodyHtml)
          const docTitle = descriptor.title || '구글독스 문서'
          return {
            path: null,
            name: docTitle,
            kind: 'gdoc',
            html: bodyHtml,
            text: plain,
            meta: {
              format: 'Google Docs (HTML)',
              chars: plain.length,
              warning:
                'Google Docs 문서를 불러왔습니다. 편집 후 HWPX 또는 DOCX로 저장할 수 있습니다.'
            }
          }
        }
      }

      if (contentType.includes('text/plain') && url.includes('format=txt')) {
        const plain = buf.toString('utf8')
        const docTitle = descriptor.title || '구글독스 문서'
        return {
          path: null,
          name: docTitle,
          kind: 'gdoc',
          html: textToHtml(plain),
          text: plain,
          meta: {
            format: 'Google Docs (텍스트)',
            chars: plain.length,
            warning:
              'Google Docs 문서를 불러왔습니다. 편집 후 HWPX 또는 DOCX로 저장할 수 있습니다.'
          }
        }
      }
    } catch {
      // try next or interactive login
    }
  }

  // 비공개 Google Docs / OneDrive 문서인 경우 로그인 팝업을 통해 다운로드 시도
  return fetchCloudDocumentInteractive(descriptor)
}

async function fetchCloudDocumentInteractive(descriptor: GdocDescriptor): Promise<OpenResult> {
  return new Promise<OpenResult>((resolve, reject) => {
    const authWin = new BrowserWindow({
      width: 520,
      height: 680,
      parent: mainWindow ?? undefined,
      modal: false,
      title:
        descriptor.kind === 'gdoc'
          ? 'Google Docs 로그인하여 문서 불러오기'
          : '온라인 문서 불러오기',
      webPreferences: {
        partition: 'persist:hanmac-cloud',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    let settled = false
    const cloudSession = authWin.webContents.session
    const targetUrl = descriptor.docxExportUrl ?? descriptor.directDownloadUrl

    const handleDownload = (
      _event: Electron.Event,
      item: Electron.DownloadItem
    ): void => {
      const tempPath = join(tmpdir(), `hanmac-cloud-${Date.now()}-${item.getFilename()}`)
      item.setSavePath(tempPath)
      item.once('done', async (_e, state) => {
        if (settled) return
        settled = true
        cloudSession.removeListener('will-download', handleDownload)
        if (!authWin.isDestroyed()) authWin.close()
        if (state !== 'completed') {
          reject(new Error('클라우드 문서 다운로드가 취소되었거나 실패했습니다.'))
          return
        }
        try {
          const buf = await readFile(tempPath)
          await rm(tempPath, { force: true }).catch(() => undefined)
          const parsed = await parseBuffer(
            buf,
            descriptor.title ? `${descriptor.title}.docx` : item.getFilename()
          )
          if (descriptor.kind === 'gdoc') {
            parsed.kind = 'gdoc'
            parsed.name = descriptor.title || parsed.name.replace(/\.docx$/i, '')
            parsed.meta.format = 'Google Docs'
            parsed.meta.warning =
              'Google Docs 문서를 서식·표와 함께 불러왔습니다. 편집 후 HWPX 또는 DOCX로 저장할 수 있습니다.'
          }
          resolve(parsed)
        } catch (err) {
          reject(err)
        }
      })
    }

    cloudSession.on('will-download', handleDownload)

    authWin.on('closed', () => {
      cloudSession.removeListener('will-download', handleDownload)
      if (!settled) {
        settled = true
        reject(
          new Error(
            '비공개 클라우드 문서여서 로그인이 필요합니다. 문서 공유 설정을 "링크가 있는 모든 사용자"로 바꾸거나 로그인 창에서 로그인을 완료해 주세요.'
          )
        )
      }
    })

    void authWin.loadURL(targetUrl)
  })
}

async function parseBuffer(
  buffer: Buffer,
  name: string,
  extension = extname(name).toLowerCase()
): Promise<OpenResult> {
  // 0. Native Tooword (.Too / .too) format
  if (extension === '.too' || isTooBytes(buffer)) {
    const parsed = parseToo(buffer, name)
    return {
      path: null,
      name,
      kind: 'too',
      html: parsed.html,
      text: parsed.text,
      meta: {
        format: 'Tooword (.Too)',
        version: parsed.version,
        chars: parsed.text.length
      }
    }
  }

  // 1. Google Docs (.gdoc) shortcut file
  if (extension === '.gdoc') {
    const rawText = decodeText(buffer)
    const descriptor = parseGdocFileContent(rawText, name)
    return fetchCloudDocument(descriptor)
  }

  const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b
  const isCfb = isCfbBytes(buffer)

  // 2. ZIP-based formats: DOCX vs HWPX
  if (isZip || extension === '.docx' || extension === '.hwpx') {
    const looksLikeDocx =
      extension === '.docx' || (isZip && extension !== '.hwpx' && (await isDocxArchive(buffer)))

    if (looksLikeDocx) {
      try {
        const parsed = await parseDocx(buffer)
        const text = blocksToText(parsed.blocks)
        return {
          path: null,
          name,
          kind: 'docx',
          html: blocksToHtml(parsed.blocks),
          text,
          meta: {
            format: 'DOCX (Word)',
            sections: parsed.sections,
            chars: text.length
          }
        }
      } catch (error) {
        if (error instanceof DocxError) throw new Error(error.message)
        throw error
      }
    }

    if (isZip || extension === '.hwpx') {
      try {
        const parsed = await parseHwpx(buffer)
        const text = blocksToText(parsed.blocks)
        return {
          path: null,
          name,
          kind: 'hwpx',
          html: blocksToHtml(parsed.blocks),
          text,
          meta: {
            format: 'HWPX',
            sections: parsed.sections,
            chars: text.length
          }
        }
      } catch (error) {
        if (error instanceof HwpxError) throw new Error(error.message)
        throw error
      }
    }
  }

  // 3. OLE2 CFB formats: HWP 5.0 vs Microsoft Word (.doc) vs Microsoft Publisher (.pub)
  if (isCfb || extension === '.hwp' || extension === '.doc' || extension === '.pub') {
    const cfbKind = isCfb ? detectCfbKind(buffer) : 'unknown'

    // 3a. Microsoft Publisher (.pub)
    if (cfbKind === 'pub' || extension === '.pub') {
      const parsed = parsePub(buffer)
      return {
        path: null,
        name,
        kind: 'pub',
        html: blocksToHtml(parsed.blocks),
        text: parsed.text,
        meta: {
          format: 'MS Publisher (.pub)',
          sections: parsed.sections,
          chars: parsed.text.length,
          warning:
            'Microsoft Publisher(.pub) 발행물에서 텍스트와 표 구조를 불러왔습니다. 편집 후 HWPX 또는 DOCX로 저장할 수 있습니다.'
        }
      }
    }

    // 3b. Microsoft Word 97-2004 (.doc)
    if (cfbKind === 'doc' || (extension === '.doc' && cfbKind !== 'hwp')) {
      try {
        const parsed = parseDocBinary(buffer)
        return {
          path: null,
          name,
          kind: 'doc',
          html: blocksToHtml(parsed.blocks),
          text: parsed.text,
          meta: {
            format: parsed.format,
            chars: parsed.text.length,
            warning:
              '구형 Word(.doc) 문서를 불러왔습니다. 편집 후 표준 DOCX 또는 HWPX 형식으로 저장할 수 있습니다.'
          }
        }
      } catch (docErr) {
        const converted = await convertWithMacTextUtil(buffer, '.doc')
        if (converted) {
          return {
            path: null,
            name,
            kind: 'doc',
            html: converted.html,
            text: converted.text,
            meta: {
              format: 'DOC (Word)',
              chars: converted.text.length,
              warning:
                '구형 Word(.doc) 문서를 불러왔습니다. 편집 후 표준 DOCX 또는 HWPX 형식으로 저장할 수 있습니다.'
            }
          }
        }
        throw docErr
      }
    }

    // 3c. HWP 5.0 / 3.0
    try {
      const parsed = parseHwp(buffer)
      const meta: OpenMeta = {
        format: parsed.version.startsWith('3.') ? 'HWP 3.0' : 'HWP 5.0',
        version: parsed.version,
        compressed: parsed.compressed,
        encrypted: parsed.encrypted,
        sections: parsed.sections,
        chars: parsed.text.length,
        usedPreview: parsed.usedPreview,
        warning: parsed.usedPreview
          ? '배포용(ViewText) 또는 특수 HWP 문서여서 미리보기 텍스트로 불러왔습니다. 저장은 HWPX 또는 DOCX 형식으로 됩니다.'
          : '구형 HWP 문서를 서식·표와 함께 불러왔습니다. 편집 후 저장하면 표준 HWPX 또는 DOCX 형식으로 저장됩니다.'
      }
      return {
        path: null,
        name,
        kind: 'hwp',
        html: blocksToHtml(parsed.blocks),
        text: parsed.text,
        meta
      }
    } catch (error) {
      if (error instanceof HwpError) throw new Error(error.message)
      throw error
    }
  }

  // 4. RTF (.rtf)
  if (extension === '.rtf' || buffer.subarray(0, 16).toString('ascii').trimStart().startsWith('{\\rtf')) {
    const converted = await convertWithMacTextUtil(buffer, '.rtf')
    if (converted) {
      return {
        path: null,
        name,
        kind: 'rtf',
        html: converted.html,
        text: converted.text,
        meta: { format: 'RTF', chars: converted.text.length }
      }
    }
    const parsed = parseRtf(buffer.toString('ascii'))
    return {
      path: null,
      name,
      kind: 'rtf',
      html: blocksToHtml(parsed.blocks),
      text: parsed.text,
      meta: { format: 'RTF', chars: parsed.text.length }
    }
  }

  if (extension === '.html' || extension === '.htm') {
    const html = decodeText(buffer)
    const text = stripHtml(html)
    return {
      path: null,
      name,
      kind: 'html',
      html,
      text,
      meta: { format: 'HTML', chars: text.length }
    }
  }

  if (extension === '.md' || extension === '.markdown') {
    const text = decodeText(buffer)
    return {
      path: null,
      name,
      kind: 'markdown',
      html: textToHtml(text),
      text,
      meta: { format: 'Markdown', chars: text.length }
    }
  }

  if (extension === '.txt' || extension === '') {
    const text = decodeText(buffer)
    return {
      path: null,
      name,
      kind: 'text',
      html: textToHtml(text),
      text,
      meta: { format: '텍스트', chars: text.length }
    }
  }

  throw new Error(`지원하지 않는 파일 형식입니다: ${extension || name}`)
}

function decodeText(buffer: Buffer): string {
  const utf8 = buffer.toString('utf8')
  const replacementCount = (utf8.match(/\uFFFD/g) ?? []).length
  if (replacementCount === 0) return utf8
  try {
    return new TextDecoder('euc-kr').decode(buffer)
  } catch {
    return utf8
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function analyzeJapaneseFurigana(text: string): Promise<FuriganaSegment[]> {
  if (!text) return []
  const helperPath = app.isPackaged
    ? join(process.resourcesPath, 'furigana-helper')
    : join(__dirname, '../../resources/furigana-helper')

  if (process.platform === 'darwin' && existsSync(helperPath)) {
    try {
      const tokens = await new Promise<FuriganaToken[]>((resolve, reject) => {
        const child = execFile(
          helperPath,
          [],
          { timeout: 4000, maxBuffer: 2 * 1024 * 1024 },
          (err, stdout) => {
            if (err) {
              reject(err)
              return
            }
            try {
              resolve(JSON.parse(stdout) as FuriganaToken[])
            } catch (parseErr) {
              reject(parseErr)
            }
          }
        )
        child.stdin?.write(text, 'utf8')
        child.stdin?.end()
      })
      if (Array.isArray(tokens) && tokens.length > 0) {
        return alignFuriganaTokens(tokens)
      }
    } catch {
      // fall through to offline dictionary
    }
  }
  return analyzeFuriganaOffline(text)
}

function findGoogleDriveRoot(): string {
  const cloudStorage = join(homedir(), 'Library', 'CloudStorage')
  if (existsSync(cloudStorage)) {
    try {
      const entries = readdirSync(cloudStorage)
      const gdriveDir = entries.find((name) => name.startsWith('GoogleDrive-'))
      if (gdriveDir) {
        const base = join(cloudStorage, gdriveDir)
        for (const sub of ['내 드라이브', 'My Drive']) {
          const candidate = join(base, sub)
          if (existsSync(candidate)) return candidate
        }
        return base
      }
    } catch {
      // ignore
    }
    return cloudStorage
  }
  return app.getPath('documents')
}

async function listLocalGdocFiles(): Promise<LocalGdocItem[]> {
  const paths: string[] = []
  if (process.platform === 'darwin') {
    try {
      const { stdout } = await execFileAsync('/usr/bin/mdfind', [
        "kMDItemFSName == '*.gdoc'"
      ])
      for (const line of stdout.split('\n')) {
        const p = line.trim()
        if (p && existsSync(p)) paths.push(p)
      }
    } catch {
      // fallback below
    }
  }

  if (paths.length === 0) {
    const root = findGoogleDriveRoot()
    try {
      for (const entry of readdirSync(root)) {
        if (/\.gdoc$/i.test(entry)) {
          paths.push(join(root, entry))
        }
      }
    } catch {
      // ignore
    }
  }

  const withMtime = await Promise.all(
    paths.slice(0, 60).map(async (p) => {
      try {
        const s = await stat(p)
        return { path: p, mtime: s.mtimeMs }
      } catch {
        return { path: p, mtime: 0 }
      }
    })
  )

  withMtime.sort((a, b) => b.mtime - a.mtime)
  return withMtime.slice(0, 20).map(({ path }) => ({
    name: basename(path),
    path,
    dir: dirname(path)
  }))
}

function safeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 80)
}

function fileFromArgv(argv: string[]): string | null {
  for (const arg of argv.slice(1)) {
    if (arg.startsWith('-')) continue
    if (!/\.(too|hwp|hwpx|docx?|pub|gdoc|rtf|html?|txt|md|markdown)$/i.test(arg)) continue
    if (existsSync(arg)) return arg
  }
  return null
}

// MARK: - 시스템 폰트 목록 및 네이티브 인쇄 / PDF

let cachedSystemFonts: string[] | null = null

async function listInstalledSystemFonts(): Promise<string[]> {
  if (cachedSystemFonts && cachedSystemFonts.length > 0) return cachedSystemFonts
  try {
    if (process.platform === 'darwin') {
      const { stdout } = await execFileAsync('/usr/bin/atsutil', ['fonts', '-list'], {
        maxBuffer: 8 * 1024 * 1024,
        timeout: 4000
      })
      const lines = stdout.split(/\r?\n/)
      let inFamilies = false
      const set = new Set<string>()
      for (const line of lines) {
        if (/^System Families:/i.test(line)) {
          inFamilies = true
          continue
        }
        if (!inFamilies) continue
        const name = line.trim()
        if (name && !name.startsWith('.')) set.add(name)
      }
      cachedSystemFonts = Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'))
      return cachedSystemFonts
    }
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Add-Type -AssemblyName System.Drawing; (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }'
        ],
        { maxBuffer: 8 * 1024 * 1024, timeout: 6000 }
      )
      const set = new Set(
        stdout
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && !s.startsWith('@'))
      )
      cachedSystemFonts = Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'))
      return cachedSystemFonts
    }
    const { stdout } = await execFileAsync('fc-list', [':', 'family'], {
      maxBuffer: 8 * 1024 * 1024,
      timeout: 4000
    })
    const set = new Set<string>()
    for (const line of stdout.split(/\r?\n/)) {
      for (const part of line.split(',')) {
        const name = part.trim()
        if (name) set.add(name)
      }
    }
    cachedSystemFonts = Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'))
    return cachedSystemFonts
  } catch {
    return []
  }
}

function resolveMacPrintHelper(): string | null {
  const candidates = [
    join(process.resourcesPath, 'tooword-print'),
    join(__dirname, '../../resources/tooword-print'),
    join(app.getAppPath(), 'resources/tooword-print')
  ]
  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return null
}

async function printWithNativeDialog(
  title: string,
  bodyHtml: string,
  pageSetup?: PageSetupConfig
): Promise<boolean> {
  const setup = pageSetup ?? DEFAULT_PAGE_SETUP
  const tempDir = await mkdtemp(join(tmpdir(), 'tooword-print-'))
  const htmlFile = join(tempDir, 'document.html')
  const safeJobTitle = (title || 'Tooword').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Tooword'
  const document = pdfDocument(safeJobTitle, bodyHtml, setup)
  await writeFile(htmlFile, document, 'utf-8')

  // macOS: 정식 네이티브 NSPrintPanel (프린터가 0대여도 프린터 추가·AirPrint·PDF 저장 포함 전체 인쇄 대화상자 표시)
  if (process.platform === 'darwin') {
    const helper = resolveMacPrintHelper()
    const pdfFile = join(tempDir, `${safeJobTitle}.pdf`)
    const renderWin = new BrowserWindow({
      show: false,
      width: 820,
      height: 1123,
      webPreferences: {
        sandbox: true,
        contextIsolation: true
      }
    })
    try {
      await renderWin.loadFile(htmlFile)
      await new Promise((resolve) => setTimeout(resolve, 240))
      const pdfBytes = await renderWin.webContents.printToPDF({
        printBackground: true,
        landscape: setup.orientation === 'landscape',
        preferCSSPageSize: true
      })
      await writeFile(pdfFile, pdfBytes)
    } finally {
      renderWin.destroy()
    }

    if (helper) {
      let openedInViewer = false
      try {
        await execFileAsync(helper, [pdfFile, safeJobTitle, setup.orientation], {
          timeout: 0
        })
        return true
      } catch (err: unknown) {
        const code = (err as { code?: number | string } | null)?.code
        if (code === 2) {
          // 사용자가 인쇄 대화상자에서 '취소' 클릭
          return false
        }
        // 헬퍼 실행 실패 시 미리보기로 열어 인쇄 가능하도록 안전 폴백
        openedInViewer = true
        await shell.openPath(pdfFile)
        setTimeout(() => {
          void rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
        }, 120_000)
        return true
      } finally {
        if (!openedInViewer) {
          await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
        }
      }
    }
  }

  // Windows / Linux (및 macOS 헬퍼 미존재 시): 보이는 미리보기 창을 띄워 OS 네이티브 인쇄 대화상자 호출
  const win = new BrowserWindow({
    show: true,
    parent: mainWindow ?? undefined,
    width: 820,
    height: 980,
    title: `${safeJobTitle} — 프린트`,
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true
    }
  })
  try {
    await win.loadFile(htmlFile)
    await new Promise((resolve) => setTimeout(resolve, 260))
    win.focus()
    const result = await new Promise<{ ok: boolean; reason: string }>((resolve) => {
      win.webContents.print(
        {
          silent: false,
          printBackground: true,
          landscape: setup.orientation === 'landscape'
        },
        (success, failureReason) => {
          resolve({ ok: success, reason: failureReason || '' })
        }
      )
    })
    if (!result.ok && /no printer/i.test(result.reason)) {
      const pdfFile = join(tempDir, `${safeJobTitle}.pdf`)
      const pdfBytes = await win.webContents.printToPDF({
        printBackground: true,
        landscape: setup.orientation === 'landscape',
        preferCSSPageSize: true
      })
      await writeFile(pdfFile, pdfBytes)
      await shell.openPath(pdfFile)
      return true
    }
    return result.ok
  } finally {
    if (!win.isDestroyed()) win.destroy()
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

async function exportPdf(
  target: string,
  title: string,
  bodyHtml: string,
  pageSetup?: PageSetupConfig
): Promise<void> {
  const setup = pageSetup ?? DEFAULT_PAGE_SETUP
  const tempDir = await mkdtemp(join(tmpdir(), 'tooword-pdf-'))
  const htmlFile = join(tempDir, 'document.html')
  const win = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: {
      sandbox: true,
      contextIsolation: true
    }
  })
  try {
    const document = pdfDocument(title, bodyHtml, setup)
    await writeFile(htmlFile, document, 'utf-8')
    await win.loadFile(htmlFile)
    await new Promise((resolve) => setTimeout(resolve, 250))
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      landscape: setup.orientation === 'landscape',
      preferCSSPageSize: true
    })
    await writeFile(target, pdf)
  } finally {
    win.destroy()
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

function pdfDocument(title: string, body: string, pageSetup?: PageSetupConfig): string {
  const setup = pageSetup ?? DEFAULT_PAGE_SETUP
  const paper = PAPER_MM[setup.paperSize] ?? PAPER_MM.A4
  const widthMm = setup.orientation === 'landscape' ? paper.heightMm : paper.widthMm
  const heightMm = setup.orientation === 'landscape' ? paper.widthMm : paper.heightMm
  const headerHtml = setup.headerText.trim()
    ? `<div class="print-header">${escapeHtml(setup.headerText.trim())}</div>`
    : ''
  const footerHtml = setup.footerText.trim()
    ? `<div class="print-footer">${escapeHtml(setup.footerText.trim())}</div>`
    : ''
  const docColumnsCss =
    setup.columns > 1
      ? `column-count: ${setup.columns}; column-gap: ${setup.columnGapMm}mm; ${
          setup.columnRule !== 'none'
            ? `column-rule: 1px ${setup.columnRule} ${setup.columnRuleColor || '#d5cebf'};`
            : ''
        }`
      : ''

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: ${widthMm}mm ${heightMm}mm;
    margin: ${setup.marginTop}mm ${setup.marginRight}mm ${setup.marginBottom}mm ${setup.marginLeft}mm;
    ${
      setup.showPageNumbers
        ? '@bottom-center { content: counter(page); font-size: 9pt; color: #666; }'
        : ''
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: ${setup.pageBgColor || '#ffffff'};
    font-family: "Apple SD Gothic Neo", "AppleMyungjo", "Georgia", serif;
    font-size: 11pt;
    line-height: 1.78;
    color: #1f1d1a;
    word-break: keep-all;
    overflow-wrap: break-word;
  }
  p[data-drop-cap="true"]::first-letter { float: left; font-size: 3.1em; line-height: 0.9; padding-right: 0.14em; font-weight: 700; color: #a8432f; }
  figure[data-tooword-image] figcaption { font-size: 9pt; color: #746c5c; text-align: center; margin-top: 4px; }
  .tooword-equation-block { margin: 12px 0; padding: 10px 14px; background: #f8f5ee; border: 1px solid #dfd8ca; border-radius: 6px; text-align: center; font-family: "Georgia", "Times New Roman", serif; font-size: 12.5pt; }
  .tooword-footnote-badge { font-size: 8.5pt; color: #7a5a3a; vertical-align: super; }
  .print-body { ${docColumnsCss} }
  .print-header { font-size: 9pt; color: #6b6458; border-bottom: 1px solid #e0dad0; padding-bottom: 4px; margin-bottom: 14px; }
  .print-footer { font-size: 9pt; color: #6b6458; border-top: 1px solid #e0dad0; padding-top: 4px; margin-top: 18px; text-align: center; }
  h1 { font-size: 20pt; line-height: 1.35; margin: 1.1em 0 .5em; }
  h2 { font-size: 16pt; line-height: 1.4; margin: 1.1em 0 .5em; }
  h3 { font-size: 13pt; line-height: 1.45; margin: 1em 0 .4em; }
  h4, h5, h6 { font-size: 11.5pt; margin: 1em 0 .4em; }
  p { margin: 0 0 .55em; }
  ul, ol { padding-left: 1.4em; margin: .4em 0 .7em; }
  li p { margin: 0; }
  .tooword-columns-section { margin: .8em 0; }
  .tooword-column-break { break-before: column; -webkit-column-break-before: always; height: 0; overflow: hidden; visibility: hidden; }
  table { border-collapse: collapse; width: 100%; margin: .9em auto; table-layout: fixed; }
  td, th { border: 1px solid #8d877c; padding: var(--cell-pad, 8px); vertical-align: top; }
  th { background: #f2eee4; font-weight: 700; }
  table[data-table-theme="classic"] td, table[data-table-theme="classic"] th { border-color: #444; }
  table[data-table-theme="classic"] th { background: #ebebeb; color: #111; }
  table[data-table-theme="sepia"] td, table[data-table-theme="sepia"] th { border-color: #d9b9ac; }
  table[data-table-theme="sepia"] th { background: #f4e4dc; color: #8d3422; }
  table[data-table-theme="navy"] td, table[data-table-theme="navy"] th { border-color: #b8c8dc; }
  table[data-table-theme="navy"] th { background: #1e3a5f; color: #fff; }
  table[data-table-theme="forest"] td, table[data-table-theme="forest"] th { border-color: #b5cfc7; }
  table[data-table-theme="forest"] th { background: #235347; color: #fff; }
  table[data-table-theme="minimal"] td, table[data-table-theme="minimal"] th { border-left: none; border-right: none; border-color: #dfd8ca; }
  table[data-table-theme="minimal"] th { background: transparent; border-bottom: 2px solid #8c8372; }
  table[data-zebra="true"] tr:nth-child(even) td { background: rgba(130, 118, 98, 0.07); }
  table[data-border-preset="horizontal"] td, table[data-border-preset="horizontal"] th { border-left: none; border-right: none; }
  table[data-border-preset="outer"] td, table[data-border-preset="outer"] th { border: none; }
  table[data-border-preset="outer"] { border: 1px solid #8d877c; }
  table[data-border-preset="none"] td, table[data-border-preset="none"] th { border: none; }
  blockquote { border-left: 3px solid #a8432f; margin: 1em 0; padding: .1em 0 .1em 1em; color: #4b463e; }
  img { max-width: 100%; height: auto; }
  mark { background: #fff1a8; }
  hr { border: none; border-top: 1px solid #cfc8ba; margin: 1.4em 0; }
  a { color: #2f6b57; text-decoration: underline; }
  .hanmac-ruby { position: relative; display: inline-block; line-height: 1.3; margin-top: .72em; vertical-align: baseline; }
  .hanmac-ruby::before { content: attr(data-ruby); position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); font-size: .56em; line-height: 1.05; white-space: nowrap; color: #5b5347; font-weight: 500; pointer-events: none; }
  .page-break { page-break-after: always; height: 0; }
  .tableWrapper { overflow: visible; }
</style>
</head>
<body>${headerHtml}<div class="print-body">${body}</div>${footerHtml}</body>
</html>`
}

// MARK: - 메뉴

function send(action: MenuAction): void {
  mainWindow?.webContents.send('menu:action', action)
}

function buildMenu(): void {
  const recent = getRecent()
  const recentSubmenu: MenuItemConstructorOptions[] =
    recent.length > 0
      ? [
          ...recent.map((path) => ({
            label: basename(path),
            sublabel: dirname(path),
            click: () => send({ type: 'open-path', path })
          })),
          { type: 'separator' as const },
          {
            label: '메뉴 지우기',
            click: () => {
              clearRecent()
              buildMenu()
              send({ type: 'clear-recent' })
            }
          }
        ]
      : [{ label: '최근 사용 문서 없음', enabled: false }]

  const appSubmenu: MenuItemConstructorOptions[] = [
    {
      label: 'Tooword에 관하여',
      click: () => app.showAboutPanel()
    },
    { type: 'separator' },
    {
      label: '설정…',
      accelerator: 'CmdOrCtrl+,',
      click: () => send({ type: 'ai-settings' })
    },
    { type: 'separator' },
    { role: 'services', label: '서비스' },
    { type: 'separator' },
    { role: 'hide', label: 'Tooword 가리기' },
    { role: 'hideOthers', label: '기타 가리기' },
    { role: 'unhide', label: '모두 보기' },
    { type: 'separator' },
    { role: 'quit', label: 'Tooword 종료' }
  ]

  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin'
      ? [{ label: 'Tooword', submenu: appSubmenu }]
      : []),
    {
      label: '파일',
      submenu: [
        {
          label: '신규',
          accelerator: 'CmdOrCtrl+N',
          click: () => send({ type: 'new' })
        },
        {
          label: '열기…',
          accelerator: 'CmdOrCtrl+O',
          click: () => send({ type: 'open' })
        },
        {
          label: '구글독스 파일 열기 (Finder)…',
          click: () => send({ type: 'open-gdoc' })
        },
        {
          label: '구글독스 · 온라인 문서 URL로 열기…',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => send({ type: 'open-url' })
        },
        {
          label: '최근 사용 열기',
          submenu: recentSubmenu
        },
        { type: 'separator' },
        { role: 'close', label: '닫기' },
        {
          label: '저장 (.Too)…',
          accelerator: 'CmdOrCtrl+S',
          click: () => send({ type: 'save' })
        },
        {
          label: '별도 저장 (.Too)…',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => send({ type: 'save-as' })
        },
        {
          label: '복제',
          click: () => send({ type: 'duplicate' })
        },
        { type: 'separator' },
        {
          label: '다른 포맷으로 저장하기',
          submenu: [
            { label: 'HWP (한글 .hwp)…', click: () => send({ type: 'export-hwp' }) },
            { label: 'HWPX (한글 표준 .hwpx)…', click: () => send({ type: 'export-hwpx' }) },
            { label: 'DOC (Word 97-2004 .doc)…', click: () => send({ type: 'export-doc' }) },
            { label: 'DOCX (Microsoft Word .docx)…', click: () => send({ type: 'export-docx' }) },
            { label: '구글독스 (Google Docs)…', click: () => send({ type: 'export-gdoc' }) },
            { label: '맥 페이지스 (Apple Pages)…', click: () => send({ type: 'export-pages' }) },
            { label: 'Microsoft Publisher (.pub)…', click: () => send({ type: 'export-pub' }) },
            { label: 'EPUB 전자책 (.epub · Apple Books)…', click: () => send({ type: 'export-epub' }) },
            { type: 'separator' },
            { label: 'PDF…', click: () => send({ type: 'export-pdf' }) },
            { label: '웹 페이지 (HTML)…', click: () => send({ type: 'export-html' }) },
            { label: 'Markdown…', click: () => send({ type: 'export-markdown' }) },
            { label: '일반 텍스트 (TXT)…', click: () => send({ type: 'export-text' }) }
          ]
        },
        { type: 'separator' },
        {
          label: '프린트…',
          accelerator: 'CmdOrCtrl+P',
          click: () => send({ type: 'print' })
        }
      ]
    },
    {
      label: '편집',
      submenu: [
        { label: '실행 취소', accelerator: 'CmdOrCtrl+Z', click: () => send({ type: 'undo' }) },
        {
          label: '실행 복귀',
          accelerator: 'CmdOrCtrl+Shift+Z',
          click: () => send({ type: 'redo' })
        },
        { type: 'separator' },
        { role: 'cut', label: '오려두기' },
        { role: 'copy', label: '복사' },
        { role: 'paste', label: '붙여넣기' },
        { role: 'pasteAndMatchStyle', label: '붙여넣고 스타일 일치' },
        { role: 'delete', label: '삭제' },
        { role: 'selectAll', label: '전체 선택' },
        { type: 'separator' },
        {
          label: '찾기 및 바꾸기…',
          accelerator: 'CmdOrCtrl+F',
          click: () => send({ type: 'find-replace' })
        },
        { type: 'separator' },
        {
          label: '변환',
          submenu: [
            { label: '대문자로 만들기', click: () => send({ type: 'uppercase' }) },
            { label: '소문자로 만들기', click: () => send({ type: 'lowercase' }) },
            { label: '대문자로 시작', click: () => send({ type: 'capitalize' }) }
          ]
        }
      ]
    },
    {
      label: '삽입',
      submenu: [
        {
          label: '페이지 나누기',
          accelerator: 'CmdOrCtrl+Return',
          click: () => send({ type: 'insert-page-break' })
        },
        {
          label: '단 나누기 (다음 단으로)',
          click: () => send({ type: 'insert-column-break' })
        },
        {
          label: '구분선 (수평선)',
          click: () => send({ type: 'insert-rule' })
        },
        { type: 'separator' },
        {
          label: '2단 구역 삽입',
          click: () => send({ type: 'insert-columns-2' })
        },
        {
          label: '3단 구역 삽입',
          click: () => send({ type: 'insert-columns-3' })
        },
        { type: 'separator' },
        {
          label: '표',
          accelerator: 'Alt+CmdOrCtrl+T',
          click: () => send({ type: 'insert-table' })
        },
        {
          label: '표 · 셀 인스펙터 열기',
          click: () => send({ type: 'inspector-table' })
        },
        { type: 'separator' },
        {
          label: '이미지 삽입…',
          click: () => send({ type: 'insert-image' })
        },
        {
          label: '도형 삽입',
          click: () => send({ type: 'insert-shape' })
        },
        {
          label: '차트 삽입 (막대/원형/꺾은선)',
          click: () => send({ type: 'insert-chart' })
        },
        {
          label: '수식 삽입…',
          click: () => send({ type: 'insert-equation' })
        },
        {
          label: '각주 삽입…',
          click: () => send({ type: 'insert-footnote' })
        },
        {
          label: '책갈피 추가',
          click: () => send({ type: 'add-bookmark' })
        },
        {
          label: '링크…',
          accelerator: 'CmdOrCtrl+K',
          click: () => send({ type: 'link' })
        },
        {
          label: '인용 블록',
          click: () => send({ type: 'blockquote' })
        },
        { type: 'separator' },
        {
          label: '날짜 및 시간',
          click: () => send({ type: 'insert-datetime' })
        }
      ]
    },
    {
      label: '포맷',
      submenu: [
        {
          label: '서체',
          submenu: [
            {
              label: '볼드체',
              accelerator: 'CmdOrCtrl+B',
              registerAccelerator: false,
              click: () => send({ type: 'bold' })
            },
            {
              label: '이탤릭체',
              accelerator: 'CmdOrCtrl+I',
              registerAccelerator: false,
              click: () => send({ type: 'italic' })
            },
            {
              label: '밑줄체',
              accelerator: 'CmdOrCtrl+U',
              registerAccelerator: false,
              click: () => send({ type: 'underline' })
            },
            {
              label: '취소선',
              accelerator: 'CmdOrCtrl+Shift+X',
              registerAccelerator: false,
              click: () => send({ type: 'strike' })
            },
            { type: 'separator' },
            {
              label: '크게',
              click: () => send({ type: 'font-larger' })
            },
            {
              label: '작게',
              click: () => send({ type: 'font-smaller' })
            },
            { type: 'separator' },
            {
              label: '요미카타(문자읽기) 자동 달기',
              click: () => send({ type: 'furigana-auto' })
            },
            {
              label: '요미카타(문자읽기) 직접 입력/수정…',
              click: () => send({ type: 'furigana-edit' })
            },
            {
              label: '요미카타(문자읽기) 지우기',
              click: () => send({ type: 'furigana-clear' })
            }
          ]
        },
        {
          label: '텍스트',
          submenu: [
            { label: '왼쪽 정렬', click: () => send({ type: 'align-left' }) },
            { label: '가운데 정렬', click: () => send({ type: 'align-center' }) },
            { label: '오른쪽 정렬', click: () => send({ type: 'align-right' }) },
            { label: '좌우 정렬', click: () => send({ type: 'align-justify' }) },
            { type: 'separator' },
            {
              label: '들여쓰기 단계 증가',
              accelerator: 'CmdOrCtrl+]',
              click: () => send({ type: 'indent-increase' })
            },
            {
              label: '들여쓰기 단계 감소',
              accelerator: 'CmdOrCtrl+[',
              click: () => send({ type: 'indent-decrease' })
            },
            { type: 'separator' },
            { label: '글머리 기호 및 목록', click: () => send({ type: 'bullet-list' }) },
            { label: '번호 매기기 목록', click: () => send({ type: 'ordered-list' }) },
            { label: '인용문', click: () => send({ type: 'blockquote' }) }
          ]
        },
        {
          label: '표',
          submenu: [
            { label: '표 삽입 (3×3)', click: () => send({ type: 'insert-table' }) },
            { type: 'separator' },
            { label: '위에 행 추가', click: () => send({ type: 'table-add-row-before' }) },
            { label: '아래에 행 추가', click: () => send({ type: 'table-add-row-after' }) },
            { label: '왼쪽에 열 추가', click: () => send({ type: 'table-add-col-before' }) },
            { label: '오른쪽에 열 추가', click: () => send({ type: 'table-add-col-after' }) },
            { type: 'separator' },
            { label: '행 삭제', click: () => send({ type: 'table-delete-row' }) },
            { label: '열 삭제', click: () => send({ type: 'table-delete-col' }) },
            { type: 'separator' },
            { label: '셀 병합', click: () => send({ type: 'table-merge-cells' }) },
            { label: '셀 병합 해제', click: () => send({ type: 'table-split-cell' }) },
            { type: 'separator' },
            { label: '표 삭제', click: () => send({ type: 'table-delete' }) }
          ]
        },
        { type: 'separator' },
        { label: '스타일 및 포맷 지우기', click: () => send({ type: 'clear-format' }) }
      ]
    },
    {
      label: '보기',
      submenu: [
        {
          label: '읽기 모드 (전체화면 책 보기)',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => send({ type: 'toggle-reading' })
        },
        { type: 'separator' },
        {
          label: '페이지 단위 보기 / 연속 보기 전환',
          click: () => send({ type: 'toggle-paged-view' })
        },
        {
          label: '페이지 축소판 보기 / 가리기',
          accelerator: 'Alt+CmdOrCtrl+P',
          click: () => send({ type: 'toggle-thumbnails' })
        },
        {
          label: '눈금자 보기 / 가리기',
          accelerator: 'CmdOrCtrl+R',
          click: () => send({ type: 'toggle-ruler' })
        },
        { type: 'separator' },
        {
          label: '오른쪽 인스펙터 열기 / 닫기',
          accelerator: 'Alt+CmdOrCtrl+I',
          click: () => send({ type: 'toggle-inspector' })
        },
        {
          label: '포맷 인스펙터',
          click: () => send({ type: 'inspector-format' })
        },
        {
          label: '문서 인스펙터',
          click: () => send({ type: 'inspector-document' })
        },
        {
          label: 'AI 인스펙터',
          accelerator: 'CmdOrCtrl+Shift+A',
          click: () => send({ type: 'toggle-ai' })
        },
        { type: 'separator' },
        {
          label: '도구 막대 보기 / 가리기',
          click: () => send({ type: 'toggle-toolbar' })
        },
        {
          label: '단어 수 보기 / 가리기',
          accelerator: 'CmdOrCtrl+Shift+W',
          click: () => send({ type: 'toggle-statusbar' })
        },
        { type: 'separator' },
        {
          label: '확대/축소',
          submenu: [
            {
              label: '확대',
              accelerator: 'CmdOrCtrl+Plus',
              click: () => send({ type: 'zoom-in' })
            },
            {
              label: '축소',
              accelerator: 'CmdOrCtrl+-',
              click: () => send({ type: 'zoom-out' })
            },
            {
              label: '실제 크기',
              accelerator: 'CmdOrCtrl+0',
              click: () => send({ type: 'zoom-reset' })
            }
          ]
        },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '전체 화면으로 전환' },
        ...(app.isPackaged
          ? []
          : [
              {
                label: '개발자 도구',
                accelerator: 'Alt+CmdOrCtrl+I',
                role: 'toggleDevTools' as const
              }
            ])
      ]
    },
    {
      label: '지능형 기능',
      submenu: [
        { label: 'AI 인스펙터 열기/닫기', click: () => send({ type: 'toggle-ai' }) },
        { type: 'separator' },
        { label: '요약', click: () => send({ type: 'ai-summarize' }) },
        { label: '다듬기', click: () => send({ type: 'ai-refine' }) },
        { label: '번역', click: () => send({ type: 'ai-translate' }) },
        { label: '이어쓰기', click: () => send({ type: 'ai-continue' }) },
        { type: 'separator' },
        { label: 'AI 설정…', click: () => send({ type: 'ai-settings' }) }
      ]
    },
    {
      label: '윈도우',
      submenu: [
        { role: 'minimize', label: '윈도우 축소' },
        { role: 'zoom', label: '확대/축소' },
        { type: 'separator' },
        { role: 'front', label: '모두 앞으로 가져오기' }
      ]
    },
    {
      role: 'help',
      label: '도움말',
      submenu: [
        {
          label: 'Tooword 도움말',
          click: () => {
            void dialog.showMessageBox({
              type: 'info',
              title: 'Tooword 도움말',
              message: 'HWP · HWPX · DOC · DOCX · 구글독스 · MS Publisher 지원',
              detail:
                '한글(.hwp, .hwpx), Microsoft Word(.doc, .docx), Microsoft Publisher(.pub), Google Docs(.gdoc 및 공유 URL) 문서를 서식·표와 함께 읽고 편집할 수 있습니다.\n\n트랙패드에서 두 손가락을 벌리거나 오므려 문서 화면을 30%~300%로 부드럽게 확대/축소할 수 있습니다.'
            })
          }
        },
        {
          label: '키보드 단축키',
          click: () => {
            void dialog.showMessageBox({
              type: 'info',
              title: '키보드 단축키 (Pages 호환)',
              message: '주요 키보드 단축키',
              detail:
                '• 신규: ⌘N / 열기: ⌘O / 온라인 문서 열기: ⇧⌘O\n• 저장: ⌘S / 별도 저장: ⇧⌘S / 프린트: ⌘P\n• 실행 취소: ⌘Z / 실행 복귀: ⇧⌘Z\n• 볼드체: ⌘B / 이탤릭체: ⌘I / 밑줄체: ⌘U / 취소선: ⇧⌘X\n• 들여쓰기 증가: ⌘] / 감소: ⌘[\n• 페이지 나누기: ⌘Return / 표 삽입: ⌥⌘T / 링크: ⌘K\n• 확대: ⌘+ / 축소: ⌘- / 실제 크기(100%): ⌘0\n• 눈금자: ⌘R / 페이지 축소판: ⌥⌘P / 오른쪽 인스펙터: ⌥⌘I'
            })
          }
        }
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
