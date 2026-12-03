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
  MonitorSmartphone,
  Moon,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Sun,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

export type ReadingLayout = 'auto' | 'spread' | 'single' | 'scroll'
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

const STORAGE_KEY = 'hanmac.readingPrefs.v2'

const DEFAULT_PREFS: ReadingPrefs = {
  layout: 'auto',
  theme: 'paper',
  font: 'serif',
  fontSize: 18,
  lineHeight: 1.95,
  paraSpacing: 0.75,
  align: 'justify',
  firstLineIndent: true,
  margin: 'normal'
}

function loadPrefs(): ReadingPrefs {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('hanmac.readingPrefs.v1')
    if (!raw) return { ...DEFAULT_PREFS }
    const parsed = JSON.parse(raw) as Partial<ReadingPrefs>
    const layout: ReadingLayout =
      parsed.layout === 'auto' ||
      parsed.layout === 'spread' ||
      parsed.layout === 'single' ||
      parsed.layout === 'scroll'
        ? parsed.layout
        : DEFAULT_PREFS.layout
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      layout,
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

function readViewport(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 }
  const vv = window.visualViewport
  return {
    width: Math.round(vv?.width ?? window.innerWidth),
    height: Math.round(vv?.height ?? window.innerHeight)
  }
}

interface Props {
  title: string
  html: string
  zoom: number
  onExitReading: () => void
  onContextMenu?: (event: React.MouseEvent<HTMLDivElement>) => void
}

/** 디바이스의 실제 화면 비율(가로·세로 크기 및 확대 비율)에 맞춰 페이지 단위를 계산한다. */
function computePageMetrics(
  viewport: { width: number; height: number },
  effectiveLayout: 'spread' | 'single' | 'scroll',
  margin: ReadingMargin,
  zoom: number
): { padX: number; padY: number; columnWidth: number; contentHeight: number } {
  const safeZoom = Math.max(0.3, zoom || 1)
  const w = viewport.width / safeZoom
  const h = viewport.height / safeZoom

  const pageWidth = effectiveLayout === 'spread' ? w / 2 : w
  const xRatio = margin === 'narrow' ? 0.13 : margin === 'wide' ? 0.045 : 0.08
  const padX = Math.round(Math.max(20, Math.min(140, pageWidth * xRatio)))
  const padY = Math.round(Math.max(22, Math.min(54, h * 0.045)))

  const columnWidth = Math.max(220, pageWidth - padX * 2)
  // 상단 머리글 + 하단 쪽번호 + 상하 여백을 제외한 순수 본문 높이
  const headerFooterHeight = 84
  const contentHeight = Math.max(220, h - padY * 2 - headerFooterHeight)

  return { padX, padY, columnWidth, contentHeight }
}

