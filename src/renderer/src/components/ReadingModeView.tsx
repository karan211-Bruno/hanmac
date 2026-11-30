import {
  AlignJustify,
  AlignLeft,
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FileText,
  Indent,
  Moon,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Sun,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

export type ReadingLayout = 'spread' | 'single' | 'scroll'
export type ReadingTheme = 'paper' | 'white' | 'sepia' | 'night'
export type ReadingFont = 'serif' | 'sans' | 'original'
export type ReadingAlign = 'justify' | 'left' | 'original'
export type ReadingMargin = 'narrow' | 'normal' | 'wide'

export interface ReadingPrefs {
  layout: ReadingLayout
  theme: ReadingTheme
  font: ReadingFont
  fontSize: number
  lineHeight: number
  paraSpacing: number
  align: ReadingAlign
  firstLineIndent: boolean
  margin: ReadingMargin
}

const STORAGE_KEY = 'hanmac.readingPrefs.v1'

const DEFAULT_PREFS: ReadingPrefs = {
  layout: 'spread',
  theme: 'paper',
  font: 'serif',
  fontSize: 17,
  lineHeight: 1.95,
  paraSpacing: 0.75,
  align: 'justify',
  firstLineIndent: true,
  margin: 'normal'
}

function loadPrefs(): ReadingPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PREFS }
    const parsed = JSON.parse(raw) as Partial<ReadingPrefs>
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      fontSize:
        typeof parsed.fontSize === 'number'
          ? Math.max(12, Math.min(36, parsed.fontSize))
          : DEFAULT_PREFS.fontSize,
      lineHeight:
        typeof parsed.lineHeight === 'number'
          ? Math.max(1.3, Math.min(2.8, parsed.lineHeight))
          : DEFAULT_PREFS.lineHeight,
      paraSpacing:
        typeof parsed.paraSpacing === 'number'
          ? Math.max(0.2, Math.min(2.0, parsed.paraSpacing))
          : DEFAULT_PREFS.paraSpacing
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

interface Props {
  title: string
  html: string
  zoom: number
  onExitReading: () => void
  onContextMenu?: (event: React.MouseEvent<HTMLDivElement>) => void
}

/** HTML 본문을 문단/표/제목 단위 블록 배열과 페이지들로 분할한다. */
function paginateHtml(html: string, prefs: ReadingPrefs): string[][] {
  if (typeof DOMParser === 'undefined') return [[html || '<p></p>']]
  const doc = new DOMParser().parseFromString(`<div id="read-root">${html}</div>`, 'text/html')
  const root = doc.getElementById('read-root')
  if (!root) return [[html || '<p></p>']]

  const charsPerLine =
    prefs.margin === 'narrow'
      ? Math.max(18, Math.floor(450 / prefs.fontSize))
      : prefs.margin === 'wide'
        ? Math.max(22, Math.floor(620 / prefs.fontSize))
        : Math.max(20, Math.floor(530 / prefs.fontSize))

  const linesPerPage = Math.max(
    10,
    Math.floor(760 / (prefs.fontSize * prefs.lineHeight))
  )

  const pages: string[][] = []
  let currentPage: string[] = []
  let currentLines = 0

  const flushPage = (): void => {
    if (currentPage.length > 0) {
      pages.push(currentPage)
      currentPage = []
      currentLines = 0
    }
  }

  const children = Array.from(root.children)
  if (children.length === 0) {
    return [[root.innerHTML || '<p></p>']]
  }

  for (const el of children) {
    const htmlEl = el as HTMLElement
    if (
      htmlEl.classList.contains('page-break') ||
      htmlEl.getAttribute('data-page-break') === 'true'
    ) {
      flushPage()
      continue
    }

    const tag = htmlEl.tagName.toLowerCase()
    const textLen = (htmlEl.textContent ?? '').trim().length

    let estLines = 1
    if (tag === 'table') {
      const rowCount = htmlEl.querySelectorAll('tr').length || 1
      estLines = rowCount * 2.2 + 1.5
    } else if (/^h[1-4]$/.test(tag)) {
      estLines = Math.ceil(Math.max(1, textLen) / (charsPerLine * 0.7)) + 1.8
    } else {
      estLines =
        Math.max(1, Math.ceil(textLen / charsPerLine)) + prefs.paraSpacing * 0.65
    }

    if (currentLines + estLines > linesPerPage && currentPage.length > 0) {
      flushPage()
    }

    currentPage.push(htmlEl.outerHTML)
    currentLines += estLines
  }

  flushPage()
  return pages.length > 0 ? pages : [['<p></p>']]
}

