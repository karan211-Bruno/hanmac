// 메인 프로세스, 프리로드, 렌더러가 공유하는 타입.

import type { PageSetupConfig } from './pageSetup'

export type { PageSetupConfig }

export type FileKind =
  | 'too'
  | 'hwp'
  | 'hwpx'
  | 'docx'
  | 'doc'
  | 'pub'
  | 'gdoc'
  | 'rtf'
  | 'html'
  | 'text'
  | 'markdown'
  | 'new'

export interface OpenMeta {
  format: string
  version?: string
  compressed?: boolean
  encrypted?: boolean
  sections?: number
  chars?: number
  usedPreview?: boolean
  warning?: string
}

export interface OpenResult {
  path: string | null
  name: string
  kind: FileKind
  html: string
  text: string
  meta: OpenMeta
}

export type Align = 'left' | 'center' | 'right' | 'justify'

export interface HwpxRun {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  highlight?: string
  fontFamily?: string
  /** px 단위 */
  fontSize?: number
  code?: boolean
  link?: string
  /** 일본어 요미카타(후리가나 / 루비) 읽기 */
  ruby?: string
}

export interface HwpxParagraph {
  type: 'paragraph'
  runs: HwpxRun[]
  align?: Align
  /** 1~6. 0/undefined이면 일반 문단 */
  heading?: number
  /** 들여쓰기 레벨 */
  indent?: number
  quote?: boolean
  pageBreak?: boolean
  list?: { kind: 'bullet' | 'ordered'; level: number; index?: number }
}

export interface HwpxTableCell {
  blocks: HwpxBlock[]
  colspan?: number
  rowspan?: number
  background?: string
  align?: Align
}

export interface HwpxTable {
  type: 'table'
  rows: HwpxTableCell[][]
  border?: boolean
  width?: number
}

export interface HwpxRule {
  type: 'rule'
}

export type HwpxBlock = HwpxParagraph | HwpxTable | HwpxRule

export interface HwpxDocument {
  title: string
  blocks: HwpxBlock[]
}

export interface SaveHwpxPayload {
  blocks: HwpxBlock[]
  title: string
  defaultPath?: string | null
  forceDialog?: boolean
}

export interface SaveTooPayload {
  blocks: HwpxBlock[]
  html: string
  title: string
  defaultPath?: string | null
  forceDialog?: boolean
}

export interface SaveResult {
  path: string
  name: string
}

export type ExportKind =
  | 'hwp'
  | 'hwpx'
  | 'doc'
  | 'docx'
  | 'gdoc'
  | 'pages'
  | 'pub'
  | 'epub'
  | 'html'
  | 'text'
  | 'markdown'
  | 'pdf'

export interface ExportPayload {
  kind: ExportKind
  title: string
  blocks?: HwpxBlock[]
  html?: string
  text?: string
  defaultPath?: string | null
}

export interface ExportResult {
  path: string
}

export interface PrintPayload {
  title: string
  html: string
  pageSetup?: PageSetupConfig
}

export type AiProvider = 'auto' | 'ollama' | 'openai' | 'gemini' | 'claude' | 'cli'

export type DetectedAiKind = 'local-server' | 'cli' | 'web-ai' | 'app'