/** HTML 본문을 현재 디바이스 화면 비율에 맞게 페이지 배열로 분할한다. */
function paginateHtml(
  html: string,
  prefs: ReadingPrefs,
  effectiveLayout: 'spread' | 'single' | 'scroll',
  viewport: { width: number; height: number },
  zoom: number
): string[][] {
  if (typeof DOMParser === 'undefined') return [[html || '<p></p>']]
  const doc = new DOMParser().parseFromString(`<div id="read-root">${html}</div>`, 'text/html')
  const root = doc.getElementById('read-root')
  if (!root) return [[html || '<p></p>']]

  const { columnWidth, contentHeight } = computePageMetrics(
    viewport,
    effectiveLayout,
    prefs.margin,
    zoom
  )

  const charsPerLine = Math.max(12, Math.floor(columnWidth / (prefs.fontSize * 0.96)))
  const linesPerPage = Math.max(
    6,
    Math.floor(contentHeight / (prefs.fontSize * prefs.lineHeight))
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
      estLines = Math.ceil(Math.max(1, textLen) / (charsPerLine * 0.72)) + 1.8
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
    pageBg: string
    ink: string
    muted: string
    border: string
    gutter: string
    barBg: string
  }
> = {
  paper: {
    label: '미색 종이',
    pageBg: '#fbf7ee',
    ink: '#221e18',
    muted: '#7c7364',
    border: '#e5decb',
    gutter: 'rgba(110, 95, 70, 0.10)',
    barBg: 'rgba(250, 245, 235, 0.94)'
  },
  white: {
    label: '밝은 종이',
    pageBg: '#ffffff',
    ink: '#18191b',
    muted: '#6c7078',
    border: '#e5e7ec',
    gutter: 'rgba(20, 30, 50, 0.08)',
    barBg: 'rgba(250, 251, 253, 0.94)'
  },
  sepia: {
    label: '고서적(세피아)',
    pageBg: '#f4ead5',
    ink: '#2d2418',
    muted: '#7c6b53',
    border: '#dfd0b5',
    gutter: 'rgba(110, 82, 48, 0.13)',
    barBg: 'rgba(244, 233, 212, 0.94)'
  },
  night: {
    label: '야간 독서',
    pageBg: '#141311',
    ink: '#e7e1d6',
    muted: '#948c7e',
    border: '#292723',
    gutter: 'rgba(255, 255, 255, 0.07)',
    barBg: 'rgba(28, 26, 23, 0.94)'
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
  const [menuVisible, setMenuVisible] = useState(false)
  const [paraDetailOpen, setParaDetailOpen] = useState(true)
  const [showHint, setShowHint] = useState(true)
  const [hoverSide, setHoverSide] = useState<'left' | 'right' | null>(null)
  const [viewport, setViewport] = useState(readViewport)
  const [swipeOffset, setSwipeOffset] = useState(0)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const longPressTimerRef = useRef<number | null>(null)
  const longPressTriggeredRef = useRef(false)
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 2800)
    return () => window.clearTimeout(timer)
  }, [])

  // 창 크기 변경, 태블릿/폰 가로·세로 회전(orientationchange), visualViewport 변화에 즉시 대응
  useEffect(() => {
    const syncViewport = (): void => {
      setViewport(readViewport())
    }
    window.addEventListener('resize', syncViewport)
    window.addEventListener('orientationchange', syncViewport)
    window.visualViewport?.addEventListener('resize', syncViewport)
    return () => {
      window.removeEventListener('resize', syncViewport)
      window.removeEventListener('orientationchange', syncViewport)
      window.visualViewport?.removeEventListener('resize', syncViewport)
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // ignore
    }
  }, [prefs])

  // 디바이스 화면 비율(가로/세로) 계산: 가로로 넓은 화면은 두 쪽 책, 세로/좁은 화면은 한 쪽 책 자동 전환
  const aspectRatio = viewport.width / Math.max(1, viewport.height)
  const isLandscapeWide = aspectRatio >= 1.15 && viewport.width >= 760
  const effectiveLayout: 'spread' | 'single' | 'scroll' =
    prefs.layout === 'auto'
      ? isLandscapeWide
        ? 'spread'
        : 'single'
      : prefs.layout

  const pages = useMemo(
    () => paginateHtml(html, prefs, effectiveLayout, viewport, zoom),
    [html, prefs, effectiveLayout, viewport, zoom]
  )
  const totalPages = pages.length
  const step = effectiveLayout === 'spread' ? 2 : 1

  useEffect(() => {
    setPageIndex((prev) => {
      const clamped = Math.max(0, Math.min(prev, Math.max(0, totalPages - 1)))
      return effectiveLayout === 'spread' ? clamped - (clamped % 2) : clamped
    })
  }, [totalPages, effectiveLayout])

  const canPrev = pageIndex > 0
  const canNext = pageIndex + step < totalPages

  const goPrev = (): void => {
    setPageIndex((prev) => Math.max(0, prev - step))
  }

  const goNext = (): void => {
    setPageIndex((prev) => Math.min(Math.max(0, totalPages - 1), prev + step))
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && /^(input|select|textarea)$/i.test(target.tagName)) return
      if (
        effectiveLayout !== 'scroll' &&
        (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ')
      ) {
        event.preventDefault()
        setPageIndex((prev) => (prev + step < totalPages ? prev + step : prev))
      } else if (
        effectiveLayout !== 'scroll' &&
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
  }, [effectiveLayout, step, totalPages, onExitReading])

  // 트랙패드 두 손가락 좌우 밀기(스와이프)로 책 페이지 넘기기 (macOS 관성 스크롤 중복 넘김 방지 포함)
  useEffect(() => {
    const el = stageRef.current
    if (!el || effectiveLayout === 'scroll') return

    let accX = 0
    let locked = false
    let lockedAt = 0
    let prevAbsDx = 0
    let idleTimer: number | null = null
    const SWIPE_THRESHOLD = 52

    const resetGesture = (): void => {
      accX = 0
      locked = false
      prevAbsDx = 0
      setSwipeOffset(0)
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer)
        idleTimer = null
      }
    }

    const scheduleIdleReset = (): void => {
      if (idleTimer !== null) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(resetGesture, 160)
    }

    const onWheel = (event: WheelEvent): void => {
      // 핀치 줌(ctrlKey/metaKey)은 App.tsx의 확대/축소 핸들러로 그대로 전달
      if (event.ctrlKey || event.metaKey) return

      const absX = Math.abs(event.deltaX)
      const absY = Math.abs(event.deltaY)
      // 가로 스와이프가 세로 스크롤보다 우세할 때만 페이지 넘김 처리
      if (absX <= 1 || absX < absY * 1.15) return

      event.preventDefault()
      scheduleIdleReset()

      const now = performance.now()
      if (locked) {
        // macOS 관성(momentum) 감속 중에는 추가 넘김 차단.
        // 사용자가 새로 강하게 밀기 시작하면(속도 급증 + 최소 간격 경과) 잠금 해제.
        if (now - lockedAt > 420 && absX > prevAbsDx + 18 && absX > 22) {
          locked = false
          accX = 0
        } else {
          prevAbsDx = absX
          return
        }
      }
      prevAbsDx = absX

      // 반대 방향으로 꺾이면 누적값 초기화
      if (accX !== 0 && Math.sign(event.deltaX) !== Math.sign(accX)) {
        accX = 0
      }
      accX += event.deltaX

      // 손가락 움직임에 맞춘 부드러운 페이지 밀림 피드백 (최대 ±48px)
      const visualOffset = Math.max(-48, Math.min(48, -accX * 0.65))
      setSwipeOffset(visualOffset)

      if (accX >= SWIPE_THRESHOLD) {
        locked = true
        lockedAt = now
        accX = 0
        setSwipeOffset(0)
        setPageIndex((prev) => (prev + step < totalPages ? prev + step : prev))
      } else if (accX <= -SWIPE_THRESHOLD) {
        locked = true
        lockedAt = now
        accX = 0
        setSwipeOffset(0)
        setPageIndex((prev) => Math.max(0, prev - step))
      }
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      if (idleTimer !== null) window.clearTimeout(idleTimer)
    }
  }, [effectiveLayout, step, totalPages])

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

  const handleSurfaceClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false
      return
    }
    const selection = window.getSelection()?.toString().trim() ?? ''
    if (selection.length > 0) return

    const rect = event.currentTarget.getBoundingClientRect()
    const relX = (event.clientX - rect.left) / Math.max(1, rect.width)

    if (effectiveLayout !== 'scroll') {
      if (relX <= 0.14 && canPrev) {
        goPrev()
        return
      }
      if (relX >= 0.86 && canNext) {
        goNext()
        return
      }
    }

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

  const { padX, padY } = computePageMetrics(viewport, effectiveLayout, prefs.margin, zoom)
  const pagePadTop = `calc(${padY}px + env(safe-area-inset-top, 0px))`
  const pagePadBottom = `calc(${Math.max(18, Math.round(padY * 0.78))}px + env(safe-area-inset-bottom, 0px))`
  const pagePadLeft = `calc(${padX}px + env(safe-area-inset-left, 0px))`
  const pagePadRight = `calc(${padX}px + env(safe-area-inset-right, 0px))`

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
    effectiveLayout === 'spread' && pageIndex + 1 < totalPages ? pages[pageIndex + 1] : null

  return (
    <div
      className="reading-mode-fullscreen"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        width: '100vw',
        height: '100dvh',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: theme.pageBg,
        color: theme.ink,
        userSelect: 'text',
        overflow: 'hidden',
        transition: 'background-color 0.2s ease, color 0.2s ease'
      }}
      onContextMenu={handleContextMenu}
      onMouseMove={(e) => {
        if (e.clientY <= 14 && !menuVisible) {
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
            top: 'calc(12px + env(safe-area-inset-top, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 260,
            width: 'min(1200px, 95vw)',
            backgroundColor: theme.barBg,
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: `1px solid ${theme.border}`,
            borderRadius: '14px',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.22)',
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
          onClick={(e) => e.stopPropagation()}
        >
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

            {/* 보기 방식: 화면 비율 맞춤(자동) / 두 쪽 책 / 한 쪽 책 / 연속 스크롤 */}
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
                onClick={() => updatePref('layout', 'auto')}
                title="디바이스 화면 비율에 맞춰 자동 전환 (가로: 두 쪽 / 세로: 한 쪽)"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: prefs.layout === 'auto' ? 700 : 500,
                  backgroundColor: prefs.layout === 'auto' ? '#a8432f' : 'transparent',
                  color: prefs.layout === 'auto' ? '#fff' : theme.ink
                }}
              >
                <MonitorSmartphone size={13} /> 화면 맞춤
              </button>
              <button
                type="button"
                onClick={() => updatePref('layout', 'spread')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  border: 'none',
                  borderLeft: `1px solid ${theme.border}`,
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

            {/* 문단 모양 토글 */}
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

            <span
              style={{
                fontSize: '11px',
                color: theme.muted,
                padding: '0 6px'
              }}
              title="현재 화면 해상도에 맞춰 자동 배치되며 화면이 자동으로 꺼지지 않습니다"
            >
              {viewport.width}×{viewport.height} · 화면 꺼짐 방지
            </span>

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
              title="메뉴 숨기고 전체화면으로 읽기"
            >
              <X size={13} /> 메뉴 숨기기
            </button>
          </div>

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
                  <option value="normal">표준 여백</option>
                  <option value="wide">좁은 여백 (화면 가득)</option>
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

      {/* 디바이스 화면 비율에 100% 맞춰지는 테두리 없는 전체화면 책 뷰어 */}
      <div
        ref={stageRef}
        style={{
          flex: '1 1 auto',
          width: '100%',
          height: '100%',
          overflow: effectiveLayout === 'scroll' ? 'auto' : 'hidden',
          overscrollBehaviorX: 'none',
          position: 'relative',
          backgroundColor: theme.pageBg,
          cursor:
            hoverSide === 'left'
              ? 'w-resize'
              : hoverSide === 'right'
                ? 'e-resize'
                : 'default'
        }}
        onMouseDown={(e) => {
          if (e.button === 0) startLongPress(e.clientX, e.clientY)
        }}
        onMouseMove={(e) => {
          moveLongPress(e.clientX, e.clientY)
          if (effectiveLayout !== 'scroll') {
            const rect = e.currentTarget.getBoundingClientRect()
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width)
            if (relX <= 0.12 && canPrev) setHoverSide('left')
            else if (relX >= 0.88 && canNext) setHoverSide('right')
            else setHoverSide(null)
          } else {
            setHoverSide(null)
          }
        }}
        onMouseLeave={() => setHoverSide(null)}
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
            effectiveLayout !== 'scroll'
          ) {
            const dx = e.changedTouches[0].clientX - touchSwipeStartRef.current.x
            const dy = Math.abs(e.changedTouches[0].clientY - touchSwipeStartRef.current.y)
            if (Math.abs(dx) > 52 && Math.abs(dx) > dy * 1.35) {
              if (dx < 0 && canNext) goNext()
              else if (dx > 0 && canPrev) goPrev()
            }
          }
          touchSwipeStartRef.current = null
        }}
        onClick={handleSurfaceClick}
      >
        {effectiveLayout === 'spread' ? (
          /* 가로 화면 비율에 맞춰 100vw × 100dvh를 가득 채우는 두 쪽 펼침 */
          <div
            style={{
              zoom,
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              width: '100%',
              height: '100%',
              backgroundColor: theme.pageBg,
              position: 'relative',
              transform: swipeOffset !== 0 ? `translateX(${swipeOffset}px)` : undefined,
              transition: swipeOffset === 0 ? 'transform 0.18s ease-out' : 'none'
            }}
          >
            {/* 중앙 책 접힘선 미세 음영 */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: '50%',
                transform: 'translateX(-50%)',
                width: '26px',
                background: `linear-gradient(90deg, transparent 0%, ${theme.gutter} 50%, transparent 100%)`,
                pointerEvents: 'none',
                zIndex: 5
              }}
            />

            {/* 왼쪽 페이지 */}
            <article
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                height: '100%',
                overflow: 'auto',
                paddingTop: pagePadTop,
                paddingBottom: pagePadBottom,
                paddingLeft: pagePadLeft,
                paddingRight: `${padX}px`,
                borderRight: `1px solid ${theme.border}`
              }}
            >
              <div>
                <header
                  style={{
                    fontSize: '11px',
                    color: theme.muted,
                    marginBottom: '20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    opacity: 0.78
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
                  marginTop: '18px',
                  fontSize: '11.5px',
                  color: theme.muted,
                  textAlign: 'left',
                  opacity: 0.8
                }}
              >
                {pageIndex + 1}
              </footer>
            </article>

            {/* 오른쪽 페이지 */}
            <article
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                height: '100%',
                overflow: 'auto',
                paddingTop: pagePadTop,
                paddingBottom: pagePadBottom,
                paddingLeft: `${padX}px`,
                paddingRight: pagePadRight
              }}
            >
              <div>
                <header
                  style={{
                    fontSize: '11px',
                    color: theme.muted,
                    marginBottom: '20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    opacity: 0.78
                  }}
                >
                  <span>{rightPageBlocks ? title : ''}</span>
                  <span>{rightPageBlocks ? `${pageIndex + 2} / ${totalPages}` : ''}</span>
                </header>
                {rightPageBlocks ? (
                  <div
                    className="reading-book-content"
                    dangerouslySetInnerHTML={{ __html: rightPageBlocks.join('') }}
                  />
                ) : (
                  <div
                    style={{
                      height: '50vh',
                      display: 'grid',
                      placeItems: 'center',
                      color: theme.muted,
                      fontSize: '13px',
                      fontStyle: 'italic',
                      opacity: 0.7
                    }}
                  >
                    — 마지막 쪽입니다 —
                  </div>
                )}
              </div>
              <footer
                style={{
                  marginTop: '18px',
                  fontSize: '11.5px',
                  color: theme.muted,
                  textAlign: 'right',
                  opacity: 0.8
                }}
              >
                {rightPageBlocks ? `${pageIndex + 2}` : ''}
              </footer>
            </article>
          </div>
        ) : effectiveLayout === 'single' ? (
          /* 세로/태블릿/폰 등 모든 화면 비율에 100vw × 100dvh 꽉 채우는 한 쪽 책 보기 */
          <article
            style={{
              zoom,
              width: '100%',
              height: '100%',
              overflow: 'auto',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              paddingTop: pagePadTop,
              paddingBottom: pagePadBottom,
              paddingLeft: pagePadLeft,
              paddingRight: pagePadRight,
              backgroundColor: theme.pageBg,
              transform: swipeOffset !== 0 ? `translateX(${swipeOffset}px)` : undefined,
              transition: swipeOffset === 0 ? 'transform 0.18s ease-out' : 'none'
            }}
          >
            <div>
              <header
                style={{
                  fontSize: '11px',
                  color: theme.muted,
                  marginBottom: '22px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  opacity: 0.78
                }}
              >
                <span>{title}</span>
                <span>
                  {pageIndex + 1} / {totalPages}
                </span>
              </header>
              <div
                className="reading-book-content"
                dangerouslySetInnerHTML={{ __html: leftPageBlocks.join('') }}
              />
            </div>
            <footer
              style={{
                marginTop: '20px',
                fontSize: '12px',
                color: theme.muted,
                textAlign: 'center',
                opacity: 0.8
              }}
            >
              {pageIndex + 1} / {totalPages}
            </footer>
          </article>
        ) : (
          /* 화면 전체 비율 그대로 채우는 연속 스크롤 보기 */
          <article
            style={{
              zoom,
              width: '100%',
              minHeight: '100%',
              paddingTop: pagePadTop,
              paddingBottom: `calc(80px + env(safe-area-inset-bottom, 0px))`,
              paddingLeft: pagePadLeft,
              paddingRight: pagePadRight,
              backgroundColor: theme.pageBg
            }}
          >
            <header
              style={{
                fontSize: '11.5px',
                color: theme.muted,
                marginBottom: '24px',
                display: 'flex',
                justifyContent: 'space-between',
                opacity: 0.78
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

        {/* 좌우 가장자리 호버 또는 메뉴 표시 시 책장 넘김 버튼 */}
        {effectiveLayout !== 'scroll' && (hoverSide === 'left' || menuVisible) && canPrev && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              goPrev()
            }}
            title="이전 쪽 (←)"
            style={{
              position: 'fixed',
              left: 'calc(12px + env(safe-area-inset-left, 0px))',
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 255,
              width: '38px',
              height: '66px',
              borderRadius: '10px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.barBg,
              color: theme.ink,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.12)'
            }}
          >
            <ChevronLeft size={20} />
          </button>
        )}

        {effectiveLayout !== 'scroll' && (hoverSide === 'right' || menuVisible) && canNext && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              goNext()
            }}
            title="다음 쪽 (→)"
            style={{
              position: 'fixed',
              right: 'calc(12px + env(safe-area-inset-right, 0px))',
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 255,
              width: '38px',
              height: '66px',
              borderRadius: '10px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.barBg,
              color: theme.ink,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.12)'
            }}
          >
            <ChevronRight size={20} />
          </button>
        )}
      </div>

      {/* 메뉴가 열렸을 때만 하단에 나타나는 플로팅 쪽 이동 바 */}
      {menuVisible && effectiveLayout !== 'scroll' && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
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
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.22)',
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
            style={{ width: 'min(200px, 34vw)', accentColor: '#a8432f' }}
          />
          <span style={{ minWidth: '88px', textAlign: 'center', fontWeight: 700 }}>
            {effectiveLayout === 'spread' && rightPageBlocks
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
            bottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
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
            boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
            pointerEvents: 'none',
            maxWidth: '92vw'
          }}
        >
          <BookOpen size={14} style={{ color: '#e58e73', flex: '0 0 auto' }} />
          <span>
            전체화면 책 보기 ({effectiveLayout === 'spread' ? '두 쪽' : '한 쪽'}) · 두 손가락 좌우 밀기: 쪽 넘김 · 클릭·길게 터치: 메뉴
          </span>
        </div>
      )}
    </div>
  )
}