const THEME_CONFIG: Record<
  ReadingTheme,
  {
    label: string
    canvasBg: string
    coverBg: string
    coverBorder: string
    pageBg: string
    pageStack: string
    ink: string
    muted: string
    border: string
    barBg: string
  }
> = {
  paper: {
    label: '미색 종이',
    canvasBg: '#2b2520',
    coverBg: '#4a3528',
    coverBorder: '#35241a',
    pageBg: '#fbf7ee',
    pageStack: '#e9e1cf',
    ink: '#221e18',
    muted: '#786f60',
    border: '#dcd4c4',
    barBg: 'rgba(248, 243, 233, 0.96)'
  },
  white: {
    label: '밝은 종이',
    canvasBg: '#23262b',
    coverBg: '#39414d',
    coverBorder: '#272d36',
    pageBg: '#ffffff',
    pageStack: '#e6e9ef',
    ink: '#18191b',
    muted: '#6c7078',
    border: '#dcdfe5',
    barBg: 'rgba(250, 251, 253, 0.96)'
  },
  sepia: {
    label: '고서적(세피아)',
    canvasBg: '#241d15',
    coverBg: '#523822',
    coverBorder: '#382515',
    pageBg: '#f4ead5',
    pageStack: '#dfd0b3',
    ink: '#2d2418',
    muted: '#7a6a53',
    border: '#d3c3a8',
    barBg: 'rgba(242, 231, 209, 0.96)'
  },
  night: {
    label: '야간 독서',
    canvasBg: '#0b0b0a',
    coverBg: '#1c1a17',
    coverBorder: '#2c2924',
    pageBg: '#181714',
    pageStack: '#25231e',
    ink: '#e6e0d4',
    muted: '#968e80',
    border: '#2f2d28',
    barBg: 'rgba(32, 30, 26, 0.96)'
  }
}