export interface DetectedAiOption {
  id: string
  kind: DetectedAiKind
  name: string
  detail: string
  ready: boolean
  provider?: AiProvider
  baseUrl?: string
  model?: string
  models?: string[]
  cliCommand?: string
  appTarget?: string
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiPublicSettings {
  provider: AiProvider
  ollamaBaseUrl: string
  ollamaModel: string
  openaiBaseUrl: string
  openaiModel: string
  geminiModel?: string
  claudeModel?: string
  cliCommand?: string
  activeDetectedId?: string
  hasApiKey: boolean
  temperature: number
  systemPrompt: string
}

export interface AiSettingsPatch extends Partial<AiPublicSettings> {
  /** 새 키. 빈 문자열이면 기존 키를 유지한다. */
  openaiApiKey?: string
  /** true면 저장된 키를 삭제한다. */
  clearApiKey?: boolean
}

export interface AiChatRequest {
  requestId: string
  messages: AiMessage[]
  model?: string
  temperature?: number
}

export interface AiChunk {
  requestId: string
  delta?: string
  done?: boolean
  error?: string
  aborted?: boolean
}

export interface AiModelInfo {
  id: string
  label?: string
}

export type MenuActionType =
  | 'new'
  | 'duplicate'
  | 'open'
  | 'open-gdoc'
  | 'open-url'
  | 'clear-recent'
  | 'save'
  | 'save-as'
  | 'save-docx'
  | 'print'
  | 'export-hwp'
  | 'export-hwpx'
  | 'export-doc'
  | 'export-docx'
  | 'export-gdoc'
  | 'export-pages'
  | 'export-pub'
  | 'export-epub'
  | 'export-html'
  | 'export-text'
  | 'export-markdown'
  | 'export-pdf'
  | 'undo'
  | 'redo'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'font-larger'
  | 'font-smaller'
  | 'uppercase'
  | 'lowercase'
  | 'capitalize'
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'align-justify'
  | 'indent-increase'
  | 'indent-decrease'
  | 'bullet-list'
  | 'ordered-list'
  | 'blockquote'
  | 'insert-table'
  | 'insert-image'
  | 'insert-shape'
  | 'insert-chart'
  | 'insert-equation'
  | 'insert-footnote'
  | 'insert-page-break'
  | 'insert-column-break'
  | 'insert-columns-2'
  | 'insert-columns-3'
  | 'insert-rule'
  | 'insert-datetime'
  | 'find-replace'
  | 'sidebar-toc'
  | 'sidebar-bookmarks'
  | 'sidebar-comments'
  | 'add-bookmark'
  | 'table-add-row-before'
  | 'table-add-row-after'
  | 'table-add-col-before'
  | 'table-add-col-after'
  | 'table-delete-row'
  | 'table-delete-col'
  | 'table-merge-cells'
  | 'table-split-cell'
  | 'table-delete'
  | 'link'
  | 'furigana-auto'
  | 'furigana-edit'
  | 'furigana-clear'
  | 'clear-format'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'toggle-reading'
  | 'toggle-ruler'
  | 'toggle-thumbnails'
  | 'toggle-paged-view'
  | 'toggle-inspector'
  | 'inspector-format'
  | 'inspector-layout'
  | 'inspector-table'
  | 'inspector-cell'
  | 'inspector-document'
  | 'toggle-toolbar'
  | 'toggle-statusbar'
  | 'toggle-ai'
  | 'ai-settings'
  | 'ai-summarize'
  | 'ai-refine'
  | 'ai-translate'
  | 'ai-continue'
  | 'open-path'

export interface MenuAction {
  type: MenuActionType
  path?: string
}

export interface LocalGdocItem {
  name: string
  path: string
  dir: string
}

export interface FuriganaItem {
  text: string
  ruby?: string
}

export interface HanMacAPI {
  openDialog(): Promise<OpenResult | null>
  openGdocDialog(): Promise<OpenResult | null>
  listLocalGdocs(): Promise<LocalGdocItem[]>
  openPath(path: string): Promise<OpenResult>
  openCloudUrl(urlOrId: string): Promise<OpenResult>
  parseBuffer(data: ArrayBuffer, name: string): Promise<OpenResult>
  analyzeFurigana(text: string): Promise<FuriganaItem[]>
  saveToo(payload: SaveTooPayload): Promise<SaveResult | null>
  saveHwpx(payload: SaveHwpxPayload): Promise<SaveResult | null>
  saveDocx(payload: SaveHwpxPayload): Promise<SaveResult | null>
  exportFile(payload: ExportPayload): Promise<ExportResult | null>
  printDocument(payload: PrintPayload): Promise<boolean>
  listSystemFonts(): Promise<string[]>
  getSettings(): Promise<AiPublicSettings>
  setSettings(patch: AiSettingsPatch): Promise<AiPublicSettings>
  getRecent(): Promise<string[]>
  aiModels(provider: AiProvider): Promise<AiModelInfo[]>
  aiChat(payload: AiChatRequest): Promise<string>
  aiCancel(requestId: string): Promise<void>
  detectAi(): Promise<DetectedAiOption[]>
  sendToExternalAi(
    appTarget: string,
    promptText: string
  ): Promise<{ launched: boolean; message: string }>
  onAiChunk(callback: (chunk: AiChunk) => void): () => void
  onMenuAction(callback: (action: MenuAction) => void): () => void
  setTitle(title: string, dirty: boolean): void
  setFullScreen?(fullscreen: boolean): Promise<boolean>
  setKeepScreenOn?(enabled: boolean): Promise<boolean>
  confirmDiscard(): Promise<boolean>
  showItemInFolder(path: string): Promise<void>
  getVersion(): Promise<string>
  platform: string
}
