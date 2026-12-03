import type { Editor } from '@tiptap/core'
import CharacterCount from '@tiptap/extension-character-count'
import Color from '@tiptap/extension-color'
import FontFamily from '@tiptap/extension-font-family'
import Highlight from '@tiptap/extension-highlight'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import TableRow from '@tiptap/extension-table-row'
import TextAlign from '@tiptap/extension-text-align'
import TextStyle from '@tiptap/extension-text-style'
import Underline from '@tiptap/extension-underline'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import DOMPurify from 'dompurify'
import { AlertCircle, Check, Info, Loader2, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent as ReactMouseEvent } from 'react'
import {
  normalizeIncomingRubyHtml,
  segmentsToReadingString,
  segmentsToRubyHtml
} from '../../shared/furigana'
import { blocksToMarkdown, blocksToText, escapeHtml, textToHtml } from '../../shared/hwpxHtml'
import {
  DEFAULT_PAGE_SETUP,
  getPaperDimensionsPx,
  mmToPx,
  type PageSetupConfig
} from '../../shared/pageSetup'
import type {
  AiModelInfo,
  AiProvider,
  AiPublicSettings,
  AiSettingsPatch,
  ExportKind,
  ExportPayload,
  FileKind,
  MenuAction,
  OpenMeta,
  OpenResult
} from '../../shared/types'
import { CloudDocDialog } from './components/CloudDocDialog'
import { EditorContextMenu } from './components/EditorContextMenu'
import { FindReplaceBar } from './components/FindReplaceBar'
import { FuriganaDialog } from './components/FuriganaDialog'
import { LinkDialog } from './components/LinkDialog'
import { PageRuler } from './components/PageRuler'
import { PagesInspector, type FormatSubTab, type InspectorTab } from './components/PagesInspector'
import {
  PageThumbnails,
  type DocBookmark,
  type DocComment,
  type LeftSidebarTab
} from './components/PageThumbnails'
import { ReadingModeView } from './components/ReadingModeView'
import { SettingsDialog } from './components/SettingsDialog'
import { StatusBar } from './components/StatusBar'
import { Titlebar } from './components/Titlebar'
import { Welcome } from './components/Welcome'
import { ColumnBreak, ColumnSection } from './editor/ColumnsSection'
import { FontSize } from './editor/FontSize'
import { Furigana } from './editor/Furigana'
import { Indent } from './editor/Indent'
import {
  ChartBlock,
  EquationBlock,
  FootnoteInline,
  ImagePro,
  ShapeBlock
} from './editor/MediaAndShapes'
import { PageBreak } from './editor/PageBreak'
import { PAGE_GAP_PX, Pagination } from './editor/Pagination'
import { TableCellPro, TableHeaderPro, TablePro } from './editor/TablePro'
import { Toolbar } from './editor/Toolbar'
import { LetterSpacing, ParagraphStyle } from './editor/Typography'
import type { AiAction } from './lib/ai'
import type { DocumentTemplate } from './lib/templates'
import {
  errorMessage,
  siblingPath,
  standaloneHtml,
  titleFromName
} from './lib/document'
import { CURATED_FONTS, mergeSystemFonts, type FontOption } from './lib/fonts'
import { htmlToBlocks } from './lib/htmlToBlocks'

interface DocState {
  path: string | null
  name: string
  kind: FileKind
  meta: OpenMeta | null
}

interface Stats {
  pages: number
  chars: number
  words: number
}

type ToastTone = 'info' | 'success' | 'error'

interface ToastState {
  message: string
  tone: ToastTone
}

const FALLBACK_SETTINGS: AiPublicSettings = {
  provider: 'auto',
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaModel: 'qwen2.5:7b',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  geminiModel: 'gemini-2.5-flash',
  claudeModel: 'claude-sonnet-4-20250514',
  cliCommand: 'auto',
  hasApiKey: false,
  temperature: 0.3,
  systemPrompt:
    '당신은 한국어 문서 편집을 돕는 전문 어시스턴트입니다. 결과는 Markdown 기호 없이 일반 텍스트로만 출력하세요.'
}

const MIN_ZOOM = 0.3
const MAX_ZOOM = 3.0

function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 1000) / 1000))
}

const EMPTY_DOC: DocState = {
  path: null,
  name: '제목 없음',
  kind: 'new',
  meta: null
}