export function ReadingModeView({
  title,
  html,
  zoom,
  onExitReading,
  onContextMenu
}: Props) {
  const [prefs, setPrefs] = useState<ReadingPrefs>(() => loadPrefs())
  const [pageIndex, setPageIndex] = useState(0)
  // 책 읽기 모드 진입 시 모든 메뉴는 기본적으로 숨김
  const [menuVisible, setMenuVisible] = useState(false)
  const [paraDetailOpen, setParaDetailOpen] = useState(true)
  const [showHint, setShowHint] = useState(true)
  const [hoverSide, setHoverSide] = useState<'left' | 'right' | null>(null)

  const longPressTimerRef = useRef<number | null>(null)
  const longPressTriggeredRef = useRef(false)
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 2800)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // ignore
    }
  }, [prefs])

  const pages = useMemo(() => paginateHtml(html, prefs), [html, prefs])
  const totalPages = pages.length
  const step = prefs.layout === 'spread' ? 2 : 1

  useEffect(() => {
    setPageIndex((prev) => {
      const clamped = Math.max(0, Math.min(prev, Math.max(0, totalPages - 1)))
      return prefs.layout === 'spread' ? clamped - (clamped % 2) : clamped
    })
  }, [totalPages, prefs.layout])

  const canPrev = pageIndex > 0
  const canNext = pageIndex + step < totalPages

  const goPrev = (): void => {
    setPageIndex((prev) => Math.max(0, prev - step))
  }

  const goNext = (): void => {
    setPageIndex((prev) => Math.min(Math.max(0, totalPages - 1), prev + step))
  }

  // 키보드 좌/우 화살표, PageUp/PageDown으로 책장 넘기기, Esc로 메뉴 닫기 또는 편집 모드 복귀
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && /^(input|select|textarea)$/i.test(target.tagName)) return
      if (
        prefs.layout !== 'scroll' &&
        (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ')
      ) {
        event.preventDefault()
        setPageIndex((prev) => (prev + step < totalPages ? prev + step : prev))
      } else if (
        prefs.layout !== 'scroll' &&
        (event.key === 'ArrowLeft' || event.key === 'PageUp')
      ) {
        event.preventDefault()
        setPageIndex((prev) => Math.max(0, prev - step))
      } else if (event.key === 'Escape') {
        event.preventDefault()
        onExitReading()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [prefs.layout, step, totalPages, onExitReading])

  const clearLongPressTimer = (): void => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  const startLongPress = (clientX: number, clientY: number): void => {
    clearLongPressTimer()
    longPressTriggeredRef.current = false
    pointerStartRef.current = { x: clientX, y: clientY }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true
      setMenuVisible(true)
    }, 420)
  }

  const moveLongPress = (clientX: number, clientY: number): void => {
    if (!pointerStartRef.current) return
    const dx = Math.abs(clientX - pointerStartRef.current.x)
    const dy = Math.abs(clientY - pointerStartRef.current.y)
    if (dx > 12 || dy > 12) {
      clearLongPressTimer()
    }
  }

  const endLongPress = (): void => {
    clearLongPressTimer()
  }

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>): void => {
    event.preventDefault()
    const selection = window.getSelection()?.toString().trim() ?? ''
    if (selection && onContextMenu) {
      onContextMenu(event)
      return
    }
    setMenuVisible((prev) => !prev)
  }

  const handleBookSurfaceClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    // 길게 누르기가 이미 발동된 경우 클릭 이벤트는 무시
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false
      return
    }
    // 텍스트 드래그 선택 중이면 메뉴 토글이나 책장 넘기기를 하지 않음
    const selection = window.getSelection()?.toString().trim() ?? ''
    if (selection.length > 0) return

    const rect = event.currentTarget.getBoundingClientRect()
    const relX = (event.clientX - rect.left) / Math.max(1, rect.width)

    if (prefs.layout !== 'scroll') {
      if (relX <= 0.16 && canPrev) {
        goPrev()
        return
      }
      if (relX >= 0.84 && canNext) {
        goNext()
        return
      }
    }

    // 책 가운데 영역을 마우스로 클릭하거나 터치하면 메뉴 표시/숨김 토글
    setMenuVisible((prev) => !prev)
  }

  const updatePref = <K extends keyof ReadingPrefs>(
    key: K,
    value: ReadingPrefs[K]
  ): void => {
    setPrefs((prev) => ({ ...prev, [key]: value }))
  }

  const resetPrefs = (): void => {
    setPrefs({ ...DEFAULT_PREFS })
  }

  const theme = THEME_CONFIG[prefs.theme]
  const fontFamilyCss =
    prefs.font === 'serif'
      ? '"함초롬바탕", "AppleMyungjo", "Nanum Myeongjo", "Batang", "Georgia", serif'
      : prefs.font === 'sans'
        ? '"함초롬돋움", "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", sans-serif'
        : undefined

  const paddingHorizontal =
    prefs.margin === 'narrow' ? '82px' : prefs.margin === 'wide' ? '40px' : '62px'

  const dynamicCss = `
    .reading-book-content {
      color: ${theme.ink};
      font-size: ${prefs.fontSize}px !important;
      line-height: ${prefs.lineHeight} !important;
      ${fontFamilyCss ? `font-family: ${fontFamilyCss} !important;` : ''}
      word-break: keep-all;
      overflow-wrap: break-word;
    }
    .reading-book-content p,
    .reading-book-content span,
    .reading-book-content li {
      font-size: inherit !important;
      line-height: inherit !important;
      ${fontFamilyCss ? `font-family: inherit !important;` : ''}
      color: inherit;
    }
    .reading-book-content p {
      margin: 0 0 ${prefs.paraSpacing}em !important;
      ${prefs.align !== 'original' ? `text-align: ${prefs.align} !important;` : ''}
      ${prefs.firstLineIndent ? 'text-indent: 1em;' : 'text-indent: 0;'}
    }
    .reading-book-content h1,
    .reading-book-content h2,
    .reading-book-content h3,
    .reading-book-content h4 {
      color: ${theme.ink};
      line-height: 1.38 !important;
      margin: 1.1em 0 0.5em !important;
      text-indent: 0 !important;
    }
    .reading-book-content h1 { font-size: ${Math.round(prefs.fontSize * 1.65)}px !important; }
    .reading-book-content h2 { font-size: ${Math.round(prefs.fontSize * 1.38)}px !important; }
    .reading-book-content h3 { font-size: ${Math.round(prefs.fontSize * 1.18)}px !important; }
    .reading-book-content table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.9em 0;
    }
    .reading-book-content td,
    .reading-book-content th {
      border: 1px solid ${theme.border};
      padding: 8px 10px;
      text-indent: 0 !important;
    }
    .reading-book-content blockquote {
      border-left: 3px solid #a8432f;
      margin: 1em 0;
      padding: 0.2em 0 0.2em 1em;
      color: ${theme.muted};
    }
    .reading-book-content .hanmac-ruby::before {
      color: ${theme.muted};
    }
  `

  const leftPageBlocks = pages[pageIndex] ?? ['<p></p>']
  const rightPageBlocks =
    prefs.layout === 'spread' && pageIndex + 1 < totalPages ? pages[pageIndex + 1] : null

  return (
    <div
      className="reading-mode-fullscreen"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: theme.canvasBg,
        backgroundImage:
          'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.35) 100%)',
        color: theme.ink,
        userSelect: 'text',
        overflow: 'hidden'
      }}
      onContextMenu={handleContextMenu}
      onMouseMove={(e) => {
        if (e.clientY <= 18 && !menuVisible) {
          setMenuVisible(true)
        }
      }}
    >
      <style>{dynamicCss}</style>

      {/* 마우스 클릭·우클릭·길게 터치 시 나타나는 플로팅 상단 메뉴 */}
      {menuVisible && (
        <div
          style={{
            position: 'fixed',
            top: '16px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 260,
            width: 'min(1180px, 95vw)',
            backgroundColor: theme.barBg,
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: `1px solid ${theme.border}`,
            borderRadius: '14px',
            boxShadow: '0 18px 44px rgba(0, 0, 0, 0.35)',
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* 1줄: 되돌아가기 + 책 모양(두쪽/한쪽/스크롤) + 글자 크기 + 서체 + 문단 모양 + 테마 + 닫기 */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
              fontSize: '12px'
            }}
          >
            <button
              type="button"
              onClick={onExitReading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                height: '32px',
                padding: '0 13px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#a8432f',
                color: '#fff',
                cursor: 'pointer',
                fontSize: '12.5px',
                fontWeight: 700,
                boxShadow: '0 2px 8px rgba(168, 67, 47, 0.35)'
              }}
              title="책 읽기 모드를 끝내고 편집 화면으로 되돌아가기 (Esc)"
            >
              <ArrowLeft size={14} /> 편집 화면으로 되돌아가기
            </button>

            <div
              style={{
                width: '1px',
                height: '20px',
                backgroundColor: theme.border,
                margin: '0 2px'
              }}
            />

            {/* 보기 방식: 두 쪽 책 / 한 쪽 책 / 연속 스크롤 */}
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                overflow: 'hidden',
                backgroundColor: theme.pageBg
              }}
            >
              <button
                type="button"
                onClick={() => updatePref('layout', 'spread')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: prefs.layout === 'spread' ? 700 : 500,
                  backgroundColor: prefs.layout === 'spread' ? '#a8432f' : 'transparent',
                  color: prefs.layout === 'spread' ? '#fff' : theme.ink
                }}
              >
                <Columns2 size={13} /> 두 쪽 책
              </button>
              <button
                type="button"
                onClick={() => updatePref('layout', 'single')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  border: 'none',
                  borderLeft: `1px solid ${theme.border}`,
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: prefs.layout === 'single' ? 700 : 500,
                  backgroundColor: prefs.layout === 'single' ? '#a8432f' : 'transparent',
                  color: prefs.layout === 'single' ? '#fff' : theme.ink
                }}
              >
                <FileText size={13} /> 한 쪽 책
              </button>
              <button
                type="button"
                onClick={() => updatePref('layout', 'scroll')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  border: 'none',
                  borderLeft: `1px solid ${theme.border}`,
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: prefs.layout === 'scroll' ? 700 : 500,
                  backgroundColor: prefs.layout === 'scroll' ? '#a8432f' : 'transparent',
                  color: prefs.layout === 'scroll' ? '#fff' : theme.ink
                }}
              >
                <ScrollText size={13} /> 연속 스크롤
              </button>
            </div>

            {/* 글자 크기 조절 */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 7px',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.pageBg
              }}
              title="글자 크기 조절"
            >
              <button
                type="button"
                onClick={() => updatePref('fontSize', Math.max(12, prefs.fontSize - 1))}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: theme.ink,
                  cursor: 'pointer',
                  padding: '3px 6px',
                  fontWeight: 700
                }}
              >
                가-
              </button>
              <span style={{ minWidth: '38px', textAlign: 'center', fontWeight: 700 }}>
                {prefs.fontSize}px
              </span>
              <button
                type="button"
                onClick={() => updatePref('fontSize', Math.min(36, prefs.fontSize + 1))}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: theme.ink,
                  cursor: 'pointer',
                  padding: '3px 6px',
                  fontWeight: 700
                }}
              >
                가+
              </button>
            </div>

            {/* 서체 선택 */}
            <select
              value={prefs.font}
              onChange={(e) => updatePref('font', e.target.value as ReadingFont)}
              style={{
                height: '30px',
                padding: '0 8px',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.pageBg,
                color: theme.ink,
                fontSize: '11.5px'
              }}
            >
              <option value="serif">명조 (책 본문체)</option>
              <option value="sans">고딕 (산세리프)</option>
              <option value="original">원본 서체 유지</option>
            </select>

            {/* 문단 모양 세부 설정 토글 */}
            <button
              type="button"
              onClick={() => setParaDetailOpen((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                height: '30px',
                padding: '0 10px',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                backgroundColor: paraDetailOpen ? 'rgba(168, 67, 47, 0.14)' : theme.pageBg,
                color: theme.ink,
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 600
              }}
            >
              <SlidersHorizontal size={13} /> 문단 모양
            </button>

            {/* 종이 테마 선택 */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 6px',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.pageBg
              }}
            >
              {(['paper', 'white', 'sepia', 'night'] as ReadingTheme[]).map((tKey) => {
                const tConf = THEME_CONFIG[tKey]
                const active = prefs.theme === tKey
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => updatePref('theme', tKey)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      padding: '3px 7px',
                      borderRadius: '6px',
                      border: active ? '1.5px solid #a8432f' : `1px solid ${tConf.border}`,
                      backgroundColor: tConf.pageBg,
                      color: tConf.ink,
                      cursor: 'pointer',
                      fontSize: '11px',
                      fontWeight: active ? 700 : 500
                    }}
                  >
                    {tKey === 'night' ? <Moon size={11} /> : <Sun size={11} />}
                    {tConf.label}
                  </button>
                )
              })}
            </div>

            <div style={{ flex: '1 1 auto' }} />

            <button
              type="button"
              onClick={() => setMenuVisible(false)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                height: '30px',
                padding: '0 10px',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.pageBg,
                color: theme.muted,
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 600
              }}
              title="메뉴 숨기고 책만 보기"
            >
              <X size={13} /> 메뉴 숨기기
            </button>
          </div>

          {/* 2줄: 문단 모양 (줄 간격 · 문단 간격 · 정렬 · 첫 줄 들여쓰기 · 여백) */}
          {paraDetailOpen && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '14px',
                paddingTop: '8px',
                borderTop: `1px solid ${theme.border}`,
                fontSize: '11.5px',
                color: theme.ink
              }}
            >
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: theme.muted, fontWeight: 600 }}>줄 간격</span>
                <select
                  value={String(prefs.lineHeight)}
                  onChange={(e) => updatePref('lineHeight', Number(e.target.value))}
                  style={{
                    height: '26px',
                    padding: '0 6px',
                    borderRadius: '6px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor: theme.pageBg,
                    color: theme.ink,
                    fontSize: '11.5px'
                  }}
                >
                  <option value="1.55">좁게 (1.55)</option>
                  <option value="1.8">표준 (1.80)</option>
                  <option value="1.95">책 본문 (1.95)</option>
                  <option value="2.2">넓게 (2.20)</option>
                  <option value="2.5">아주 넓게 (2.50)</option>
                </select>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: theme.muted, fontWeight: 600 }}>문단 간격</span>
                <select
                  value={String(prefs.paraSpacing)}
                  onChange={(e) => updatePref('paraSpacing', Number(e.target.value))}
                  style={{
                    height: '26px',
                    padding: '0 6px',
                    borderRadius: '6px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor: theme.pageBg,
                    color: theme.ink,
                    fontSize: '11.5px'
                  }}
                >
                  <option value="0.35">촘촘하게</option>
                  <option value="0.75">보통 (책 스타일)</option>
                  <option value="1.15">여유 있게</option>
                  <option value="1.6">넓게</option>
                </select>
              </label>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ color: theme.muted, fontWeight: 600 }}>정렬</span>
                <button
                  type="button"
                  onClick={() => updatePref('align', 'justify')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor:
                      prefs.align === 'justify' ? 'rgba(168, 67, 47, 0.16)' : theme.pageBg,
                    color: theme.ink,
                    cursor: 'pointer',
                    fontWeight: prefs.align === 'justify' ? 700 : 500
                  }}
                >
                  <AlignJustify size={12} /> 양쪽
                </button>
                <button
                  type="button"
                  onClick={() => updatePref('align', 'left')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor:
                      prefs.align === 'left' ? 'rgba(168, 67, 47, 0.16)' : theme.pageBg,
                    color: theme.ink,
                    cursor: 'pointer',
                    fontWeight: prefs.align === 'left' ? 700 : 500
                  }}
                >
                  <AlignLeft size={12} /> 왼쪽
                </button>
              </div>

              <button
                type="button"
                onClick={() => updatePref('firstLineIndent', !prefs.firstLineIndent)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 9px',
                  borderRadius: '6px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: prefs.firstLineIndent
                    ? 'rgba(168, 67, 47, 0.16)'
                    : theme.pageBg,
                  color: theme.ink,
                  cursor: 'pointer',
                  fontWeight: prefs.firstLineIndent ? 700 : 500
                }}
              >
                <Indent size={12} /> 첫 줄 들여쓰기 {prefs.firstLineIndent ? '켜짐' : '꺼짐'}
              </button>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: theme.muted, fontWeight: 600 }}>여백</span>
                <select
                  value={prefs.margin}
                  onChange={(e) => updatePref('margin', e.target.value as ReadingMargin)}
                  style={{
                    height: '26px',
                    padding: '0 6px',
                    borderRadius: '6px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor: theme.pageBg,
                    color: theme.ink,
                    fontSize: '11.5px'
                  }}
                >
                  <option value="narrow">넓은 여백 (집중 독서)</option>
                  <option value="normal">표준 책 여백</option>
                  <option value="wide">좁은 여백 (많은 글자)</option>
                </select>
              </label>

              <button
                type="button"
                onClick={resetPrefs}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.pageBg,
                  color: theme.muted,
                  cursor: 'pointer'
                }}
              >
                <RotateCcw size={12} /> 기본값
              </button>
            </div>
          )}
        </div>
      )}

      {/* 전체화면 중앙 책 모양 뷰어 영역 */}
      <div
        style={{
          flex: '1 1 auto',
          width: '100%',
          height: '100%',
          overflow: 'auto',
          display: 'flex',
          alignItems: prefs.layout === 'scroll' ? 'flex-start' : 'center',
          justifyContent: 'center',
          padding: prefs.layout === 'scroll' ? '36px 24px 64px' : '20px 28px',
          position: 'relative'
        }}
        onMouseDown={(e) => {
          if (e.button === 0) startLongPress(e.clientX, e.clientY)
        }}
        onMouseMove={(e) => moveLongPress(e.clientX, e.clientY)}
        onMouseUp={endLongPress}
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            const t = e.touches[0]
            startLongPress(t.clientX, t.clientY)
            touchSwipeStartRef.current = { x: t.clientX, y: t.clientY }
          } else {
            clearLongPressTimer()
            touchSwipeStartRef.current = null
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 1) {
            moveLongPress(e.touches[0].clientX, e.touches[0].clientY)
          } else {
            clearLongPressTimer()
          }
        }}
        onTouchEnd={(e) => {
          endLongPress()
          if (
            !longPressTriggeredRef.current &&
            touchSwipeStartRef.current &&
            e.changedTouches.length === 1 &&
            prefs.layout !== 'scroll'
          ) {
            const dx = e.changedTouches[0].clientX - touchSwipeStartRef.current.x
            const dy = Math.abs(e.changedTouches[0].clientY - touchSwipeStartRef.current.y)
            if (Math.abs(dx) > 56 && Math.abs(dx) > dy * 1.4) {
              if (dx < 0 && canNext) goNext()
              else if (dx > 0 && canPrev) goPrev()
            }
          }
          touchSwipeStartRef.current = null
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setMenuVisible((prev) => !prev)
          }
        }}
      >
        {prefs.layout === 'spread' ? (
          /* 실제 양장본 두 쪽 펼침 책 모양 */
          <div
            onClick={handleBookSurfaceClick}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              const relX = (e.clientX - rect.left) / Math.max(1, rect.width)
              if (relX <= 0.14 && canPrev) setHoverSide('left')
              else if (relX >= 0.86 && canNext) setHoverSide('right')
              else setHoverSide(null)
            }}
            onMouseLeave={() => setHoverSide(null)}
            style={{
              zoom,
              padding: '12px 16px 16px',
              backgroundColor: theme.coverBg,
              border: `2px solid ${theme.coverBorder}`,
              borderRadius: '14px',
              boxShadow:
                '0 34px 80px rgba(0, 0, 0, 0.55), 0 8px 24px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.12)',
              position: 'relative',
              cursor:
                hoverSide === 'left'
                  ? 'w-resize'
                  : hoverSide === 'right'
                    ? 'e-resize'
                    : 'pointer',
              transition: 'transform 0.2s ease'
            }}
          >
            {/* 상단 책갈피 리본 */}
            <div
              style={{
                position: 'absolute',
                top: '-4px',
                left: '50%',
                transform: 'translateX(-50%)',
                width: '16px',
                height: '28px',
                backgroundColor: '#a8432f',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
                zIndex: 12,
                boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
              }}
            />

            {/* 겹쳐진 종이 페이지 층(책 두께 표현) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                width: 'min(1280px, 90vw)',
                minHeight: 'min(820px, 86vh)',
                backgroundColor: theme.pageBg,
                borderRadius: '6px',
                boxShadow: `-5px 4px 0 ${theme.pageStack}, -9px 8px 0 ${theme.border}, 5px 4px 0 ${theme.pageStack}, 9px 8px 0 ${theme.border}, 0 12px 26px rgba(0,0,0,0.28)`,
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              {/* 중앙 책등(제본 골) 입체 음영 */}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: '36px',
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.08) 42%, rgba(0,0,0,0.22) 50%, rgba(255,255,255,0.25) 54%, rgba(0,0,0,0.06) 62%, rgba(0,0,0,0) 100%)',
                  pointerEvents: 'none',
                  zIndex: 6
                }}
              />

              {/* 왼쪽 페이지 */}
              <article
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: `48px ${paddingHorizontal} 38px`,
                  borderRight: `1px solid ${theme.border}`,
                  backgroundImage:
                    'linear-gradient(90deg, rgba(0,0,0,0.02) 0%, transparent 10%, transparent 88%, rgba(0,0,0,0.055) 100%)',
                  position: 'relative'
                }}
              >
                <div>
                  <header
                    style={{
                      fontSize: '11px',
                      color: theme.muted,
                      marginBottom: '24px',
                      borderBottom: `1px solid ${theme.border}`,
                      paddingBottom: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      letterSpacing: '0.02em'
                    }}
                  >
                    <span>{title}</span>
                    <span>Tooword</span>
                  </header>
                  <div
                    className="reading-book-content"
                    dangerouslySetInnerHTML={{ __html: leftPageBlocks.join('') }}
                  />
                </div>
                <footer
                  style={{
                    marginTop: '24px',
                    fontSize: '11.5px',
                    color: theme.muted,
                    textAlign: 'left'
                  }}
                >
                  — {pageIndex + 1} —
                </footer>
              </article>

              {/* 오른쪽 페이지 */}
              <article
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: `48px ${paddingHorizontal} 38px`,
                  backgroundImage:
                    'linear-gradient(270deg, rgba(0,0,0,0.02) 0%, transparent 10%, transparent 88%, rgba(0,0,0,0.045) 100%)',
                  position: 'relative'
                }}
              >
                <div>
                  <header
                    style={{
                      fontSize: '11px',
                      color: theme.muted,
                      marginBottom: '24px',
                      borderBottom: `1px solid ${theme.border}`,
                      paddingBottom: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      letterSpacing: '0.02em'
                    }}
                  >
                    <span>{rightPageBlocks ? title : ''}</span>
                    <span>{rightPageBlocks ? `${pageIndex + 2} / ${totalPages}쪽` : ''}</span>
                  </header>
                  {rightPageBlocks ? (
                    <div
                      className="reading-book-content"
                      dangerouslySetInnerHTML={{ __html: rightPageBlocks.join('') }}
                    />
                  ) : (
                    <div
                      style={{
                        height: '440px',
                        display: 'grid',
                        placeItems: 'center',
                        color: theme.muted,
                        fontSize: '13px',
                        fontStyle: 'italic'
                      }}
                    >
                      — 마지막 쪽입니다 —
                    </div>
                  )}
                </div>
                <footer
                  style={{
                    marginTop: '24px',
                    fontSize: '11.5px',
                    color: theme.muted,
                    textAlign: 'right'
                  }}
                >
                  {rightPageBlocks ? `— ${pageIndex + 2} —` : ''}
                </footer>
              </article>

              {/* 좌우 가장자리 호버 시에만 살짝 보이는 책장 넘김 표시 */}
              {(hoverSide === 'left' || menuVisible) && canPrev && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    goPrev()
                  }}
                  title="이전 쪽 (←)"
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 10,
                    width: '36px',
                    height: '64px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor: theme.barBg,
                    color: theme.ink,
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.15)'
                  }}
                >
                  <ChevronLeft size={20} />
                </button>
              )}

              {(hoverSide === 'right' || menuVisible) && canNext && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    goNext()
                  }}
                  title="다음 쪽 (→)"
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 10,
                    width: '36px',
                    height: '64px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.border}`,
                    backgroundColor: theme.barBg,
                    color: theme.ink,
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.15)'
                  }}
                >
                  <ChevronRight size={20} />
                </button>
              )}
            </div>
          </div>
        ) : prefs.layout === 'single' ? (
          /* 한 쪽 단행본 책 모양 */
          <div
            onClick={handleBookSurfaceClick}
            style={{
              zoom,
              padding: '12px 16px 16px 14px',
              backgroundColor: theme.coverBg,
              border: `2px solid ${theme.coverBorder}`,
              borderRadius: '12px',
              boxShadow: '0 32px 72px rgba(0, 0, 0, 0.55)',
              position: 'relative',
              cursor: 'pointer'
            }}
          >
            <article
              style={{
                width: 'min(760px, 88vw)',
                minHeight: 'min(820px, 86vh)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: `52px ${paddingHorizontal} 42px`,
                backgroundColor: theme.pageBg,
                borderRadius: '5px',
                backgroundImage:
                  'linear-gradient(90deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.02) 4%, transparent 10%)',
                boxShadow: `5px 4px 0 ${theme.pageStack}, 9px 8px 0 ${theme.border}`
              }}
            >
              <div>
                <header
                  style={{
                    fontSize: '11px',
                    color: theme.muted,
                    marginBottom: '24px',
                    borderBottom: `1px solid ${theme.border}`,
                    paddingBottom: '8px',
                    display: 'flex',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>{title}</span>
                  <span>
                    {pageIndex + 1} / {totalPages}쪽
                  </span>
                </header>
                <div
                  className="reading-book-content"
                  dangerouslySetInnerHTML={{ __html: leftPageBlocks.join('') }}
                />
              </div>
              <footer
                style={{
                  marginTop: '28px',
                  fontSize: '12px',
                  color: theme.muted,
                  textAlign: 'center'
                }}
              >
                — {pageIndex + 1} / {totalPages} —
              </footer>
            </article>
          </div>
        ) : (
          /* 연속 스크롤 책 보기 */
          <article
            onClick={handleBookSurfaceClick}
            style={{
              zoom,
              width: 'min(840px, 92vw)',
              padding: `56px ${paddingHorizontal} 72px`,
              backgroundColor: theme.pageBg,
              border: `1px solid ${theme.border}`,
              borderRadius: '10px',
              boxShadow: '0 26px 64px rgba(0, 0, 0, 0.48)',
              cursor: 'pointer'
            }}
          >
            <header
              style={{
                fontSize: '11.5px',
                color: theme.muted,
                marginBottom: '26px',
                borderBottom: `1px solid ${theme.border}`,
                paddingBottom: '10px',
                display: 'flex',
                justifyContent: 'space-between'
              }}
            >
              <span>{title}</span>
              <span>Tooword</span>
            </header>
            <div
              className="reading-book-content"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </article>
        )}
      </div>

      {/* 메뉴가 열렸을 때만 하단에 나타나는 플로팅 쪽 이동 바 */}
      {menuVisible && prefs.layout !== 'scroll' && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            bottom: '18px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 260,
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            padding: '8px 18px',
            borderRadius: '999px',
            backgroundColor: theme.barBg,
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            border: `1px solid ${theme.border}`,
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
            fontSize: '12px',
            color: theme.ink
          }}
        >
          <button
            type="button"
            onClick={goPrev}
            disabled={!canPrev}
            style={{
              padding: '4px 11px',
              borderRadius: '999px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.pageBg,
              color: theme.ink,
              opacity: canPrev ? 1 : 0.4,
              cursor: canPrev ? 'pointer' : 'default',
              fontSize: '11.5px',
              fontWeight: 600
            }}
          >
            ← 이전 쪽
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, totalPages - 1)}
            step={step}
            value={pageIndex}
            onChange={(e) => setPageIndex(Number(e.target.value))}
            style={{ width: '200px', accentColor: '#a8432f' }}
          />
          <span style={{ minWidth: '92px', textAlign: 'center', fontWeight: 700 }}>
            {prefs.layout === 'spread' && rightPageBlocks
              ? `${pageIndex + 1}–${pageIndex + 2} / ${totalPages}쪽`
              : `${pageIndex + 1} / ${totalPages}쪽`}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={!canNext}
            style={{
              padding: '4px 11px',
              borderRadius: '999px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.pageBg,
              color: theme.ink,
              opacity: canNext ? 1 : 0.4,
              cursor: canNext ? 'pointer' : 'default',
              fontSize: '11.5px',
              fontWeight: 600
            }}
          >
            다음 쪽 →
          </button>
        </div>
      )}

      {/* 진입 직후 잠깐 나타났다가 사라지는 안내 배지 */}
      {showHint && !menuVisible && (
        <div
          style={{
            position: 'fixed',
            bottom: '22px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 250,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            borderRadius: '999px',
            backgroundColor: 'rgba(24, 21, 18, 0.84)',
            color: '#f7f2e8',
            fontSize: '12px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            pointerEvents: 'none'
          }}
        >
          <BookOpen size={14} style={{ color: '#e58e73' }} />
          <span>
            마우스 클릭 · 우클릭 또는 화면을 길게 터치하면 메뉴가 나타납니다 (좌·우 가장자리 클릭: 책장 넘김)
          </span>
        </div>
      )}
    </div>
  )
}
