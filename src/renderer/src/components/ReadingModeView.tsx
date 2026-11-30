import {
  AlignJustify,
  AlignLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Edit3,
  FileText,
  Indent,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Sun
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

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

  // 글자 크기·줄간격·여백에 따라 한 페이지에 들어갈 예상 줄 수를 계산
  const charsPerLine =
    prefs.margin === 'narrow'
      ? Math.max(18, Math.floor(460 / prefs.fontSize))
      : prefs.margin === 'wide'
        ? Math.max(22, Math.floor(640 / prefs.fontSize))
        : Math.max(20, Math.floor(540 / prefs.fontSize))

  const linesPerPage = Math.max(
    10,
    Math.floor(780 / (prefs.fontSize * prefs.lineHeight))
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
    pageBg: string
    ink: string
    muted: string
    border: string
    barBg: string
  }
> = {
  paper: {
    label: '미색 종이',
    canvasBg: '#e4dfd3',
    pageBg: '#fbf7ee',
    ink: '#221e18',
    muted: '#786f60',
    border: '#dcd4c4',
    barBg: '#f4efe4'
  },
  white: {
    label: '밝은 종이',
    canvasBg: '#e6e8ec',
    pageBg: '#ffffff',
    ink: '#18191b',
    muted: '#6c7078',
    border: '#dcdfe5',
    barBg: '#f7f8fa'
  },
  sepia: {
    label: '고서적(세피아)',
    canvasBg: '#d8ccb8',
    pageBg: '#f4ead5',
    ink: '#2d2418',
    muted: '#7a6a53',
    border: '#d3c3a8',
    barBg: '#efe3cb'
  },
  night: {
    label: '야간 독서',
    canvasBg: '#121210',
    pageBg: '#1d1c19',
    ink: '#e6e0d4',
    muted: '#968e80',
    border: '#32302b',
    barBg: '#24221e'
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
  const [controlsOpen, setControlsOpen] = useState(true)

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

  // 페이지 범위 보정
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

  // 키보드 좌/우 화살표, PageUp/PageDown으로 책장 넘기기
  useEffect(() => {
    if (prefs.layout === 'scroll') return
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && /^(input|select|textarea)$/i.test(target.tagName)) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault()
        setPageIndex((prev) =>
          prev + step < totalPages ? prev + step : prev
        )
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        setPageIndex((prev) => Math.max(0, prev - step))
      } else if (event.key === 'Escape') {
        onExitReading()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [prefs.layout, step, totalPages, onExitReading])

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
    prefs.margin === 'narrow' ? '92px' : prefs.margin === 'wide' ? '44px' : '68px'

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
      className="reading-mode-container"
      style={{
        flex: '1 1 auto',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        minHeight: 0,
        backgroundColor: theme.canvasBg,
        color: theme.ink,
        transition: 'background-color 0.2s ease'
      }}
      onContextMenu={onContextMenu}
    >
      <style>{dynamicCss}</style>

      {/* 상단 책 읽기 컨트롤 바 (글자 크기 · 서체 · 문단 모양 · 레이아웃 · 테마) */}
      <div
        className="reading-toolbar"
        style={{
          flex: '0 0 auto',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 16px',
          backgroundColor: theme.barBg,
          borderBottom: `1px solid ${theme.border}`,
          fontSize: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
          <BookOpen size={15} style={{ color: '#a8432f' }} />
          <span>책 읽기 모드</span>
        </div>

        <div
          style={{
            width: '1px',
            height: '18px',
            backgroundColor: theme.border,
            margin: '0 4px'
          }}
        />

        {/* 보기 방식: 두 쪽 책 펼침 / 한 쪽 책 / 연속 스크롤 */}
        <div
          style={{
            display: 'inline-flex',
            borderRadius: '7px',
            border: `1px solid ${theme.border}`,
            overflow: 'hidden'
          }}
        >
          <button
            type="button"
            onClick={() => updatePref('layout', 'spread')}
            title="두 쪽 펼침 (양면 책처럼 보기)"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 9px',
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
            title="한 쪽씩 책장 넘기기"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 9px',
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
            title="위아래 연속 스크롤 보기"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 9px',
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
            padding: '2px 6px',
            borderRadius: '7px',
            border: `1px solid ${theme.border}`
          }}
          title="읽기 화면 글자 크기"
        >
          <button
            type="button"
            onClick={() => updatePref('fontSize', Math.max(12, prefs.fontSize - 1))}
            style={{
              border: 'none',
              background: 'transparent',
              color: theme.ink,
              cursor: 'pointer',
              padding: '2px 5px',
              fontWeight: 700
            }}
            title="글자 작게"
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
              padding: '2px 5px',
              fontWeight: 700
            }}
            title="글자 크게"
          >
            가+
          </button>
        </div>

        {/* 서체 선택 */}
        <select
          value={prefs.font}
          onChange={(e) => updatePref('font', e.target.value as ReadingFont)}
          title="읽기 서체 선택"
          style={{
            height: '27px',
            padding: '0 8px',
            borderRadius: '6px',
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

        {/* 문단 모양 상세 토글 */}
        <button
          type="button"
          onClick={() => setControlsOpen((v) => !v)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            height: '27px',
            padding: '0 9px',
            borderRadius: '6px',
            border: `1px solid ${theme.border}`,
            backgroundColor: controlsOpen ? 'rgba(168, 67, 47, 0.12)' : 'transparent',
            color: theme.ink,
            cursor: 'pointer',
            fontSize: '11.5px',
            fontWeight: 600
          }}
          title="문단 모양(줄 간격·문단 간격·정렬·들여쓰기·여백) 상세 설정"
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
            borderRadius: '7px',
            border: `1px solid ${theme.border}`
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
                title={tConf.label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '2px 7px',
                  borderRadius: '5px',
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
          onClick={onExitReading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            height: '28px',
            padding: '0 12px',
            borderRadius: '7px',
            border: 'none',
            backgroundColor: '#a8432f',
            color: '#fff',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600
          }}
          title="편집 모드로 돌아가기 (⇧⌘R 또는 Esc)"
        >
          <Edit3 size={13} /> 편집 모드로 전환
        </button>
      </div>

      {/* 문단 모양 세부 조절 바 */}
      {controlsOpen && (
        <div
          style={{
            flex: '0 0 auto',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '14px',
            padding: '7px 16px',
            backgroundColor: theme.barBg,
            borderBottom: `1px solid ${theme.border}`,
            fontSize: '11.5px',
            color: theme.ink
          }}
        >
          {/* 줄 간격 */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: theme.muted, fontWeight: 600 }}>줄 간격</span>
            <select
              value={String(prefs.lineHeight)}
              onChange={(e) => updatePref('lineHeight', Number(e.target.value))}
              style={{
                height: '24px',
                padding: '0 6px',
                borderRadius: '5px',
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

          {/* 문단 간격 */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: theme.muted, fontWeight: 600 }}>문단 간격</span>
            <select
              value={String(prefs.paraSpacing)}
              onChange={(e) => updatePref('paraSpacing', Number(e.target.value))}
              style={{
                height: '24px',
                padding: '0 6px',
                borderRadius: '5px',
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

          {/* 문단 정렬 */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ color: theme.muted, fontWeight: 600 }}>정렬</span>
            <button
              type="button"
              onClick={() => updatePref('align', 'justify')}
              title="양쪽(좌우) 정렬"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '3px 7px',
                borderRadius: '5px',
                border: `1px solid ${theme.border}`,
                backgroundColor:
                  prefs.align === 'justify' ? 'rgba(168, 67, 47, 0.16)' : 'transparent',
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
              title="왼쪽 정렬"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '3px 7px',
                borderRadius: '5px',
                border: `1px solid ${theme.border}`,
                backgroundColor:
                  prefs.align === 'left' ? 'rgba(168, 67, 47, 0.16)' : 'transparent',
                color: theme.ink,
                cursor: 'pointer',
                fontWeight: prefs.align === 'left' ? 700 : 500
              }}
            >
              <AlignLeft size={12} /> 왼쪽
            </button>
          </div>

          {/* 첫 줄 들여쓰기 */}
          <button
            type="button"
            onClick={() => updatePref('firstLineIndent', !prefs.firstLineIndent)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '5px',
              border: `1px solid ${theme.border}`,
              backgroundColor: prefs.firstLineIndent
                ? 'rgba(168, 67, 47, 0.16)'
                : 'transparent',
              color: theme.ink,
              cursor: 'pointer',
              fontWeight: prefs.firstLineIndent ? 700 : 500
            }}
            title="문단 첫 줄 1글자 들여쓰기"
          >
            <Indent size={12} /> 첫 줄 들여쓰기 {prefs.firstLineIndent ? '켜짐' : '꺼짐'}
          </button>

          {/* 페이지 여백 */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: theme.muted, fontWeight: 600 }}>여백</span>
            <select
              value={prefs.margin}
              onChange={(e) => updatePref('margin', e.target.value as ReadingMargin)}
              style={{
                height: '24px',
                padding: '0 6px',
                borderRadius: '5px',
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
              borderRadius: '5px',
              border: `1px solid ${theme.border}`,
              backgroundColor: 'transparent',
              color: theme.muted,
              cursor: 'pointer'
            }}
            title="읽기 모양 기본값으로 초기화"
          >
            <RotateCcw size={12} /> 기본값
          </button>
        </div>
      )}

      {/* 본문 책 뷰어 영역 */}
      <div
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          overflow: 'auto',
          display: 'flex',
          alignItems: prefs.layout === 'scroll' ? 'flex-start' : 'center',
          justifyContent: 'center',
          padding: '24px 28px',
          position: 'relative'
        }}
      >
        {prefs.layout !== 'scroll' && (
          <button
            type="button"
            onClick={goPrev}
            disabled={!canPrev}
            title="이전 쪽 (←)"
            style={{
              position: 'sticky',
              left: '8px',
              zIndex: 5,
              width: '38px',
              height: '64px',
              borderRadius: '10px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.pageBg,
              color: theme.ink,
              opacity: canPrev ? 0.9 : 0.25,
              cursor: canPrev ? 'pointer' : 'default',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
              marginRight: '14px',
              flex: '0 0 auto'
            }}
          >
            <ChevronLeft size={22} />
          </button>
        )}

        {prefs.layout === 'spread' ? (
          /* 두 쪽 펼침 (양면 책 모양) */
          <div
            style={{
              zoom,
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              width: 'min(1180px, 92vw)',
              minHeight: '760px',
              backgroundColor: theme.pageBg,
              border: `1px solid ${theme.border}`,
              borderRadius: '6px',
              boxShadow:
                '0 22px 48px rgba(20, 16, 10, 0.18), 0 2px 8px rgba(20, 16, 10, 0.08)',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {/* 왼쪽 페이지 */}
            <article
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: `44px ${paddingHorizontal} 36px`,
                borderRight: `1px solid ${theme.border}`,
                backgroundImage:
                  'linear-gradient(90deg, transparent 92%, rgba(0,0,0,0.045) 100%)'
              }}
            >
              <div>
                <header
                  style={{
                    fontSize: '11px',
                    color: theme.muted,
                    marginBottom: '22px',
                    borderBottom: `1px solid ${theme.border}`,
                    paddingBottom: '8px',
                    display: 'flex',
                    justifyContent: 'space-between'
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
                padding: `44px ${paddingHorizontal} 36px`,
                backgroundImage:
                  'linear-gradient(270deg, transparent 92%, rgba(0,0,0,0.035) 100%)'
              }}
            >
              <div>
                <header
                  style={{
                    fontSize: '11px',
                    color: theme.muted,
                    marginBottom: '22px',
                    borderBottom: `1px solid ${theme.border}`,
                    paddingBottom: '8px',
                    display: 'flex',
                    justifyContent: 'space-between'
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
                      height: '420px',
                      display: 'grid',
                      placeItems: 'center',
                      color: theme.muted,
                      fontSize: '13px',
                      fontStyle: 'italic'
                    }}
                  >
                    — 문서의 마지막 쪽입니다 —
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
          </div>
        ) : prefs.layout === 'single' ? (
          /* 한 쪽 책 보기 */
          <article
            style={{
              zoom,
              width: 'min(760px, 90vw)',
              minHeight: '820px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: `52px ${paddingHorizontal} 42px`,
              backgroundColor: theme.pageBg,
              border: `1px solid ${theme.border}`,
              borderRadius: '6px',
              boxShadow: '0 18px 42px rgba(20, 16, 10, 0.15)'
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
        ) : (
          /* 연속 스크롤 보기 */
          <article
            style={{
              zoom,
              width: 'min(820px, 94vw)',
              padding: `56px ${paddingHorizontal} 72px`,
              backgroundColor: theme.pageBg,
              border: `1px solid ${theme.border}`,
              borderRadius: '6px',
              boxShadow: '0 16px 38px rgba(20, 16, 10, 0.14)'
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
              <span>연속 읽기 모드</span>
            </header>
            <div
              className="reading-book-content"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </article>
        )}

        {prefs.layout !== 'scroll' && (
          <button
            type="button"
            onClick={goNext}
            disabled={!canNext}
            title="다음 쪽 (→)"
            style={{
              position: 'sticky',
              right: '8px',
              zIndex: 5,
              width: '38px',
              height: '64px',
              borderRadius: '10px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.pageBg,
              color: theme.ink,
              opacity: canNext ? 0.9 : 0.25,
              cursor: canNext ? 'pointer' : 'default',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
              marginLeft: '14px',
              flex: '0 0 auto'
            }}
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {/* 하단 책장 이동 바 */}
      {prefs.layout !== 'scroll' && (
        <div
          style={{
            flex: '0 0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '14px',
            padding: '7px 18px',
            backgroundColor: theme.barBg,
            borderTop: `1px solid ${theme.border}`,
            fontSize: '12px',
            color: theme.muted
          }}
        >
          <button
            type="button"
            onClick={goPrev}
            disabled={!canPrev}
            style={{
              padding: '3px 10px',
              borderRadius: '5px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.pageBg,
              color: theme.ink,
              opacity: canPrev ? 1 : 0.4,
              cursor: canPrev ? 'pointer' : 'default',
              fontSize: '11.5px'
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
          <span style={{ minWidth: '90px', textAlign: 'center', fontWeight: 600, color: theme.ink }}>
            {prefs.layout === 'spread' && rightPageBlocks
              ? `${pageIndex + 1}–${pageIndex + 2} / ${totalPages}쪽`
              : `${pageIndex + 1} / ${totalPages}쪽`}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={!canNext}
            style={{
              padding: '3px 10px',
              borderRadius: '5px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.pageBg,
              color: theme.ink,
              opacity: canNext ? 1 : 0.4,
              cursor: canNext ? 'pointer' : 'default',
              fontSize: '11.5px'
            }}
          >
            다음 쪽 →
          </button>
        </div>
      )}
    </div>
  )
}