export default function App() {
  const [docState, setDocState] = useState<DocState>(EMPTY_DOC)
  const [dirty, setDirty] = useState(false)
  const [stats, setStats] = useState<Stats>({ pages: 1, chars: 0, words: 0 })
  const [hasSelection, setHasSelection] = useState(false)
  const [welcome, setWelcome] = useState(true)
  const [readingMode, setReadingMode] = useState(false)
  const [toolbarOpen, setToolbarOpen] = useState(true)
  const [statusBarOpen, setStatusBarOpen] = useState(true)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('format')
  const [formatSubTab, setFormatSubTab] = useState<FormatSubTab>('style')
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('thumbnails')
  const [findOpen, setFindOpen] = useState(false)
  const [bookmarks, setBookmarks] = useState<DocBookmark[]>([])
  const [comments, setComments] = useState<DocComment[]>([])
  const [activePageIndex, setActivePageIndex] = useState(0)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const [fonts, setFonts] = useState<FontOption[]>(CURATED_FONTS)
  const [pageSetup, setPageSetup] = useState<PageSetupConfig>(() => {
    try {
      const raw = localStorage.getItem('tooword.pageSetup.v1')
      if (!raw) return { ...DEFAULT_PAGE_SETUP }
      return { ...DEFAULT_PAGE_SETUP, ...(JSON.parse(raw) as Partial<PageSetupConfig>) }
    } catch {
      return { ...DEFAULT_PAGE_SETUP }
    }
  })
  const [aiRequest, setAiRequest] = useState<{ action: AiAction; nonce: number } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [cloudOpen, setCloudOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkInitial, setLinkInitial] = useState('')
  const [furiganaOpen, setFuriganaOpen] = useState(false)
  const [furiganaBase, setFuriganaBase] = useState('')
  const [furiganaInitial, setFuriganaInitial] = useState('')
  const [contextMenu, setContextMenu] = useState<{
    open: boolean
    x: number
    y: number
    selectedText: string
  }>({ open: false, x: 0, y: 0, selectedText: '' })
  const [settings, setSettings] = useState<AiPublicSettings | null>(null)
  const [recent, setRecent] = useState<string[]>([])
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [dragging, setDragging] = useState(false)
  const [hwpNotice, setHwpNotice] = useState<string | null>(null)
  const [zoom, setZoom] = useState(() => {
    try {
      const stored = localStorage.getItem('hanmac.zoom.v2')
      if (!stored) return 1
      const value = Number(stored)
      if (!Number.isFinite(value) || value <= 0) return 1
      return clampZoom(value)
    } catch {
      return 1
    }
  })

  const canvasRef = useRef<HTMLElement | null>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const pageSetupRef = useRef(pageSetup)
  pageSetupRef.current = pageSetup
  const pageOffsetsRef = useRef<number[]>([0])
  const dragDepth = useRef(0)
  const aiNonce = useRef(0)

  const pageDimensions = getPaperDimensionsPx(pageSetup)
  const marginTopPx = mmToPx(pageSetup.marginTop)
  const marginBottomPx = mmToPx(pageSetup.marginBottom)
  const marginLeftPx = mmToPx(pageSetup.marginLeft)
  const marginRightPx = mmToPx(pageSetup.marginRight)
  const innerPageHeightPx = Math.max(
    320,
    pageDimensions.heightPx - marginTopPx - marginBottomPx
  )

  const updatePageSetup = (patch: Partial<PageSetupConfig>): void => {
    setPageSetup((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem('tooword.pageSetup.v1', JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  function updateEditorStats(current: Editor): void {
    const text = current.getText()
    const chars = text.length
    const words = text.trim() ? text.trim().split(/\s+/).length : 0
    if (pageSetupRef.current.viewMode === 'paged') {
      setStats((prev) => ({ chars, words, pages: prev.pages }))
    } else {
      const element = current.view.dom as HTMLElement
      const height = element.scrollHeight || 0
      const pages = Math.max(1, Math.ceil(height / innerPageHeightPx))
      setStats({ chars, words, pages })
    }
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] }
      }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      FontFamily,
      LetterSpacing,
      ParagraphStyle,
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: { rel: 'noopener noreferrer' }
      }),
      Placeholder.configure({
        placeholder:
          '여기에 입력하거나 .Too · HWP · HWPX · DOC · DOCX · 구글독스(.gdoc) · MS Publisher(.pub) 파일을 끌어다 놓으세요.'
      }),
      CharacterCount,
      TablePro.configure({ resizable: true, allowTableNodeSelection: true }),
      TableRow,
      TableHeaderPro,
      TableCellPro,
      ColumnSection,
      ColumnBreak,
      ImagePro,
      ShapeBlock,
      ChartBlock,
      EquationBlock,
      FootnoteInline,
      FontSize,
      Furigana,
      Indent,
      PageBreak,
      Pagination.configure({
        getPageSetup: () => pageSetupRef.current,
        onPageCountChange: (pages, offsets) => {
          pageOffsetsRef.current = offsets
          setStats((prev) => (prev.pages === pages ? prev : { ...prev, pages }))
        }
      })
    ],
    content: '<p></p>',
    editorProps: {
      attributes: {
        class: 'hanmac-editor',
        spellcheck: 'true'
      }
    },
    onUpdate: ({ editor: current }) => {
      setDirty(true)
      updateEditorStats(current)
    },
    onSelectionUpdate: ({ editor: current }) => {
      updateEditorStats(current)
      setHasSelection(!current.state.selection.empty)
    }
  })

  const showToast = (message: string, tone: ToastTone = 'info'): void => {
    setToast({ message, tone })
  }

  const refreshRecent = async (): Promise<void> => {
    try {
      setRecent(await window.hanmac.getRecent())
    } catch {
      // 최근 문서를 읽지 못해도 앱은 계속 동작한다.
    }
  }

  useEffect(() => {
    let active = true
    window.hanmac
      .getSettings()
      .then((value) => {
        if (active) setSettings(value)
      })
      .catch(() => {
        if (active) setSettings(FALLBACK_SETTINGS)
      })
    window.hanmac
      .getRecent()
      .then((value) => {
        if (active) setRecent(value)
      })
      .catch(() => undefined)
    window.hanmac
      .getVersion()
      .then((value) => {
        if (active) setVersion(value)
      })
      .catch(() => undefined)
    window.hanmac
      .listSystemFonts()
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          setFonts(mergeSystemFonts(list))
        }
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    window.hanmac.setTitle(docState.name, dirty)
  }, [docState.name, dirty])

  // Cmd/Ctrl+F 찾기 및 바꾸기 단축키
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        if (!welcome && !readingMode) {
          e.preventDefault()
          setFindOpen(true)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [welcome, readingMode])

  // 페이지 설정(용지·여백·머리말/꼬리말·페이지 단위 보기) 변경 시 실시간 페이지 분할 재계산
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    const tr = editor.state.tr.setMeta('toowordPageSetupChanged', true)
    tr.setMeta('addToHistory', false)
    editor.view.dispatch(tr)
  }, [editor, pageSetup, welcome])

  useEffect(() => {
    const active = readingMode && !welcome
    void window.hanmac.setFullScreen?.(active)
    void window.hanmac.setKeepScreenOn?.(active)
    return () => {
      if (active) {
        void window.hanmac.setKeepScreenOn?.(false)
      }
    }
  }, [readingMode, welcome])

  useEffect(() => {
    try {
      localStorage.setItem('hanmac.zoom.v2', String(zoom))
    } catch {
      // localStorage를 사용할 수 없으면 무시한다.
    }
  }, [zoom])

  // 맥북 트랙패드 두 손가락 핀치(확대/축소), Cmd/Ctrl+휠, iPad 두 손가락 터치 핀치 지원
  useEffect(() => {
    let gestureBaseZoom = zoomRef.current
    let gestureActive = false
    let touchBaseDistance = 0
    let touchBaseZoom = zoomRef.current

    const onWheel = (event: WheelEvent): void => {
      // macOS 트랙패드 핀치 제스처는 Chromium에서 ctrlKey=true 인 wheel 이벤트로 전달됨
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      if (gestureActive) return
      const factor = Math.exp(-event.deltaY * 0.01)
      setZoom((prev) => clampZoom(prev * factor))
    }

    interface WebKitGestureEvent extends Event {
      scale: number
    }

    const onGestureStart = (event: Event): void => {
      event.preventDefault()
      gestureActive = true
      gestureBaseZoom = zoomRef.current
    }

    const onGestureChange = (event: Event): void => {
      event.preventDefault()
      const scale = (event as WebKitGestureEvent).scale
      if (typeof scale === 'number' && Number.isFinite(scale) && scale > 0) {
        setZoom(clampZoom(gestureBaseZoom * scale))
      }
    }

    const onGestureEnd = (event: Event): void => {
      event.preventDefault()
      gestureActive = false
    }

    const getTouchDistance = (touches: TouchList): number => {
      if (touches.length < 2) return 0
      const dx = touches[0].clientX - touches[1].clientX
      const dy = touches[0].clientY - touches[1].clientY
      return Math.hypot(dx, dy)
    }

    const onTouchStart = (event: TouchEvent): void => {
      if (event.touches.length === 2) {
        touchBaseDistance = getTouchDistance(event.touches)
        touchBaseZoom = zoomRef.current
      }
    }

    const onTouchMove = (event: TouchEvent): void => {
      if (event.touches.length === 2 && touchBaseDistance > 0) {
        event.preventDefault()
        const dist = getTouchDistance(event.touches)
        if (dist > 0) {
          setZoom(clampZoom(touchBaseZoom * (dist / touchBaseDistance)))
        }
      }
    }

    const onTouchEnd = (event: TouchEvent): void => {
      if (event.touches.length < 2) {
        touchBaseDistance = 0
      }
    }

    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('gesturestart', onGestureStart, { passive: false })
    window.addEventListener('gesturechange', onGestureChange, { passive: false })
    window.addEventListener('gestureend', onGestureEnd, { passive: false })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('gesturestart', onGestureStart)
      window.removeEventListener('gesturechange', onGestureChange)
      window.removeEventListener('gestureend', onGestureEnd)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4200)
    return () => clearTimeout(timer)
  }, [toast])

  const ensureDiscard = async (): Promise<boolean> => {
    if (!dirty) return true
    try {
      return await window.hanmac.confirmDiscard()
    } catch {
      return false
    }
  }

  const applyOpenResult = (result: OpenResult): void => {
    if (!editor) return
    const normalizedHtml = normalizeIncomingRubyHtml(result.html)
    const rawHtml =
      result.kind === 'html' || result.kind === 'gdoc' || result.kind === 'doc' || result.kind === 'rtf'
        ? DOMPurify.sanitize(normalizedHtml, {
            USE_PROFILES: { html: true },
            ALLOW_DATA_ATTR: true,
            ADD_ATTR: ['data-ruby', 'data-reading', 'data-page-break']
          })
        : normalizedHtml
    editor.commands.setContent(rawHtml || '<p></p>', false)
    setDocState({
      path: result.path,
      name: result.name,
      kind: result.kind,
      meta: result.meta
    })
    setDirty(false)
    setWelcome(false)
    setHwpNotice(result.meta.warning ?? null)
    setHasSelection(false)
    setTimeout(() => {
      updateEditorStats(editor)
      editor.commands.focus('start')
    }, 0)
    void refreshRecent()
  }

  const openDialog = async (): Promise<void> => {
    if (!(await ensureDiscard())) return
    setBusy('문서를 여는 중…')
    try {
      const result = await window.hanmac.openDialog()
      if (result) applyOpenResult(result)
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const openGdocDialog = async (): Promise<void> => {
    if (!(await ensureDiscard())) return
    setBusy('구글독스 문서를 여는 중…')
    try {
      const result = await window.hanmac.openGdocDialog()
      if (result) applyOpenResult(result)
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const openPath = async (path: string): Promise<void> => {
    if (!(await ensureDiscard())) return
    setBusy('문서를 여는 중…')
    try {
      applyOpenResult(await window.hanmac.openPath(path))
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const openCloudUrl = async (urlOrId: string): Promise<void> => {
    if (!(await ensureDiscard())) return
    setBusy('구글독스 · 온라인 문서를 불러오는 중…')
    try {
      applyOpenResult(await window.hanmac.openCloudUrl(urlOrId))
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const newDocument = async (): Promise<void> => {
    if (!(await ensureDiscard()) || !editor) return
    editor.commands.setContent('<p></p>', false)
    setDocState(EMPTY_DOC)
    setDirty(false)
    setWelcome(false)
    setHwpNotice(null)
    setHasSelection(false)
    setTimeout(() => {
      updateEditorStats(editor)
      editor.commands.focus('start')
    }, 0)
  }

  const saveToo = async (forceDialog: boolean): Promise<void> => {
    if (!editor) return
    const canSaveInPlace = docState.kind === 'too' && !!docState.path
    const defaultPath = canSaveInPlace
      ? docState.path
      : siblingPath(docState.path, 'Too')

    setBusy('Tooword(.Too)로 저장하는 중…')
    try {
      const html = editor.getHTML()
      const blocks = htmlToBlocks(html)
      const result = await window.hanmac.saveToo({
        blocks,
        html,
        title: titleFromName(docState.name),
        defaultPath,
        forceDialog: forceDialog || !canSaveInPlace
      })
      if (!result) return
      setDocState((previous) => ({
        ...previous,
        path: result.path,
        name: result.name,
        kind: 'too',
        meta: { format: 'Tooword (.Too)' }
      }))
      setDirty(false)
      setHwpNotice(null)
      showToast(`저장했습니다 (.Too) · ${result.name}`, 'success')
      void refreshRecent()
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const saveHwpx = async (forceDialog: boolean): Promise<void> => {
    if (!editor) return
    const canSaveInPlace = docState.kind === 'hwpx' && !!docState.path
    const defaultPath = canSaveInPlace
      ? docState.path
      : siblingPath(docState.path, 'hwpx')

    setBusy('HWPX로 저장하는 중…')
    try {
      const blocks = htmlToBlocks(editor.getHTML())
      const result = await window.hanmac.saveHwpx({
        blocks,
        title: titleFromName(docState.name),
        defaultPath,
        forceDialog: forceDialog || !canSaveInPlace
      })
      if (!result) return
      setDocState((previous) => ({
        ...previous,
        path: result.path,
        name: result.name,
        kind: 'hwpx',
        meta: { format: 'HWPX' }
      }))
      setDirty(false)
      setHwpNotice(null)
      showToast(`HWPX로 저장했습니다 · ${result.name}`, 'success')
      void refreshRecent()
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const saveDocx = async (forceDialog: boolean): Promise<void> => {
    if (!editor) return
    const canSaveInPlace = docState.kind === 'docx' && !!docState.path
    const defaultPath = canSaveInPlace
      ? docState.path
      : siblingPath(docState.path, 'docx')

    setBusy('Word(DOCX)로 저장하는 중…')
    try {
      const blocks = htmlToBlocks(editor.getHTML())
      const result = await window.hanmac.saveDocx({
        blocks,
        title: titleFromName(docState.name),
        defaultPath,
        forceDialog: forceDialog || !canSaveInPlace
      })
      if (!result) return
      setDocState((previous) => ({
        ...previous,
        path: result.path,
        name: result.name,
        kind: 'docx',
        meta: { format: 'DOCX (Word)' }
      }))
      setDirty(false)
      setHwpNotice(null)
      showToast(`Word(DOCX)로 저장했습니다 · ${result.name}`, 'success')
      void refreshRecent()
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const saveCurrentDocument = async (): Promise<void> => {
    // 기본 저장 포맷은 .Too
    await saveToo(false)
  }

  const exportDocument = async (kind: ExportKind): Promise<void> => {
    if (!editor) return
    const labelMap: Record<ExportKind, string> = {
      hwp: 'HWP',
      hwpx: 'HWPX',
      doc: 'DOC',
      docx: 'DOCX',
      gdoc: '구글독스',
      pages: '맥 페이지스',
      pub: 'Microsoft Publisher',
      epub: 'EPUB 전자책',
      pdf: 'PDF',
      html: 'HTML',
      markdown: 'Markdown',
      text: '텍스트'
    }
    setBusy(`${labelMap[kind]} 포맷으로 저장하는 중…`)
    try {
      const title = titleFromName(docState.name)
      const html = editor.getHTML()
      const blocks = htmlToBlocks(html)
      let payload: ExportPayload

      if (kind === 'html') {
        payload = {
          kind,
          title,
          html: standaloneHtml(title, html),
          defaultPath: siblingPath(docState.path, 'html')
        }
      } else if (kind === 'markdown') {
        payload = {
          kind,
          title,
          text: blocksToMarkdown(blocks),
          defaultPath: siblingPath(docState.path, 'md')
        }
      } else if (kind === 'text') {
        payload = {
          kind,
          title,
          text: blocksToText(blocks),
          defaultPath: siblingPath(docState.path, 'txt')
        }
      } else if (kind === 'pdf') {
        payload = {
          kind,
          title,
          html,
          defaultPath: siblingPath(docState.path, 'pdf')
        }
      } else if (kind === 'gdoc' || kind === 'pages') {
        payload = {
          kind,
          title,
          blocks,
          html
        }
      } else {
        payload = {
          kind,
          title,
          blocks,
          html,
          defaultPath: siblingPath(docState.path, kind)
        }
      }

      const result = await window.hanmac.exportFile(payload)
      if (result) {
        const fileName = result.path.split(/[\\/]/).pop() ?? result.path
        const extraNote =
          kind === 'gdoc'
            ? ' (Google Docs에서 바로 열 수 있습니다)'
            : kind === 'pages' && !/\.pages$/i.test(fileName)
              ? ' (맥 페이지스에서 바로 열 수 있습니다)'
              : ''
        showToast(`${labelMap[kind]}로 저장했습니다 · ${fileName}${extraNote}`, 'success')
        void refreshRecent()
      }
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const insertAiText = (text: string, replace: boolean): void => {
    if (!editor || !text.trim()) return
    const chain = editor.chain().focus()
    if (replace && !editor.state.selection.empty) chain.deleteSelection()
    chain.insertContent(textToHtml(text.trim())).run()
    setDirty(true)
    setTimeout(() => updateEditorStats(editor), 0)
  }

  const openLinkDialog = (): void => {
    if (!editor) return
    const href = (editor.getAttributes('link').href as string | undefined) ?? ''
    setLinkInitial(href)
    setLinkOpen(true)
  }

  const applyLink = (url: string | null): void => {
    if (!editor) return
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    if (editor.state.selection.empty) {
      const label = url.replace(/^https?:\/\//, '')
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`)
        .run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const getSelectedText = (): string => {
    if (!editor) return ''
    const { from, to, empty } = editor.state.selection
    if (empty) return ''
    return editor.state.doc.textBetween(from, to, '\n', ' ')
  }

  const applyAutoFurigana = async (): Promise<void> => {
    if (!editor) return
    const { from, to, empty } = editor.state.selection
    if (empty) {
      showToast('먼저 요미카타(문자읽기)를 표시할 일본어 글자를 드래그해 선택해 주세요.', 'info')
      return
    }
    const selected = editor.state.doc.textBetween(from, to, '\n', ' ')
    if (!selected.trim()) return

    try {
      const segments = await window.hanmac.analyzeFurigana(selected)
      const hasAnyRuby = segments.some((s) => Boolean(s.ruby && s.ruby.trim()))
      if (!hasAnyRuby) {
        // 한자가 없거나 사전에서 자동 추출되지 않은 경우 직접 입력 창을 열어준다.
        const existingRuby = (editor.getAttributes('furigana').ruby as string | undefined) ?? ''
        setFuriganaBase(selected)
        setFuriganaInitial(existingRuby)
        setFuriganaOpen(true)
        return
      }
      const html = segmentsToRubyHtml(segments)
      editor.chain().focus().insertContentAt({ from, to }, html).run()
      setDirty(true)
      showToast('선택한 일본어 위에 요미카타(문자읽기)를 표시했습니다.', 'success')
    } catch (error) {
      showToast(errorMessage(error), 'error')
    }
  }

  const openFuriganaDialog = async (): Promise<void> => {
    if (!editor) return
    if (editor.state.selection.empty && editor.isActive('furigana')) {
      editor.chain().focus().extendMarkRange('furigana').run()
    }
    const { from, to, empty } = editor.state.selection
    if (empty) {
      showToast('먼저 요미카타(문자읽기)를 설정할 글자를 선택해 주세요.', 'info')
      return
    }
    const selected = editor.state.doc.textBetween(from, to, '\n', ' ')
    const existingRuby = (editor.getAttributes('furigana').ruby as string | undefined) ?? ''
    setFuriganaBase(selected)
    if (existingRuby) {
      setFuriganaInitial(existingRuby)
      setFuriganaOpen(true)
      return
    }
    try {
      const segments = await window.hanmac.analyzeFurigana(selected)
      const autoReading = segmentsToReadingString(segments)
      setFuriganaInitial(autoReading !== selected ? autoReading : '')
    } catch {
      setFuriganaInitial('')
    }
    setFuriganaOpen(true)
  }

  const applyManualFurigana = (reading: string | null): void => {
    if (!editor) return
    if (!reading || !reading.trim()) {
      editor.chain().focus().extendMarkRange('furigana').unsetFurigana().run()
      setDirty(true)
      return
    }
    editor.chain().focus().setFurigana(reading.trim()).run()
    setDirty(true)
  }

  const clearFurigana = (): void => {
    if (!editor) return
    if (editor.state.selection.empty) {
      editor.chain().focus().extendMarkRange('furigana').unsetFurigana().run()
    } else {
      editor.chain().focus().unsetFurigana().run()
    }
    setDirty(true)
    showToast('선택한 영역의 요미카타를 지웠습니다.', 'info')
  }

  const onEditorContextMenu = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (welcome || !editor) return
    event.preventDefault()
    setContextMenu({
      open: true,
      x: event.clientX,
      y: event.clientY,
      selectedText: getSelectedText()
    })
  }

  const copySelection = async (): Promise<void> => {
    const text = getSelectedText()
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      document.execCommand('copy')
    }
  }

  const cutSelection = async (): Promise<void> => {
    if (!editor) return
    const text = getSelectedText()
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      document.execCommand('cut')
    }
    editor.chain().focus().deleteSelection().run()
  }

  const pasteFromClipboard = async (): Promise<void> => {
    if (!editor) return
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        editor.chain().focus().insertContent(textToHtml(text)).run()
      }
    } catch {
      document.execCommand('paste')
    }
  }

  const printCurrentDocument = async (): Promise<void> => {
    if (!editor) return
    try {
      await window.hanmac.printDocument({
        title: titleFromName(docState.name),
        html: editor.getHTML(),
        pageSetup
      })
    } catch (error) {
      showToast(errorMessage(error), 'error')
    }
  }

  const toggleInspectorTab = (tab: InspectorTab): void => {
    setInspectorOpen((currentlyOpen) => {
      if (currentlyOpen && inspectorTab === tab) {
        return false
      }
      setInspectorTab(tab)
      return true
    })
  }

  const triggerAi = (action: AiAction): void => {
    aiNonce.current += 1
    setInspectorTab('ai')
    setInspectorOpen(true)
    setAiRequest({ action, nonce: aiNonce.current })
  }

  const transformSelectionCase = (mode: 'upper' | 'lower' | 'capitalize'): void => {
    if (!editor) return
    const { from, to, empty } = editor.state.selection
    if (empty) return
    const selected = editor.state.doc.textBetween(from, to, '\n', ' ')
    if (!selected) return
    const transformed =
      mode === 'upper'
        ? selected.toUpperCase()
        : mode === 'lower'
          ? selected.toLowerCase()
          : selected.replace(/\b([a-zA-Z])/g, (ch) => ch.toUpperCase())
    editor.chain().focus().insertContentAt({ from, to }, escapeHtml(transformed)).run()
  }

  const stepFontSize = (delta: number): void => {
    if (!editor) return
    const currentRaw = editor.getAttributes('textStyle').fontSize as string | undefined
    const current = currentRaw ? Number.parseFloat(currentRaw) : 15
    const next = Math.max(8, Math.min(96, Math.round((Number.isFinite(current) ? current : 15) + delta)))
    editor.chain().focus().setFontSize(`${next}px`).run()
  }

  const handleMenuAction = (action: MenuAction): void => {
    switch (action.type) {
      case 'new':
        void newDocument()
        break
      case 'duplicate':
        if (editor) {
          setDocState((prev) => ({
            ...prev,
            path: null,
            name: `${titleFromName(prev.name)} 복사본`,
            kind: 'new'
          }))
          setDirty(true)
          showToast('현재 문서를 새 문서로 복제했습니다.', 'info')
        }
        break
      case 'open':
        void openDialog()
        break
      case 'open-gdoc':
        void openGdocDialog()
        break
      case 'open-url':
        setCloudOpen(true)
        break
      case 'clear-recent':
        setRecent([])
        showToast('최근 사용 문서 목록을 지웠습니다.', 'info')
        break
      case 'open-path':
        if (action.path) void openPath(action.path)
        break
      case 'save':
        void saveCurrentDocument()
        break
      case 'save-as':
        void saveToo(true)
        break
      case 'export-hwp':
        void exportDocument('hwp')
        break
      case 'export-hwpx':
        void exportDocument('hwpx')
        break
      case 'export-doc':
        void exportDocument('doc')
        break
      case 'save-docx':
      case 'export-docx':
        void exportDocument('docx')
        break
      case 'export-gdoc':
        void exportDocument('gdoc')
        break
      case 'export-pages':
        void exportDocument('pages')
        break
      case 'export-pub':
        void exportDocument('pub')
        break
      case 'export-epub':
        void exportDocument('epub')
        break
      case 'print':
        void printCurrentDocument()
        break
      case 'export-html':
        void exportDocument('html')
        break
      case 'export-text':
        void exportDocument('text')
        break
      case 'export-markdown':
        void exportDocument('markdown')
        break
      case 'export-pdf':
        void exportDocument('pdf')
        break
      case 'undo':
        editor?.chain().focus().undo().run()
        break
      case 'redo':
        editor?.chain().focus().redo().run()
        break
      case 'bold':
        editor?.chain().focus().toggleBold().run()
        break
      case 'italic':
        editor?.chain().focus().toggleItalic().run()
        break
      case 'underline':
        editor?.chain().focus().toggleUnderline().run()
        break
      case 'strike':
        editor?.chain().focus().toggleStrike().run()
        break
      case 'font-larger':
        stepFontSize(2)
        break
      case 'font-smaller':
        stepFontSize(-2)
        break
      case 'uppercase':
        transformSelectionCase('upper')
        break
      case 'lowercase':
        transformSelectionCase('lower')
        break
      case 'capitalize':
        transformSelectionCase('capitalize')
        break
      case 'align-left':
        editor?.chain().focus().setTextAlign('left').run()
        break
      case 'align-center':
        editor?.chain().focus().setTextAlign('center').run()
        break
      case 'align-right':
        editor?.chain().focus().setTextAlign('right').run()
        break
      case 'align-justify':
        editor?.chain().focus().setTextAlign('justify').run()
        break
      case 'indent-increase':
        if (editor?.isActive('bulletList') || editor?.isActive('orderedList')) {
          editor.chain().focus().sinkListItem('listItem').run()
        } else {
          editor?.chain().focus().indent().run()
        }
        break
      case 'indent-decrease':
        if (editor?.isActive('bulletList') || editor?.isActive('orderedList')) {
          editor.chain().focus().liftListItem('listItem').run()
        } else {
          editor?.chain().focus().outdent().run()
        }
        break
      case 'bullet-list':
        editor?.chain().focus().toggleBulletList().run()
        break
      case 'ordered-list':
        editor?.chain().focus().toggleOrderedList().run()
        break
      case 'blockquote':
        editor?.chain().focus().toggleBlockquote().run()
        break
      case 'insert-table':
        setWelcome(false)
        editor
          ?.chain()
          .focus()
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run()
        setInspectorTab('format')
        setFormatSubTab('table')
        setInspectorOpen(true)
        break
      case 'insert-page-break':
        setWelcome(false)
        editor?.chain().focus().setPageBreak().run()
        break
      case 'insert-column-break':
        setWelcome(false)
        editor?.chain().focus().insertColumnBreak().run()
        break
      case 'insert-columns-2':
        setWelcome(false)
        editor?.chain().focus().insertColumnSection({ cols: 2 }).run()
        setInspectorTab('format')
        setFormatSubTab('layout')
        setInspectorOpen(true)
        break
      case 'insert-columns-3':
        setWelcome(false)
        editor?.chain().focus().insertColumnSection({ cols: 3 }).run()
        setInspectorTab('format')
        setFormatSubTab('layout')
        setInspectorOpen(true)
        break
      case 'insert-image':
        setWelcome(false)
        imageInputRef.current?.click()
        break
      case 'insert-shape':
        setWelcome(false)
        editor?.chain().focus().insertShapeBlock({ kind: 'rounded', label: '강조 박스' }).run()
        setInspectorTab('format')
        setInspectorOpen(true)
        break
      case 'insert-chart':
        setWelcome(false)
        editor?.chain().focus().insertChartBlock({ chartType: 'bar' }).run()
        setInspectorTab('format')
        setInspectorOpen(true)
        break
      case 'insert-equation': {
        setWelcome(false)
        const formula = window.prompt('삽입할 수식을 입력하세요:', 'E = mc²')
        if (formula && formula.trim()) {
          editor?.chain().focus().insertEquationBlock(formula.trim()).run()
        }
        break
      }
      case 'insert-footnote': {
        setWelcome(false)
        const note = window.prompt('각주(주석) 내용을 입력하세요:', '참고 출처 또는 부연 설명')
        if (note && note.trim()) {
          editor?.chain().focus().insertFootnote(note.trim()).run()
        }
        break
      }
      case 'find-replace':
        setWelcome(false)
        setFindOpen(true)
        break
      case 'sidebar-toc':
        setLeftTab('toc')
        updatePageSetup({ showThumbnails: true })
        break
      case 'sidebar-bookmarks':
        setLeftTab('bookmarks')
        updatePageSetup({ showThumbnails: true })
        break
      case 'sidebar-comments':
        setLeftTab('comments')
        updatePageSetup({ showThumbnails: true })
        break
      case 'add-bookmark':
        addCurrentBookmark()
        break
      case 'insert-rule':
        setWelcome(false)
        editor?.chain().focus().setHorizontalRule().run()
        break
      case 'insert-datetime':
        setWelcome(false)
        editor
          ?.chain()
          .focus()
          .insertContent(escapeHtml(new Date().toLocaleString('ko-KR')))
          .run()
        break
      case 'table-add-row-before':
        editor?.chain().focus().addRowBefore().run()
        break
      case 'table-add-row-after':
        editor?.chain().focus().addRowAfter().run()
        break
      case 'table-add-col-before':
        editor?.chain().focus().addColumnBefore().run()
        break
      case 'table-add-col-after':
        editor?.chain().focus().addColumnAfter().run()
        break
      case 'table-delete-row':
        editor?.chain().focus().deleteRow().run()
        break
      case 'table-delete-col':
        editor?.chain().focus().deleteColumn().run()
        break
      case 'table-merge-cells':
        editor?.chain().focus().mergeCells().run()
        break
      case 'table-split-cell':
        editor?.chain().focus().splitCell().run()
        break
      case 'table-delete':
        editor?.chain().focus().deleteTable().run()
        break
      case 'link':
        openLinkDialog()
        break
      case 'furigana-auto':
        void applyAutoFurigana()
        break
      case 'furigana-edit':
        void openFuriganaDialog()
        break
      case 'furigana-clear':
        clearFurigana()
        break
      case 'clear-format':
        editor?.chain().focus().unsetAllMarks().clearNodes().run()
        break
      case 'zoom-in':
        setZoom((value) => clampZoom(Math.round((value + 0.1) * 100) / 100))
        break
      case 'zoom-out':
        setZoom((value) => clampZoom(Math.round((value - 0.1) * 100) / 100))
        break
      case 'zoom-reset':
        setZoom(1)
        break
      case 'toggle-reading':
        setWelcome(false)
        setReadingMode((value) => !value)
        break
      case 'toggle-ruler':
        updatePageSetup({ showRuler: !pageSetup.showRuler })
        break
      case 'toggle-thumbnails':
        updatePageSetup({ showThumbnails: !pageSetup.showThumbnails })
        break
      case 'toggle-paged-view':
        updatePageSetup({
          viewMode: pageSetup.viewMode === 'paged' ? 'continuous' : 'paged'
        })
        break
      case 'toggle-inspector':
        setInspectorOpen((value) => !value)
        break
      case 'inspector-format':
        toggleInspectorTab('format')
        break
      case 'inspector-layout':
        setInspectorTab('format')
        setFormatSubTab('layout')
        setInspectorOpen(true)
        break
      case 'inspector-table':
        setInspectorTab('format')
        setFormatSubTab('table')
        setInspectorOpen(true)
        break
      case 'inspector-cell':
        setInspectorTab('format')
        setFormatSubTab('cell')
        setInspectorOpen(true)
        break
      case 'inspector-document':
        toggleInspectorTab('document')
        break
      case 'toggle-toolbar':
        setToolbarOpen((value) => !value)
        break
      case 'toggle-statusbar':
        setStatusBarOpen((value) => !value)
        break
      case 'toggle-ai':
        toggleInspectorTab('ai')
        break
      case 'ai-settings':
        setSettingsOpen(true)
        break
      case 'ai-summarize':
        triggerAi('summarize')
        break
      case 'ai-refine':
        triggerAi('refine')
        break
      case 'ai-translate':
        triggerAi('translate-en')
        break
      case 'ai-continue':
        triggerAi('continue')
        break
    }
  }

  const actionRef = useRef<(action: MenuAction) => void>(() => undefined)
  actionRef.current = handleMenuAction

  useEffect(() => {
    const unsubscribe = window.hanmac.onMenuAction((action) => actionRef.current(action))
    return unsubscribe
  }, [])

  const saveSettings = async (patch: AiSettingsPatch): Promise<void> => {
    const updated = await window.hanmac.setSettings(patch)
    setSettings(updated)
    showToast('AI 설정을 저장했습니다.', 'success')
  }

  const loadModels = (provider: AiProvider): Promise<AiModelInfo[]> => {
    return window.hanmac.aiModels(provider)
  }

  const onDragEnter = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    if (!Array.from(event.dataTransfer.types).includes('Files')) return
    dragDepth.current += 1
    setDragging(true)
  }

  const onDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  const onDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    dragDepth.current -= 1
    if (dragDepth.current <= 0) {
      dragDepth.current = 0
      setDragging(false)
    }
  }

  const insertImageFile = (file: File): void => {
    if (!editor) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setWelcome(false)
        editor.chain().focus().insertImagePro({ src: reader.result, alt: file.name }).run()
        setDirty(true)
        setInspectorTab('format')
        setInspectorOpen(true)
        showToast(`이미지 삽입: ${file.name}`, 'success')
      }
    }
    reader.readAsDataURL(file)
  }

  const addCurrentBookmark = (): void => {
    if (!editor) return
    const pos = editor.state.selection.from
    const snippet =
      editor.state.doc.textBetween(Math.max(0, pos - 2), Math.min(editor.state.doc.content.size, pos + 44), ' ', ' ').trim() ||
      '문서 위치'
    const label = window.prompt('책갈피 이름을 입력하세요:', snippet.slice(0, 22))
    if (!label || !label.trim()) return
    setBookmarks((prev) => [
      { id: `bm-${Date.now()}`, label: label.trim(), pos, snippet: snippet.slice(0, 48) },
      ...prev
    ])
    setLeftTab('bookmarks')
    updatePageSetup({ showThumbnails: true })
    showToast(`책갈피 추가: ${label.trim()}`, 'success')
  }

  const addCurrentComment = (body: string): void => {
    if (!editor) return
    const { from, to } = editor.state.selection
    const quote =
      from !== to
        ? editor.state.doc.textBetween(from, to, ' ', ' ').trim().slice(0, 46)
        : editor.state.doc.textBetween(Math.max(0, from - 2), Math.min(editor.state.doc.content.size, from + 36), ' ', ' ').trim().slice(0, 46)
    setComments((prev) => [
      {
        id: `cm-${Date.now()}`,
        quote,
        body,
        pos: from,
        createdAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
      },
      ...prev
    ])
    showToast('메모를 추가했습니다.', 'success')
  }

  const applyTemplate = (template: DocumentTemplate): void => {
    if (!editor) return
    editor.commands.setContent(template.html, false)
    if (template.pageSetup) {
      updatePageSetup(template.pageSetup)
    }
    setDocState({
      path: null,
      name: `${template.title}.Too`,
      kind: 'new',
      meta: null
    })
    setDirty(template.id !== 'blank')
    setWelcome(false)
    setBookmarks([])
    setComments([])
    updateEditorStats(editor)
    showToast(`“${template.title}” 템플릿으로 새 문서를 만들었습니다.`, 'success')
  }

  const onDrop = async (event: DragEvent<HTMLDivElement>): Promise<void> => {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (!file) return

    // 이미지 파일 드래그앤드롭: Apple Pages처럼 현재 커서 위치에 바로 삽입
    if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(file.name)) {
      insertImageFile(file)
      return
    }

    if (!(await ensureDiscard())) return

    setBusy('문서를 여는 중…')
    try {
      const result = await window.hanmac.parseBuffer(await file.arrayBuffer(), file.name)
      applyOpenResult(result)
    } catch (error) {
      showToast(errorMessage(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  const isBookReading = readingMode && !welcome

  return (
    <div
      className="app"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(event) => void onDrop(event)}
    >
      {!isBookReading && (
        <Titlebar
          name={docState.name}
          kind={docState.kind}
          dirty={dirty}
          path={docState.path}
          inspectorOpen={inspectorOpen}
          inspectorTab={inspectorTab}
          thumbnailsOpen={pageSetup.showThumbnails}
          readingMode={readingMode}
          zoom={zoom}
          onZoomChange={(next) => setZoom(clampZoom(next))}
          onMenuAction={(type) => handleMenuAction({ type })}
          onNew={() => void newDocument()}
          onOpen={() => void openDialog()}
          onOpenCloud={() => setCloudOpen(true)}
          onSave={() => void saveCurrentDocument()}
          onSaveAsHwpx={() => void saveHwpx(true)}
          onSaveAsDocx={() => void saveDocx(true)}
          onExport={(kind) => void exportDocument(kind)}
          onToggleReading={() => {
            setWelcome(false)
            setReadingMode((value) => !value)
          }}
          onToggleThumbnails={() =>
            updatePageSetup({ showThumbnails: !pageSetup.showThumbnails })
          }
          onToggleInspectorTab={toggleInspectorTab}
          onSettings={() => setSettingsOpen(true)}
        />
      )}

      {editor && toolbarOpen && !isBookReading && (
        <Toolbar
          editor={editor}
          fonts={fonts}
          aiOpen={inspectorOpen && inspectorTab === 'ai'}
          onToggleAi={() => toggleInspectorTab('ai')}
          onOpenLink={openLinkDialog}
          onAutoFurigana={() => void applyAutoFurigana()}
        />
      )}

      <div className="workspace">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) insertImageFile(file)
            e.target.value = ''
          }}
        />
        {!isBookReading && !welcome && (
          <PageThumbnails
            open={pageSetup.showThumbnails}
            activeTab={leftTab}
            onTabChange={setLeftTab}
            editor={editor}
            pageCount={stats.pages}
            activePage={activePageIndex}
            setup={pageSetup}
            previewText={editor?.getText({ blockSeparator: '\n' }) ?? ''}
            bookmarks={bookmarks}
            comments={comments}
            onSelectPage={(idx) => {
              setActivePageIndex(idx)
              if (canvasRef.current) {
                const stride = pageDimensions.heightPx + PAGE_GAP_PX
                const offset = pageOffsetsRef.current[idx] ?? idx * stride
                const top = Math.round(offset * zoom)
                canvasRef.current.scrollTo({ top, behavior: 'smooth' })
              }
            }}
            onAddBookmark={addCurrentBookmark}
            onDeleteBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
            onAddComment={addCurrentComment}
            onDeleteComment={(id) => setComments((prev) => prev.filter((c) => c.id !== id))}
            onJumpToPos={(pos) => {
              if (!editor) return
              const safePos = Math.max(1, Math.min(pos, editor.state.doc.content.size))
              editor.chain().focus().setTextSelection(safePos).scrollIntoView().run()
            }}
            onClose={() => updatePageSetup({ showThumbnails: false })}
          />
        )}

        {isBookReading ? (
          <ReadingModeView
            title={docState.name}
            html={editor?.getHTML() ?? '<p></p>'}
            zoom={zoom}
            onExitReading={() => setReadingMode(false)}
            onContextMenu={onEditorContextMenu}
          />
        ) : (
          <main
            className="canvas"
            ref={canvasRef}
            style={{ paddingTop: !welcome && pageSetup.showRuler ? 0 : undefined }}
            onScroll={(e) => {
              const scrollTop = e.currentTarget.scrollTop
              const strideScaled = Math.max(200, (pageDimensions.heightPx + PAGE_GAP_PX) * zoom)
              const idx = Math.max(
                0,
                Math.min(stats.pages - 1, Math.floor((scrollTop + strideScaled * 0.35) / strideScaled))
              )
              if (idx !== activePageIndex) setActivePageIndex(idx)
            }}
          >
            {!welcome && pageSetup.showRuler && <PageRuler setup={pageSetup} zoom={zoom} />}

            {!welcome && (
              <FindReplaceBar
                open={findOpen}
                editor={editor}
                onClose={() => setFindOpen(false)}
                onToast={showToast}
              />
            )}

            {welcome && (
              <Welcome
                recent={recent}
                onNew={() => void newDocument()}
                onSelectTemplate={applyTemplate}
                onOpen={() => void openDialog()}
                onOpenCloud={() => setCloudOpen(true)}
                onOpenRecent={(path) => void openPath(path)}
                version={version}
              />
            )}

            {!welcome && hwpNotice && (
              <div className="notice" style={{ marginTop: pageSetup.showRuler ? '18px' : undefined }}>
                <Info size={15} />
                <span>{hwpNotice}</span>
                <button type="button" onClick={() => setHwpNotice(null)} title="안내 닫기">
                  <X size={13} />
                </button>
              </div>
            )}

            <div
              className={`page ${pageSetup.viewMode === 'paged' ? 'page-mode-paged' : 'page-mode-continuous'} ${pageSetup.columns > 1 ? 'page-multi-col' : ''}`}
              style={
                {
                  zoom,
                  display: welcome ? 'none' : undefined,
                  width: `${pageDimensions.widthPx}px`,
                  minHeight: `${pageDimensions.heightPx}px`,
                  padding: `${marginTopPx}px ${marginRightPx}px ${marginBottomPx}px ${marginLeftPx}px`,
                  marginTop: pageSetup.showRuler ? '22px' : undefined,
                  position: 'relative',
                  backgroundColor: pageSetup.pageBgColor || '#fffdf8',
                  '--page-ml': `${marginLeftPx}px`,
                  '--page-mr': `${marginRightPx}px`,
                  '--page-mt': `${marginTopPx}px`,
                  '--page-mb': `${marginBottomPx}px`,
                  '--doc-cols': String(pageSetup.columns || 1),
                  '--doc-col-gap': `${pageSetup.columnGapMm ?? 8}mm`,
                  '--doc-col-rule':
                    pageSetup.columnRule && pageSetup.columnRule !== 'none'
                      ? `1px ${pageSetup.columnRule} ${pageSetup.columnRuleColor || '#d5cebf'}`
                      : 'none'
                } as CSSProperties
              }
              onContextMenu={onEditorContextMenu}
            >
              {/* 첫 페이지 상단 여백 내 머리말 (Header) */}
              {pageSetup.headerText.trim() && (
                <div
                  className="page-running-header"
                  style={{
                    left: `${marginLeftPx}px`,
                    right: `${marginRightPx}px`,
                    top: `${Math.max(12, Math.round(marginTopPx * 0.4))}px`
                  }}
                >
                  {pageSetup.headerText}
                </div>
              )}

              <EditorContent editor={editor} />

              {/* 마지막 페이지 하단 여백 내 꼬리말 및 쪽 번호 (절대 본문과 겹치지 않음) */}
              {pageSetup.viewMode === 'paged' &&
                (pageSetup.showPageNumbers || pageSetup.footerText.trim()) && (
                  <div
                    className="page-running-footer"
                    style={{
                      bottom: `${Math.max(12, Math.round(marginBottomPx * 0.34))}px`,
                      left: `${marginLeftPx}px`,
                      right: `${marginRightPx}px`
                    }}
                  >
                    <span>{pageSetup.footerText}</span>
                    {pageSetup.showPageNumbers && (
                      <span className="page-number-pill">
                        {stats.pages} / {stats.pages}
                      </span>
                    )}
                  </div>
                )}
            </div>
          </main>
        )}

        {!isBookReading && (
          <PagesInspector
            open={inspectorOpen}
            activeTab={inspectorTab}
            formatSubTab={formatSubTab}
            onTabChange={(tab) => {
              setInspectorTab(tab)
              setInspectorOpen(true)
            }}
            onFormatSubTabChange={(sub) => setFormatSubTab(sub)}
            onClose={() => setInspectorOpen(false)}
            editor={editor}
            fonts={fonts}
            pageSetup={pageSetup}
            onPageSetupChange={updatePageSetup}
            onPrint={() => void printCurrentDocument()}
            onExportEpub={() => void exportDocument('epub')}
            onEnterReading={() => {
              setWelcome(false)
              setReadingMode(true)
            }}
            onInsertImage={() => handleMenuAction({ type: 'insert-image' })}
            onInsertEquation={() => handleMenuAction({ type: 'insert-equation' })}
            onInsertFootnote={() => handleMenuAction({ type: 'insert-footnote' })}
            onAutoFurigana={() => void applyAutoFurigana()}
            onEditFurigana={() => void openFuriganaDialog()}
            onClearFurigana={clearFurigana}
            aiSettings={settings}
            aiRequest={aiRequest}
            getSelection={() => {
              if (!editor) return ''
              const { from, to } = editor.state.selection
              return editor.state.doc.textBetween(from, to, '\n', ' ')
            }}
            getDocumentText={() => editor?.getText({ blockSeparator: '\n' }) ?? ''}
            hasSelection={hasSelection}
            onInsertAi={insertAiText}
            onUpdateAiSettings={saveSettings}
            onOpenAiSettings={() => setSettingsOpen(true)}
            onToast={showToast}
          />
        )}
      </div>

      {statusBarOpen && !isBookReading && (
        <StatusBar
          name={docState.name}
          kind={docState.kind}
          path={docState.path}
          dirty={dirty}
          pages={stats.pages}
          chars={stats.chars}
          words={stats.words}
          zoom={zoom}
          onZoomIn={() => setZoom((value) => clampZoom(Math.round((value + 0.1) * 100) / 100))}
          onZoomOut={() =>
            setZoom((value) => clampZoom(Math.round((value - 0.1) * 100) / 100))
          }
          onZoomReset={() => setZoom(1)}
          onShowInFolder={() => {
            if (docState.path) void window.hanmac.showItemInFolder(docState.path)
          }}
        />
      )}

      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={saveSettings}
        onModels={loadModels}
      />

      <LinkDialog
        open={linkOpen}
        initialUrl={linkInitial}
        onClose={() => setLinkOpen(false)}
        onApply={applyLink}
      />

      <FuriganaDialog
        open={furiganaOpen}
        baseText={furiganaBase}
        initialReading={furiganaInitial}
        onClose={() => setFuriganaOpen(false)}
        onApply={applyManualFurigana}
      />

      <EditorContextMenu
        open={contextMenu.open}
        x={contextMenu.x}
        y={contextMenu.y}
        selectedText={contextMenu.selectedText}
        hasFurigana={Boolean(editor?.isActive('furigana'))}
        inTable={Boolean(editor?.isActive('table'))}
        onClose={() => setContextMenu((prev) => ({ ...prev, open: false }))}
        onCut={() => void cutSelection()}
        onCopy={() => void copySelection()}
        onPaste={() => void pasteFromClipboard()}
        onSelectAll={() => editor?.chain().focus().selectAll().run()}
        onAutoFurigana={() => void applyAutoFurigana()}
        onEditFurigana={() => void openFuriganaDialog()}
        onClearFurigana={clearFurigana}
        onBold={() => editor?.chain().focus().toggleBold().run()}
        onItalic={() => editor?.chain().focus().toggleItalic().run()}
        onUnderline={() => editor?.chain().focus().toggleUnderline().run()}
        onClearFormat={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
        onAiTranslate={() => triggerAi('translate-en')}
        onAiRefine={() => triggerAi('refine')}
        onTableAction={(type) => handleMenuAction({ type: type as MenuAction['type'] })}
      />

      <CloudDocDialog
        open={cloudOpen}
        onClose={() => setCloudOpen(false)}
        onSubmitUrl={(urlOrId) => void openCloudUrl(urlOrId)}
        onOpenFinderGdoc={() => void openGdocDialog()}
        onOpenLocalPath={(path) => void openPath(path)}
      />

      {busy && (
        <div className="busy-overlay">
          <div className="busy-card">
            <Loader2 size={18} className="spin" />
            <span>{busy}</span>
          </div>
        </div>
      )}

      {dragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            <Upload size={30} />
            <strong>파일을 놓아 열기</strong>
            <span>.Too · HWP · HWPX · DOC · DOCX · 구글독스(.gdoc) · MS Publisher(.pub)</span>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.tone}`} role="status">
          {toast.tone === 'success' ? (
            <Check size={15} />
          ) : toast.tone === 'error' ? (
            <AlertCircle size={15} />
          ) : (
            <Info size={15} />
          )}
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} title="닫기">
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  )
}
