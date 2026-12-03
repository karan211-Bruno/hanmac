import type { Editor } from '@tiptap/core'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  BarChart3,
  Bold,
  BookMarked,
  BookOpen,
  Columns2,
  Columns3,
  FileText,
  Grid2x2,
  Highlighter,
  ImagePlus,
  Italic,
  Languages,
  LayoutGrid,
  List,
  ListOrdered,
  Merge,
  Minus,
  Paintbrush,
  Plus,
  Printer,
  Quote,
  RotateCcw,
  Rows3,
  Search,
  SeparatorHorizontal,
  Shapes,
  Sigma,
  Sparkles,
  Split,
  Strikethrough,
  Table,
  Trash2,
  Underline,
  X
} from 'lucide-react'
import { useEffect, useMemo, useReducer, useState } from 'react'
import {
  PAPER_MM,
  type ColumnRuleStyle,
  type PageSetupConfig,
  type PaperSizeKey
} from '../../../shared/pageSetup'
import type { AiPublicSettings, AiSettingsPatch } from '../../../shared/types'
import type { ChartKind, ImageAlignMode, ShapeKind } from '../editor/MediaAndShapes'
import type {
  CellBorderStyle,
  CellVAlign,
  TableAlignPreset,
  TableBorderPreset,
  TableThemeKey,
  TableWidthPreset
} from '../editor/TablePro'
import type { ParaBorderPosition } from '../editor/Typography'
import type { AiAction } from '../lib/ai'
import type { FontOption } from '../lib/fonts'
import { AIPanel } from './AIPanel'

export type InspectorTab = 'format' | 'document' | 'ai'
export type FormatSubTab = 'style' | 'layout' | 'table' | 'cell'

interface Props {
  open: boolean
  activeTab: InspectorTab
  formatSubTab: FormatSubTab
  onTabChange: (tab: InspectorTab) => void
  onFormatSubTabChange: (sub: FormatSubTab) => void
  onClose: () => void
  editor: Editor | null
  fonts: FontOption[]
  pageSetup: PageSetupConfig
  onPageSetupChange: (patch: Partial<PageSetupConfig>) => void
  onPrint: () => void
  onExportEpub: () => void
  onEnterReading: () => void
  onInsertImage: () => void
  onInsertEquation: () => void
  onInsertFootnote: () => void
  onAutoFurigana: () => void
  onEditFurigana: () => void
  onClearFurigana: () => void
  // AI Panel props
  aiSettings: AiPublicSettings | null
  aiRequest: { action: AiAction; nonce: number } | null
  getSelection: () => string
  getDocumentText: () => string
  hasSelection: boolean
  onInsertAi: (text: string, replace: boolean) => void
  onUpdateAiSettings: (patch: AiSettingsPatch) => Promise<void>
  onOpenAiSettings: () => void
  onToast: (message: string, tone: 'info' | 'success' | 'error') => void
}

const TEXT_SWATCHES = ['#1f1d1a', '#5c5548', '#a8432f', '#1a66d2', '#2f6b57', '#7a4c7e', '#b45309']
const HIGHLIGHT_SWATCHES = ['#fff1a8', '#ffd6cc', '#d7f3e3', '#dbeafe', '#f3e8ff']
const CELL_FILL_SWATCHES = [
  '#ffffff',
  '#f7f3ea',
  '#f2e6df',
  '#e7eff9',
  '#e5f3ec',
  '#fef3c7',
  '#f3e8ff',
  '#2c3e50'
]
const BORDER_SWATCHES = ['#c9c0b1', '#4b4439', '#a8432f', '#2563eb', '#2f6b57', '#1f1d1a']

const TABLE_THEMES: Array<{ key: TableThemeKey; label: string; headBg: string; headInk: string; border: string }> = [
  { key: 'default', label: '기본', headBg: '#f2eee5', headInk: '#2c2822', border: '#d4ccbc' },
  { key: 'classic', label: '클래식', headBg: '#ececec', headInk: '#111111', border: '#555555' },
  { key: 'sepia', label: '세피아', headBg: '#f4e4dc', headInk: '#8d3422', border: '#d9b9ac' },
  { key: 'navy', label: '네이비', headBg: '#1e3a5f', headInk: '#ffffff', border: '#b8c8dc' },
  { key: 'forest', label: '포레스트', headBg: '#235347', headInk: '#ffffff', border: '#b5cfc7' },
  { key: 'minimal', label: '미니멀', headBg: '#faf8f4', headInk: '#2f2b25', border: '#dfd8ca' }
]

function parsePx(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val === 'string') {
    const n = Number.parseFloat(val)
    if (Number.isFinite(n)) return n
  }
  return fallback
}

function parseLetterSpacingPercent(val: unknown): number {
  if (typeof val !== 'string' || !val) return 0
  if (val.endsWith('em')) {
    const em = Number.parseFloat(val)
    return Number.isFinite(em) ? Math.round(em * 100) : 0
  }
  const px = Number.parseFloat(val)
  return Number.isFinite(px) ? Math.round((px / 15) * 100) : 0
}

function blockValue(editor: Editor): string {
  for (let level = 1; level <= 4; level += 1) {
    if (editor.isActive('heading', { level })) return `h${level}`
  }
  if (editor.isActive('blockquote')) return 'quote'
  return 'p'
}

function getActiveTableAttrs(editor: Editor | null): Record<string, unknown> {
  if (!editor) return {}
  const { $from } = editor.state.selection
  for (let d = $from.depth; d > 0; d -= 1) {
    if ($from.node(d).type.name === 'table') {
      return $from.node(d).attrs as Record<string, unknown>
    }
  }
  return {}
}

function getActiveCellAttrs(editor: Editor | null): Record<string, unknown> {
  if (!editor) return {}
  const { $from } = editor.state.selection
  for (let d = $from.depth; d > 0; d -= 1) {
    const name = $from.node(d).type.name
    if (name === 'tableCell' || name === 'tableHeader') {
      return $from.node(d).attrs as Record<string, unknown>
    }
  }
  return {}
}

export function PagesInspector({
  open,
  activeTab,
  formatSubTab,
  onTabChange,
  onFormatSubTabChange,
  onClose,
  editor,
  fonts,
  pageSetup,
  onPageSetupChange,
  onPrint,
  onExportEpub,
  onEnterReading,
  onInsertImage,
  onInsertEquation,
  onInsertFootnote,
  onAutoFurigana,
  onEditFurigana,
  onClearFurigana,
  aiSettings,
  aiRequest,
  getSelection,
  getDocumentText,
  hasSelection,
  onInsertAi,
  onUpdateAiSettings,
  onOpenAiSettings,
  onToast
}: Props) {
  const [, force] = useReducer((v: number) => v + 1, 0)
  const [fontQuery, setFontQuery] = useState('')
  const [newRows, setNewRows] = useState(4)
  const [newCols, setNewCols] = useState(3)
  const [newHeaderRow, setNewHeaderRow] = useState(true)
  const [newTableTheme, setNewTableTheme] = useState<TableThemeKey>('default')
  const [colWidthInput, setColWidthInput] = useState(140)

  useEffect(() => {
    if (!editor) return
    const update = (): void => force()
    editor.on('transaction', update)
    return () => {
      editor.off('transaction', update)
    }
  }, [editor])

  const filteredFonts = useMemo(() => {
    const q = fontQuery.trim().toLowerCase()
    if (!q) return fonts
    return fonts.filter(
      (f) => f.label.toLowerCase().includes(q) || f.family.toLowerCase().includes(q)
    )
  }, [fonts, fontQuery])

  const textStyle = editor?.getAttributes('textStyle') ?? {}
  const activeBlockType = editor?.isActive('heading') ? 'heading' : 'paragraph'
  const blockAttrs = editor?.getAttributes(activeBlockType) ?? {}

  const currentFont = (textStyle.fontFamily as string | undefined) ?? ''
  const currentFontSize = Math.round(parsePx(textStyle.fontSize, 15))
  const currentLetterPct = parseLetterSpacingPercent(textStyle.letterSpacing)
  const currentColor = (textStyle.color as string | undefined) ?? '#1f1d1a'

  const currentLineHeight = parsePx(blockAttrs.lineHeight, 1.9)
  const currentSpaceBefore = parsePx(blockAttrs.spaceBefore, 0)
  const currentSpaceAfter = parsePx(blockAttrs.spaceAfter, 6)
  const currentFirstLine = parsePx(blockAttrs.firstLineIndent, 0)
  const currentLeftIndent = parsePx(blockAttrs.leftIndent, 0)
  const currentRightIndent = parsePx(blockAttrs.rightIndent, 0)
  const currentParaBg = (blockAttrs.paraBg as string | null) ?? null
  const currentParaBorderPos = (blockAttrs.paraBorderPos as ParaBorderPosition | undefined) ?? 'none'
  const currentParaBorderColor = (blockAttrs.paraBorderColor as string | undefined) ?? '#a8432f'
  const currentParaBorderWidth = parsePx(blockAttrs.paraBorderWidth, 1.5)
  const currentDropCap = Boolean(blockAttrs.dropCap)
  const currentPageBreakBefore = Boolean(blockAttrs.pageBreakBefore)
  const currentKeepTogether = Boolean(blockAttrs.keepLinesTogether)

  const inImage = Boolean(editor?.isActive('imagePro'))
  const inShape = Boolean(editor?.isActive('shapeBlock'))
  const inChart = Boolean(editor?.isActive('chartBlock'))
  const imageAttrs = editor?.getAttributes('imagePro') ?? {}
  const shapeAttrs = editor?.getAttributes('shapeBlock') ?? {}
  const chartAttrs = editor?.getAttributes('chartBlock') ?? {}

  const inTable = Boolean(editor?.isActive('table'))
  const inColumnSection = Boolean(editor?.isActive('columnSection'))
  const columnSectionAttrs = editor?.getAttributes('columnSection') ?? {}

  const tableAttrs = getActiveTableAttrs(editor)
  const activeTableTheme = (tableAttrs.tableTheme as TableThemeKey | undefined) ?? 'default'
  const activeTableZebra = Boolean(tableAttrs.zebra)
  const activeBorderPreset = (tableAttrs.borderPreset as TableBorderPreset | undefined) ?? 'all'
  const activeTableWidth = (tableAttrs.tableWidth as TableWidthPreset | undefined) ?? '100%'
  const activeTableAlign = (tableAttrs.tableAlign as TableAlignPreset | undefined) ?? 'center'
  const activeTableCellPad = parsePx(tableAttrs.cellPadding, 8)

  const cellAttrs = getActiveCellAttrs(editor)
  const activeCellBg = (cellAttrs.backgroundColor as string | null) ?? null
  const activeCellVAlign = (cellAttrs.verticalAlign as CellVAlign | null) ?? 'top'
  const activeCellBorderStyle = (cellAttrs.borderStyle as CellBorderStyle | null) ?? 'solid'
  const activeCellBorderWidth = parsePx(cellAttrs.borderWidth, 1)
  const activeCellBorderColor = (cellAttrs.borderColor as string | null) ?? '#c9c0b1'
  const activeCellPad =
    typeof cellAttrs.cellPadding === 'number' ? cellAttrs.cellPadding : activeTableCellPad
  const activeColWidthArr = Array.isArray(cellAttrs.colwidth) ? cellAttrs.colwidth : null
  const activeColWidth =
    activeColWidthArr && typeof activeColWidthArr[0] === 'number' ? activeColWidthArr[0] : null

  const setParagraphStylePreset = (val: string): void => {
    if (!editor) return
    if (val === 'p') {
      if (editor.isActive('blockquote')) editor.chain().focus().toggleBlockquote().run()
      editor.chain().focus().setParagraph().run()
      return
    }
    if (val === 'quote') {
      editor.chain().focus().toggleBlockquote().run()
      return
    }
    const level = Number(val.slice(1)) as 1 | 2 | 3 | 4
    editor.chain().focus().setHeading({ level }).run()
  }

  const applyLetterSpacingPct = (pct: number): void => {
    if (!editor) return
    const clamped = Math.max(-15, Math.min(80, Math.round(pct)))
    if (clamped === 0) {
      editor.chain().focus().unsetLetterSpacing().run()
    } else {
      editor.chain().focus().setLetterSpacing(`${(clamped / 100).toFixed(2)}em`).run()
    }
  }

  const insertCustomTable = (): void => {
    if (!editor) return
    editor
      .chain()
      .focus()
      .insertTable({
        rows: Math.max(1, Math.min(20, newRows)),
        cols: Math.max(1, Math.min(12, newCols)),
        withHeaderRow: newHeaderRow
      })
      .setTableStyleAttr({
        tableTheme: newTableTheme,
        borderPreset: newTableTheme === 'minimal' ? 'horizontal' : 'all',
        zebra: newTableTheme === 'navy' || newTableTheme === 'forest'
      })
      .run()
    onToast(`${newRows}×${newCols} 표를 삽입했습니다.`, 'success')
  }

  const setCellAttr = (attr: string, value: unknown): void => {
    if (!editor) return
    editor.chain().focus().setCellAttribute(attr, value).run()
  }

  return (
    <aside className={`pages-inspector ${open ? 'open' : 'closed'}`} aria-hidden={!open}>
      {/* Apple Pages 상단 인스펙터 탭 바 (포맷 | 문서 | AI) */}
      <div className="inspector-header">
        <div className="inspector-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'format'}
            className={activeTab === 'format' ? 'active' : ''}
            onClick={() => onTabChange('format')}
          >
            <Paintbrush size={13} /> 포맷
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'document'}
            className={activeTab === 'document' ? 'active' : ''}
            onClick={() => onTabChange('document')}
          >
            <FileText size={13} /> 문서
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ai'}
            className={activeTab === 'ai' ? 'active' : ''}
            onClick={() => onTabChange('ai')}
          >
            <Sparkles size={13} /> AI
          </button>
        </div>
        <button
          type="button"
          className="inspector-close-btn"
          onClick={onClose}
          title="오른쪽 사이드바 닫기 (⌥⌘I)"
        >
          <X size={14} />
        </button>
      </div>

      {/* Apple Pages 포맷 인스펙터 서브 탭 (스타일 | 레이아웃 | 표 | 셀) */}
      {activeTab === 'format' && editor && (
        <div className="inspector-subtabs" role="tablist">
          <button
            type="button"
            className={formatSubTab === 'style' ? 'active' : ''}
            onClick={() => onFormatSubTabChange('style')}
          >
            스타일
          </button>
          <button
            type="button"
            className={formatSubTab === 'layout' ? 'active' : ''}
            onClick={() => onFormatSubTabChange('layout')}
          >
            레이아웃
          </button>
          <button
            type="button"
            className={`${formatSubTab === 'table' ? 'active' : ''} ${inTable ? 'has-context' : ''}`}
            onClick={() => onFormatSubTabChange('table')}
          >
            표{inTable ? ' ●' : ''}
          </button>
          <button
            type="button"
            className={`${formatSubTab === 'cell' ? 'active' : ''} ${inTable ? 'has-context' : ''}`}
            onClick={() => onFormatSubTabChange('cell')}
          >
            셀
          </button>
        </div>
      )}

      {/* 선택된 이미지 · 도형 · 차트 전용 실시간 조절 카드 (Apple Pages 개체 인스펙터) */}
      {activeTab === 'format' && editor && (inImage || inShape || inChart) && (
        <div className="insp-context-card">
          {inImage && (
            <>
              <div className="insp-row-head" style={{ marginBottom: '6px' }}>
                <span className="insp-label" style={{ margin: 0 }}>
                  선택된 이미지 조절
                </span>
                <span className="insp-badge-soft">{Number(imageAttrs.widthPct || 72)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={2}
                value={Number(imageAttrs.widthPct || 72)}
                onChange={(e) =>
                  editor.chain().focus().updateImagePro({ widthPct: Number(e.target.value) }).run()
                }
                className="insp-slider"
              />
              <div className="insp-seg full" style={{ marginTop: '6px' }}>
                {(
                  [
                    ['left', '좌'],
                    ['center', '중앙'],
                    ['right', '우'],
                    ['float-left', '좌감싸기'],
                    ['float-right', '우감싸기']
                  ] as Array<[ImageAlignMode, string]>
                ).map(([a, lbl]) => (
                  <button
                    key={a}
                    type="button"
                    style={{ fontSize: '10px', padding: '0 3px' }}
                    className={(imageAttrs.align || 'center') === a ? 'active' : ''}
                    onClick={() => editor.chain().focus().updateImagePro({ align: a }).run()}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="insp-control-row">
                <span className="insp-sub-label">모서리 · 그림자</span>
                <div className="insp-chip-row" style={{ marginTop: 0 }}>
                  {[0, 6, 14].map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={Number(imageAttrs.radius ?? 6) === r ? 'active' : ''}
                      onClick={() => editor.chain().focus().updateImagePro({ radius: r }).run()}
                    >
                      {r === 0 ? '직각' : `${r}px`}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={imageAttrs.shadow !== false ? 'active' : ''}
                    onClick={() =>
                      editor
                        .chain()
                        .focus()
                        .updateImagePro({ shadow: imageAttrs.shadow === false })
                        .run()
                    }
                  >
                    그림자
                  </button>
                </div>
              </div>
              <input
                type="text"
                className="insp-input"
                style={{ marginTop: '6px', height: '26px', fontSize: '11px' }}
                value={String(imageAttrs.caption || '')}
                onChange={(e) =>
                  editor.chain().focus().updateImagePro({ caption: e.target.value }).run()
                }
                placeholder="이미지 캡션 입력…"
              />
            </>
          )}

          {inShape && (
            <>
              <div className="insp-label" style={{ marginBottom: '6px' }}>
                선택된 도형 편집
              </div>
              <select
                className="insp-select"
                style={{ height: '26px', fontSize: '11px' }}
                value={String(shapeAttrs.kind || 'rounded')}
                onChange={(e) =>
                  editor.chain().focus().updateShapeBlock({ kind: e.target.value as ShapeKind }).run()
                }
              >
                <option value="rounded">둥근 사각형</option>
                <option value="rect">사각형</option>
                <option value="circle">원 / 타원</option>
                <option value="arrow">화살표</option>
                <option value="star">별</option>
                <option value="callout">말풍선</option>
                <option value="banner">리본 배너</option>
              </select>
              <input
                type="text"
                className="insp-input"
                style={{ marginTop: '6px', height: '26px', fontSize: '11px' }}
                value={String(shapeAttrs.label ?? '')}
                onChange={(e) =>
                  editor.chain().focus().updateShapeBlock({ label: e.target.value }).run()
                }
                placeholder="도형 안 텍스트…"
              />
              <div className="insp-control-row">
                <span className="insp-sub-label">채우기 · 테두리</span>
                <div className="insp-swatches">
                  <input
                    type="color"
                    className="insp-color-input"
                    value={String(shapeAttrs.fill || '#f4e4dc')}
                    onChange={(e) =>
                      editor.chain().focus().updateShapeBlock({ fill: e.target.value }).run()
                    }
                    title="채우기 색상"
                  />
                  <input
                    type="color"
                    className="insp-color-input"
                    value={String(shapeAttrs.stroke || '#a8432f')}
                    onChange={(e) =>
                      editor.chain().focus().updateShapeBlock({ stroke: e.target.value }).run()
                    }
                    title="테두리 색상"
                  />
                  <input
                    type="color"
                    className="insp-color-input"
                    value={String(shapeAttrs.textColor || '#2b241d')}
                    onChange={(e) =>
                      editor.chain().focus().updateShapeBlock({ textColor: e.target.value }).run()
                    }
                    title="글자 색상"
                  />
                </div>
              </div>
            </>
          )}

          {inChart && (
            <>
              <div className="insp-label" style={{ marginBottom: '6px' }}>
                선택된 차트 데이터 편집
              </div>
              <div className="insp-seg full">
                {(
                  [
                    ['bar', '막대'],
                    ['pie', '원형'],
                    ['line', '꺾은선']
                  ] as Array<[ChartKind, string]>
                ).map(([ct, lbl]) => (
                  <button
                    key={ct}
                    type="button"
                    className={(chartAttrs.chartType || 'bar') === ct ? 'active' : ''}
                    onClick={() => editor.chain().focus().updateChartBlock({ chartType: ct }).run()}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <input
                type="text"
                className="insp-input"
                style={{ marginTop: '6px', height: '26px', fontSize: '11px' }}
                value={String(chartAttrs.title || '')}
                onChange={(e) =>
                  editor.chain().focus().updateChartBlock({ title: e.target.value }).run()
                }
                placeholder="차트 제목"
              />
              <input
                type="text"
                className="insp-input"
                style={{ marginTop: '5px', height: '26px', fontSize: '11px' }}
                value={String(chartAttrs.labels || '')}
                onChange={(e) =>
                  editor.chain().focus().updateChartBlock({ labels: e.target.value }).run()
                }
                placeholder="항목 (쉼표 구분: 1분기,2분기,3분기)"
              />
              <input
                type="text"
                className="insp-input"
                style={{ marginTop: '5px', height: '26px', fontSize: '11px' }}
                value={String(chartAttrs.values || '')}
                onChange={(e) =>
                  editor.chain().focus().updateChartBlock({ values: e.target.value }).run()
                }
                placeholder="값 (쉼표 구분: 45,68,82,96)"
              />
            </>
          )}
        </div>
      )}

      {/* ────────────────── 포맷 > 스타일 ────────────────── */}
      {activeTab === 'format' && formatSubTab === 'style' && editor && (
        <div className="inspector-body">
          {/* 단락 스타일 */}
          <section className="insp-section">
            <div className="insp-label">단락 스타일</div>
            <select
              className="insp-select"
              value={blockValue(editor)}
              onChange={(e) => setParagraphStylePreset(e.target.value)}
            >
              <option value="p">본문</option>
              <option value="h1">제목 (머리말 1)</option>
              <option value="h2">부제 (머리말 2)</option>
              <option value="h3">머리말 3</option>
              <option value="h4">머리말 4</option>
              <option value="quote">인용문</option>
            </select>
          </section>

          {/* 서체 (전체 시스템 폰트 검색 + 크기 + 굵기 + 자간 + 색상) */}
          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">서체 ({fonts.length}종)</span>
              {currentFont && (
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() => editor.chain().focus().unsetFontFamily().run()}
                >
                  기본 서체
                </button>
              )}
            </div>

            <div className="insp-search-wrap">
              <Search size={12} />
              <input
                type="text"
                className="insp-search"
                value={fontQuery}
                onChange={(e) => setFontQuery(e.target.value)}
                placeholder="폰트 검색 (예: 명조, 고딕, Georgia…)"
              />
            </div>

            <select
              className="insp-select"
              value={currentFont}
              style={{ fontFamily: currentFont || undefined }}
              onChange={(e) => {
                const v = e.target.value
                if (v) editor.chain().focus().setFontFamily(v).run()
                else editor.chain().focus().unsetFontFamily().run()
              }}
            >
              <option value="">기본 서체</option>
              {!fontQuery && (
                <>
                  <optgroup label="한국어 추천 서체">
                    {filteredFonts
                      .filter((f) => f.group === 'korean')
                      .map((f) => (
                        <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
                          {f.label}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="일본어 · 영문 추천 서체">
                    {filteredFonts
                      .filter((f) => f.group === 'cjk-latin')
                      .map((f) => (
                        <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
                          {f.label}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="이 컴퓨터에 설치된 전체 서체">
                    {filteredFonts
                      .filter((f) => f.group === 'system')
                      .map((f) => (
                        <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
                          {f.label}
                        </option>
                      ))}
                  </optgroup>
                </>
              )}
              {fontQuery &&
                filteredFonts.map((f) => (
                  <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
                    {f.label}
                  </option>
                ))}
            </select>

            {/* 스타일 토글 + 글자 크기 스텝퍼 */}
            <div className="insp-inline-grid">
              <div className="insp-seg">
                <button
                  type="button"
                  className={editor.isActive('bold') ? 'active' : ''}
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  title="볼드체 (⌘B)"
                >
                  <Bold size={13} />
                </button>
                <button
                  type="button"
                  className={editor.isActive('italic') ? 'active' : ''}
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  title="이탤릭체 (⌘I)"
                >
                  <Italic size={13} />
                </button>
                <button
                  type="button"
                  className={editor.isActive('underline') ? 'active' : ''}
                  onClick={() => editor.chain().focus().toggleUnderline().run()}
                  title="밑줄체 (⌘U)"
                >
                  <Underline size={13} />
                </button>
                <button
                  type="button"
                  className={editor.isActive('strike') ? 'active' : ''}
                  onClick={() => editor.chain().focus().toggleStrike().run()}
                  title="취소선 (⇧⌘X)"
                >
                  <Strikethrough size={13} />
                </button>
              </div>

              <div className="insp-stepper" title="글자 크기 (px)">
                <button
                  type="button"
                  onClick={() =>
                    editor.chain().focus().setFontSize(`${Math.max(8, currentFontSize - 1)}px`).run()
                  }
                >
                  <Minus size={11} />
                </button>
                <input
                  type="number"
                  min={8}
                  max={120}
                  value={currentFontSize}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    if (Number.isFinite(n) && n >= 8 && n <= 120) {
                      editor.chain().focus().setFontSize(`${n}px`).run()
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setFontSize(`${Math.min(120, currentFontSize + 1)}px`)
                      .run()
                  }
                >
                  <Plus size={11} />
                </button>
              </div>
            </div>

            {/* 자간 (문자 간격) */}
            <div className="insp-control-row">
              <span className="insp-sub-label">자간 (문자 간격)</span>
              <div className="insp-stepper small">
                <button type="button" onClick={() => applyLetterSpacingPct(currentLetterPct - 2)}>
                  <Minus size={10} />
                </button>
                <span className="insp-stepper-val">
                  {currentLetterPct > 0 ? `+${currentLetterPct}%` : `${currentLetterPct}%`}
                </span>
                <button type="button" onClick={() => applyLetterSpacingPct(currentLetterPct + 2)}>
                  <Plus size={10} />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={-12}
              max={50}
              step={1}
              value={currentLetterPct}
              onChange={(e) => applyLetterSpacingPct(Number(e.target.value))}
              className="insp-slider"
            />

            {/* 텍스트 색상 & 배경 하이라이트 */}
            <div className="insp-control-row" style={{ marginTop: '6px' }}>
              <span className="insp-sub-label">텍스트 색상</span>
              <div className="insp-swatches">
                {TEXT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`insp-swatch ${currentColor.toLowerCase() === hex ? 'active' : ''}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => editor.chain().focus().setColor(hex).run()}
                    title={hex}
                  />
                ))}
                <input
                  type="color"
                  className="insp-color-input"
                  value={currentColor}
                  onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                  title="사용자 지정 색상"
                />
              </div>
            </div>

            <div className="insp-control-row">
              <span className="insp-sub-label">
                <Highlighter size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                강조색
              </span>
              <div className="insp-swatches">
                {HIGHLIGHT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="insp-swatch"
                    style={{ backgroundColor: hex }}
                    onClick={() => editor.chain().focus().setHighlight({ color: hex }).run()}
                  />
                ))}
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() => editor.chain().focus().unsetHighlight().run()}
                >
                  없음
                </button>
              </div>
            </div>
          </section>

          {/* 정렬 */}
          <section className="insp-section">
            <div className="insp-label">정렬</div>
            <div className="insp-seg full">
              <button
                type="button"
                className={editor.isActive({ textAlign: 'left' }) ? 'active' : ''}
                onClick={() => editor.chain().focus().setTextAlign('left').run()}
                title="왼쪽 정렬"
              >
                <AlignLeft size={14} />
              </button>
              <button
                type="button"
                className={editor.isActive({ textAlign: 'center' }) ? 'active' : ''}
                onClick={() => editor.chain().focus().setTextAlign('center').run()}
                title="가운데 정렬"
              >
                <AlignCenter size={14} />
              </button>
              <button
                type="button"
                className={editor.isActive({ textAlign: 'right' }) ? 'active' : ''}
                onClick={() => editor.chain().focus().setTextAlign('right').run()}
                title="오른쪽 정렬"
              >
                <AlignRight size={14} />
              </button>
              <button
                type="button"
                className={editor.isActive({ textAlign: 'justify' }) ? 'active' : ''}
                onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                title="양쪽 정렬"
              >
                <AlignJustify size={14} />
              </button>
            </div>
          </section>

          {/* 간격 (행간 · 문단 앞 · 문단 뒤) */}
          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">간격 (행간 · 문단)</span>
              <button
                type="button"
                className="insp-link-btn"
                onClick={() => editor.chain().focus().resetParagraphStyle().run()}
                title="문단 간격·들여쓰기·테두리 초기화"
              >
                <RotateCcw size={10} /> 초기화
              </button>
            </div>

            <div className="insp-control-row">
              <span className="insp-sub-label">줄 간격 (행간)</span>
              <div className="insp-stepper small">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(0.8, Math.round((currentLineHeight - 0.1) * 100) / 100)
                    editor.chain().focus().setLineHeight(String(next)).run()
                  }}
                >
                  <Minus size={10} />
                </button>
                <span className="insp-stepper-val">{currentLineHeight.toFixed(2)}</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(3.0, Math.round((currentLineHeight + 0.1) * 100) / 100)
                    editor.chain().focus().setLineHeight(String(next)).run()
                  }}
                >
                  <Plus size={10} />
                </button>
              </div>
            </div>

            <div className="insp-chip-row">
              {[1.15, 1.4, 1.6, 1.9, 2.2].map((lh) => (
                <button
                  key={lh}
                  type="button"
                  className={Math.abs(currentLineHeight - lh) < 0.04 ? 'active' : ''}
                  onClick={() => editor.chain().focus().setLineHeight(String(lh)).run()}
                >
                  {lh}
                </button>
              ))}
            </div>

            <div className="insp-two-col" style={{ marginTop: '8px' }}>
              <div>
                <span className="insp-sub-label">문단 앞 (pt)</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().setSpaceBefore(Math.max(0, currentSpaceBefore - 2)).run()
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{currentSpaceBefore}pt</span>
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().setSpaceBefore(Math.min(60, currentSpaceBefore + 2)).run()
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div>
                <span className="insp-sub-label">문단 뒤 (pt)</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().setSpaceAfter(Math.max(0, currentSpaceAfter - 2)).run()
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{currentSpaceAfter}pt</span>
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().setSpaceAfter(Math.min(60, currentSpaceAfter + 2)).run()
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 목록 · 인용 · 첫 글자 장식(Drop Cap) · 요미카타 */}
          <section className="insp-section">
            <div className="insp-label">목록 · 첫 글자 장식 · 요미카타</div>
            <label className="insp-check" style={{ marginTop: 0, marginBottom: '7px' }}>
              <input
                type="checkbox"
                checked={currentDropCap}
                onChange={(e) => editor.chain().focus().setDropCap(e.target.checked).run()}
              />
              <span>첫 글자 장식 (Drop Cap · 책/잡지 스타일)</span>
            </label>
            <div className="insp-chip-row">
              <button
                type="button"
                className={editor.isActive('bulletList') ? 'active' : ''}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              >
                <List size={12} /> 글머리
              </button>
              <button
                type="button"
                className={editor.isActive('orderedList') ? 'active' : ''}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered size={12} /> 번호
              </button>
              <button
                type="button"
                className={editor.isActive('blockquote') ? 'active' : ''}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote size={12} /> 인용
              </button>
            </div>
            <div className="insp-chip-row" style={{ marginTop: '6px' }}>
              <button type="button" onClick={onAutoFurigana}>
                <Languages size={12} /> 요미카타 자동
              </button>
              <button type="button" onClick={onEditFurigana}>
                직접 입력
              </button>
              <button type="button" onClick={onClearFurigana}>
                지우기
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ────────────────── 포맷 > 레이아웃 (Apple Pages 단 나누기 · 들여쓰기 · 테두리 및 규칙) ────────────────── */}
      {activeTab === 'format' && formatSubTab === 'layout' && editor && (
        <div className="inspector-body">
          {/* 1. 문서 전체 다단 설정 */}
          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">단 (문서 전체)</span>
              <span className="insp-badge-soft">{pageSetup.columns}단</span>
            </div>
            <div className="insp-seg full">
              {([1, 2, 3, 4] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  className={pageSetup.columns === cols ? 'active' : ''}
                  onClick={() => onPageSetupChange({ columns: cols })}
                >
                  {cols}단
                </button>
              ))}
            </div>

            {pageSetup.columns > 1 && (
              <>
                <div className="insp-control-row">
                  <span className="insp-sub-label">단 사이 간격</span>
                  <div className="insp-stepper small">
                    <button
                      type="button"
                      onClick={() =>
                        onPageSetupChange({ columnGapMm: Math.max(2, pageSetup.columnGapMm - 2) })
                      }
                    >
                      <Minus size={10} />
                    </button>
                    <span className="insp-stepper-val">{pageSetup.columnGapMm}mm</span>
                    <button
                      type="button"
                      onClick={() =>
                        onPageSetupChange({ columnGapMm: Math.min(30, pageSetup.columnGapMm + 2) })
                      }
                    >
                      <Plus size={10} />
                    </button>
                  </div>
                </div>

                <div className="insp-control-row">
                  <span className="insp-sub-label">단 구분선</span>
                  <select
                    className="insp-select"
                    style={{ width: '112px', height: '26px', fontSize: '11px' }}
                    value={pageSetup.columnRule}
                    onChange={(e) =>
                      onPageSetupChange({ columnRule: e.target.value as ColumnRuleStyle })
                    }
                  >
                    <option value="none">없음</option>
                    <option value="solid">실선</option>
                    <option value="dashed">파선</option>
                    <option value="dotted">점선</option>
                  </select>
                </div>

                {pageSetup.columnRule !== 'none' && (
                  <div className="insp-control-row">
                    <span className="insp-sub-label">구분선 색상</span>
                    <div className="insp-swatches">
                      {BORDER_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          className={`insp-swatch ${pageSetup.columnRuleColor === hex ? 'active' : ''}`}
                          style={{ backgroundColor: hex }}
                          onClick={() => onPageSetupChange({ columnRuleColor: hex })}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* 2. 선택 구역만 다단 나누기 (Apple Pages 레이아웃 나누기 + 단) */}
          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">부분 다단 구역 · 단 나누기</span>
            </div>
            <div className="insp-chip-row">
              <button
                type="button"
                onClick={() => editor.chain().focus().insertColumnSection({ cols: 2 }).run()}
              >
                <Columns2 size={12} /> 2단 구역
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().insertColumnSection({ cols: 3 }).run()}
              >
                <Columns3 size={12} /> 3단 구역
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().insertColumnSection({ cols: 4 }).run()}
              >
                <LayoutGrid size={12} /> 4단 구역
              </button>
            </div>

            {inColumnSection && (
              <div className="insp-table-tools">
                <div className="insp-row-head" style={{ marginBottom: '6px' }}>
                  <span className="insp-sub-label" style={{ margin: 0, fontWeight: 600 }}>
                    선택된 다단 구역 설정
                  </span>
                  <button
                    type="button"
                    className="insp-link-btn"
                    onClick={() => editor.chain().focus().unwrapColumnSection().run()}
                  >
                    1단으로 해제
                  </button>
                </div>
                <div className="insp-seg full">
                  {[2, 3, 4].map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={Number(columnSectionAttrs.cols || 2) === c ? 'active' : ''}
                      onClick={() => editor.chain().focus().updateColumnSection({ cols: c }).run()}
                    >
                      {c}단
                    </button>
                  ))}
                </div>
                <div className="insp-control-row">
                  <span className="insp-sub-label">구역 단 간격</span>
                  <div className="insp-stepper small">
                    <button
                      type="button"
                      onClick={() =>
                        editor
                          .chain()
                          .focus()
                          .updateColumnSection({
                            gapMm: Math.max(2, Number(columnSectionAttrs.gapMm || 8) - 2)
                          })
                          .run()
                      }
                    >
                      <Minus size={10} />
                    </button>
                    <span className="insp-stepper-val">{Number(columnSectionAttrs.gapMm || 8)}mm</span>
                    <button
                      type="button"
                      onClick={() =>
                        editor
                          .chain()
                          .focus()
                          .updateColumnSection({
                            gapMm: Math.min(28, Number(columnSectionAttrs.gapMm || 8) + 2)
                          })
                          .run()
                      }
                    >
                      <Plus size={10} />
                    </button>
                  </div>
                </div>
                <div className="insp-control-row">
                  <span className="insp-sub-label">구역 구분선</span>
                  <select
                    className="insp-select"
                    style={{ width: '108px', height: '26px', fontSize: '11px' }}
                    value={(columnSectionAttrs.rule as ColumnRuleStyle) || 'solid'}
                    onChange={(e) =>
                      editor
                        .chain()
                        .focus()
                        .updateColumnSection({ rule: e.target.value as ColumnRuleStyle })
                        .run()
                    }
                  >
                    <option value="none">없음</option>
                    <option value="solid">실선</option>
                    <option value="dashed">파선</option>
                    <option value="dotted">점선</option>
                  </select>
                </div>
              </div>
            )}

            <div className="insp-chip-row" style={{ marginTop: '8px' }}>
              <button
                type="button"
                onClick={() => editor.chain().focus().insertColumnBreak().run()}
                title="다단에서 다음 단으로 텍스트를 강제 이동"
              >
                <SeparatorHorizontal size={12} /> 단 나누기 삽입
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().setPageBreak().run()}
                title="페이지 나누기 (⌘↩)"
              >
                페이지 나누기
              </button>
            </div>
          </section>

          {/* 3. 들여쓰기 (첫 줄 · 내어쓰기 · 좌우 여백) */}
          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">들여쓰기</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    editor.chain().focus().setFirstLineIndent(16).setLeftIndent(0).run()
                  }
                >
                  첫줄
                </button>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    editor.chain().focus().setFirstLineIndent(-18).setLeftIndent(24).run()
                  }
                >
                  내어쓰기
                </button>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setFirstLineIndent(0)
                      .setLeftIndent(0)
                      .setRightIndent(0)
                      .run()
                  }
                >
                  초기화
                </button>
              </div>
            </div>

            <div className="insp-control-row">
              <span className="insp-sub-label">첫 줄 들여쓰기</span>
              <div className="insp-stepper small">
                <button
                  type="button"
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setFirstLineIndent(Math.max(-36, currentFirstLine - 4))
                      .run()
                  }
                >
                  <Minus size={10} />
                </button>
                <span className="insp-stepper-val">{currentFirstLine}pt</span>
                <button
                  type="button"
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setFirstLineIndent(Math.min(72, currentFirstLine + 4))
                      .run()
                  }
                >
                  <Plus size={10} />
                </button>
              </div>
            </div>

            <div className="insp-two-col" style={{ marginTop: '6px' }}>
              <div>
                <span className="insp-sub-label">왼쪽 여백</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().setLeftIndent(Math.max(0, currentLeftIndent - 6)).run()
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{currentLeftIndent}pt</span>
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().setLeftIndent(Math.min(140, currentLeftIndent + 6)).run()
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div>
                <span className="insp-sub-label">오른쪽 여백</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      editor
                        .chain()
                        .focus()
                        .setRightIndent(Math.max(0, currentRightIndent - 6))
                        .run()
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{currentRightIndent}pt</span>
                  <button
                    type="button"
                    onClick={() =>
                      editor
                        .chain()
                        .focus()
                        .setRightIndent(Math.min(140, currentRightIndent + 6))
                        .run()
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 4. 단락 테두리 및 규칙 · 단락 배경 (Apple Pages 레이아웃 > 테두리 및 규칙) */}
          <section className="insp-section">
            <div className="insp-label">단락 테두리 및 배경</div>
            <div className="insp-seg full">
              {(
                [
                  ['none', '없음'],
                  ['top', '위'],
                  ['bottom', '아래'],
                  ['left', '왼쪽'],
                  ['all', '상자']
                ] as Array<[ParaBorderPosition, string]>
              ).map(([pos, label]) => (
                <button
                  key={pos}
                  type="button"
                  className={currentParaBorderPos === pos ? 'active' : ''}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setParagraphBorder(pos, currentParaBorderColor, currentParaBorderWidth)
                      .run()
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {currentParaBorderPos !== 'none' && (
              <>
                <div className="insp-control-row">
                  <span className="insp-sub-label">테두리 색상</span>
                  <div className="insp-swatches">
                    {BORDER_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`insp-swatch ${currentParaBorderColor === hex ? 'active' : ''}`}
                        style={{ backgroundColor: hex }}
                        onClick={() =>
                          editor
                            .chain()
                            .focus()
                            .setParagraphBorder(currentParaBorderPos, hex, currentParaBorderWidth)
                            .run()
                        }
                      />
                    ))}
                  </div>
                </div>
                <div className="insp-control-row">
                  <span className="insp-sub-label">선 굵기</span>
                  <div className="insp-chip-row" style={{ marginTop: 0 }}>
                    {[1, 1.5, 2, 3].map((w) => (
                      <button
                        key={w}
                        type="button"
                        className={Math.abs(currentParaBorderWidth - w) < 0.2 ? 'active' : ''}
                        onClick={() =>
                          editor
                            .chain()
                            .focus()
                            .setParagraphBorder(currentParaBorderPos, currentParaBorderColor, w)
                            .run()
                        }
                      >
                        {w}pt
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="insp-control-row" style={{ marginTop: '8px' }}>
              <span className="insp-sub-label">문단 배경 음영</span>
              <div className="insp-swatches">
                {['#f7f3ea', '#f5eae4', '#ebf2fc', '#e9f6ef', '#fef6d8'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`insp-swatch ${currentParaBg === hex ? 'active' : ''}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => editor.chain().focus().setParagraphBg(hex).run()}
                  />
                ))}
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() => editor.chain().focus().setParagraphBg(null).run()}
                >
                  없음
                </button>
              </div>
            </div>
          </section>

          {/* 5. Apple Pages 더 보기: 페이지 흐름 & 미디어/도형/차트/수식/각주 삽입 */}
          <section className="insp-section">
            <div className="insp-label">페이지 흐름 (더 보기)</div>
            <label className="insp-check" style={{ marginTop: 0 }}>
              <input
                type="checkbox"
                checked={currentPageBreakBefore}
                onChange={(e) => editor.chain().focus().setPageBreakBefore(e.target.checked).run()}
              />
              <span>이 단락 앞에서 새 페이지 시작</span>
            </label>
            <label className="insp-check">
              <input
                type="checkbox"
                checked={currentKeepTogether}
                onChange={(e) => editor.chain().focus().setKeepLinesTogether(e.target.checked).run()}
              />
              <span>단락 내 모든 줄을 같은 페이지에 유지</span>
            </label>
          </section>

          <section className="insp-section">
            <div className="insp-label">미디어 · 도형 · 차트 · 수식 · 각주</div>
            <div className="insp-chip-row">
              <button type="button" onClick={onInsertImage}>
                <ImagePlus size={12} /> 이미지
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().insertShapeBlock({ kind: 'rounded', label: '강조 박스' }).run()}
              >
                <Shapes size={12} /> 도형
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().insertChartBlock({ chartType: 'bar' }).run()}
              >
                <BarChart3 size={12} /> 차트
              </button>
              <button type="button" onClick={onInsertEquation}>
                <Sigma size={12} /> 수식
              </button>
              <button type="button" onClick={onInsertFootnote}>
                <BookMarked size={12} /> 각주
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ────────────────── 포맷 > 표 (Apple Pages 표 스타일 · 구조 · 행/열 · 너비/정렬) ────────────────── */}
      {activeTab === 'format' && formatSubTab === 'table' && editor && (
        <div className="inspector-body">
          {/* 새 표 삽입 (행×열 지정 + 스타일 선택) */}
          {!inTable && (
            <section className="insp-section">
              <div className="insp-label">새 표 만들기 (행 × 열)</div>
              <div className="insp-two-col">
                <div>
                  <span className="insp-sub-label">행 (Rows)</span>
                  <div className="insp-stepper small">
                    <button type="button" onClick={() => setNewRows((r) => Math.max(1, r - 1))}>
                      <Minus size={10} />
                    </button>
                    <span className="insp-stepper-val">{newRows}행</span>
                    <button type="button" onClick={() => setNewRows((r) => Math.min(20, r + 1))}>
                      <Plus size={10} />
                    </button>
                  </div>
                </div>
                <div>
                  <span className="insp-sub-label">열 (Cols)</span>
                  <div className="insp-stepper small">
                    <button type="button" onClick={() => setNewCols((c) => Math.max(1, c - 1))}>
                      <Minus size={10} />
                    </button>
                    <span className="insp-stepper-val">{newCols}열</span>
                    <button type="button" onClick={() => setNewCols((c) => Math.min(12, c + 1))}>
                      <Plus size={10} />
                    </button>
                  </div>
                </div>
              </div>

              <label className="insp-check">
                <input
                  type="checkbox"
                  checked={newHeaderRow}
                  onChange={(e) => setNewHeaderRow(e.target.checked)}
                />
                <span>머리글 행 포함</span>
              </label>

              <div className="insp-sub-label" style={{ marginTop: '10px' }}>
                Apple Pages 표 스타일 프리셋
              </div>
              <div className="insp-table-theme-grid">
                {TABLE_THEMES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`insp-table-theme-card ${newTableTheme === t.key ? 'active' : ''}`}
                    onClick={() => setNewTableTheme(t.key)}
                  >
                    <span
                      className="insp-table-theme-preview"
                      style={{ borderColor: t.border }}
                    >
                      <span style={{ background: t.headBg, color: t.headInk }}>Aa</span>
                      <span style={{ background: '#ffffff' }} />
                    </span>
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="primary-button"
                style={{ width: '100%', height: '32px', fontSize: '12px', marginTop: '10px' }}
                onClick={insertCustomTable}
              >
                <Table size={13} /> {newRows}×{newCols} 표 삽입
              </button>
              <p className="insp-hint-note">
                표 안을 클릭하면 스타일·격자선·행/열·열 너비·셀 병합 및 색상을 세밀하게 편집할 수 있습니다.
              </p>
            </section>
          )}

          {/* 표 선택 시 Apple Pages 표 인스펙터 */}
          {inTable && (
            <>
              <section className="insp-section">
                <div className="insp-label">표 스타일 (Apple Pages 프리셋)</div>
                <div className="insp-table-theme-grid">
                  {TABLE_THEMES.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      className={`insp-table-theme-card ${activeTableTheme === t.key ? 'active' : ''}`}
                      onClick={() =>
                        editor
                          .chain()
                          .focus()
                          .setTableStyleAttr({
                            tableTheme: t.key,
                            borderPreset: t.key === 'minimal' ? 'horizontal' : activeBorderPreset
                          })
                          .run()
                      }
                    >
                      <span className="insp-table-theme-preview" style={{ borderColor: t.border }}>
                        <span style={{ background: t.headBg, color: t.headInk }}>Aa</span>
                        <span style={{ background: '#ffffff' }} />
                      </span>
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-label">머리글 및 행 색상</div>
                <div className="insp-chip-row">
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().toggleHeaderRow().run()}
                  >
                    <Rows3 size={12} /> 머리글 행 전환
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().toggleHeaderColumn().run()}
                  >
                    <Columns3 size={12} /> 머리글 열 전환
                  </button>
                </div>
                <label className="insp-check">
                  <input
                    type="checkbox"
                    checked={activeTableZebra}
                    onChange={(e) =>
                      editor.chain().focus().setTableStyleAttr({ zebra: e.target.checked }).run()
                    }
                  />
                  <span>교차 행 색상 (얼룩말 줄무늬)</span>
                </label>
              </section>

              <section className="insp-section">
                <div className="insp-label">행 및 열 삽입 · 삭제</div>
                <div className="insp-chip-row">
                  <button type="button" onClick={() => editor.chain().focus().addRowBefore().run()}>
                    <ArrowUpToLine size={11} /> 위에 행 +
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>
                    <ArrowDownToLine size={11} /> 아래 행 +
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().deleteRow().run()}>
                    행 삭제
                  </button>
                </div>
                <div className="insp-chip-row" style={{ marginTop: '5px' }}>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().addColumnBefore().run()}
                  >
                    <ArrowLeftToLine size={11} /> 왼쪽 열 +
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().addColumnAfter().run()}
                  >
                    <ArrowRightToLine size={11} /> 오른쪽 열 +
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()}>
                    열 삭제
                  </button>
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-label">격자선 · 표 너비 · 정렬</div>
                <div className="insp-sub-label">격자선 표시</div>
                <div className="insp-seg full">
                  {(
                    [
                      ['all', '전체'],
                      ['horizontal', '가로만'],
                      ['outer', '외곽만'],
                      ['none', '없음']
                    ] as Array<[TableBorderPreset, string]>
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      className={activeBorderPreset === preset ? 'active' : ''}
                      onClick={() =>
                        editor.chain().focus().setTableStyleAttr({ borderPreset: preset }).run()
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="insp-sub-label" style={{ marginTop: '8px' }}>
                  표 너비
                </div>
                <div className="insp-seg full">
                  {(['100%', '85%', '70%', 'auto'] as TableWidthPreset[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className={activeTableWidth === w ? 'active' : ''}
                      onClick={() => editor.chain().focus().setTableStyleAttr({ tableWidth: w }).run()}
                    >
                      {w === 'auto' ? '자동' : w}
                    </button>
                  ))}
                </div>

                <div className="insp-sub-label" style={{ marginTop: '8px' }}>
                  표 가로 정렬
                </div>
                <div className="insp-seg full">
                  {(
                    [
                      ['left', '왼쪽'],
                      ['center', '가운데'],
                      ['right', '오른쪽']
                    ] as Array<[TableAlignPreset, string]>
                  ).map(([align, label]) => (
                    <button
                      key={align}
                      type="button"
                      className={activeTableAlign === align ? 'active' : ''}
                      onClick={() =>
                        editor.chain().focus().setTableStyleAttr({ tableAlign: align }).run()
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-row-head">
                  <span className="insp-label">열 너비 · 셀 여백</span>
                  <button
                    type="button"
                    className="insp-link-btn"
                    onClick={() => editor.chain().focus().distributeTableColumns().run()}
                  >
                    <Grid2x2 size={10} /> 열 균등 배분
                  </button>
                </div>

                <div className="insp-control-row">
                  <span className="insp-sub-label">현재 열 너비</span>
                  <div className="insp-stepper small">
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(50, (activeColWidth ?? colWidthInput) - 15)
                        setColWidthInput(next)
                        editor.chain().focus().setActiveColumnWidth(next).run()
                      }}
                    >
                      <Minus size={10} />
                    </button>
                    <span className="insp-stepper-val">
                      {activeColWidth ? `${activeColWidth}px` : '자동'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(520, (activeColWidth ?? colWidthInput) + 15)
                        setColWidthInput(next)
                        editor.chain().focus().setActiveColumnWidth(next).run()
                      }}
                    >
                      <Plus size={10} />
                    </button>
                  </div>
                </div>

                <div className="insp-control-row">
                  <span className="insp-sub-label">표 전체 셀 여백</span>
                  <div className="insp-chip-row" style={{ marginTop: 0 }}>
                    {[
                      [4, '좁게'],
                      [8, '보통'],
                      [13, '넓게']
                    ].map(([pad, label]) => (
                      <button
                        key={String(pad)}
                        type="button"
                        className={activeTableCellPad === pad ? 'active' : ''}
                        onClick={() =>
                          editor
                            .chain()
                            .focus()
                            .setTableStyleAttr({ cellPadding: Number(pad) })
                            .run()
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  className="secondary-button"
                  style={{
                    width: '100%',
                    height: '29px',
                    fontSize: '11.5px',
                    marginTop: '10px',
                    color: '#a8432f',
                    borderColor: '#e2c5be'
                  }}
                  onClick={() => editor.chain().focus().deleteTable().run()}
                >
                  <Trash2 size={12} /> 이 표 삭제
                </button>
              </section>
            </>
          )}
        </div>
      )}

      {/* ────────────────── 포맷 > 셀 (Apple Pages 셀 병합·채우기·테두리·세로 정렬·여백) ────────────────── */}
      {activeTab === 'format' && formatSubTab === 'cell' && editor && (
        <div className="inspector-body">
          {!inTable ? (
            <section className="insp-section">
              <div className="insp-label">셀 서식</div>
              <p className="insp-hint-note">
                표 안의 셀을 클릭하거나 여러 셀을 드래그해 선택하면 셀 병합·분할, 배경 채우기, 세로 정렬, 셀 테두리, 셀 여백을 세밀하게 조정할 수 있습니다.
              </p>
              <button
                type="button"
                className="secondary-button"
                style={{ width: '100%', height: '30px', fontSize: '12px', marginTop: '8px' }}
                onClick={() => onFormatSubTabChange('table')}
              >
                <Table size={12} /> 새 표 만들기로 이동
              </button>
            </section>
          ) : (
            <>
              <section className="insp-section">
                <div className="insp-label">셀 병합 · 분할</div>
                <div className="insp-two-col">
                  <button
                    type="button"
                    className="secondary-button small"
                    onClick={() => editor.chain().focus().mergeCells().run()}
                  >
                    <Merge size={12} /> 셀 병합
                  </button>
                  <button
                    type="button"
                    className="secondary-button small"
                    onClick={() => editor.chain().focus().splitCell().run()}
                  >
                    <Split size={12} /> 셀 분할
                  </button>
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-label">셀 세로 정렬</div>
                <div className="insp-seg full">
                  <button
                    type="button"
                    className={activeCellVAlign === 'top' ? 'active' : ''}
                    onClick={() => setCellAttr('verticalAlign', 'top')}
                    title="위쪽 정렬"
                  >
                    <AlignVerticalJustifyStart size={13} /> 위쪽
                  </button>
                  <button
                    type="button"
                    className={activeCellVAlign === 'middle' ? 'active' : ''}
                    onClick={() => setCellAttr('verticalAlign', 'middle')}
                    title="세로 가운데 정렬"
                  >
                    <AlignVerticalJustifyCenter size={13} /> 가운데
                  </button>
                  <button
                    type="button"
                    className={activeCellVAlign === 'bottom' ? 'active' : ''}
                    onClick={() => setCellAttr('verticalAlign', 'bottom')}
                    title="아래쪽 정렬"
                  >
                    <AlignVerticalJustifyEnd size={13} /> 아래쪽
                  </button>
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-row-head">
                  <span className="insp-label">셀 채우기 (배경색)</span>
                  <button
                    type="button"
                    className="insp-link-btn"
                    onClick={() => setCellAttr('backgroundColor', null)}
                  >
                    채우기 없음
                  </button>
                </div>
                <div className="insp-swatches" style={{ flexWrap: 'wrap', gap: '6px' }}>
                  {CELL_FILL_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`insp-swatch ${activeCellBg?.toLowerCase() === hex ? 'active' : ''}`}
                      style={{ backgroundColor: hex, width: '20px', height: '20px' }}
                      onClick={() => setCellAttr('backgroundColor', hex)}
                      title={hex}
                    />
                  ))}
                  <input
                    type="color"
                    className="insp-color-input"
                    value={activeCellBg || '#f7f3ea'}
                    onChange={(e) => setCellAttr('backgroundColor', e.target.value)}
                    title="사용자 지정 배경색"
                  />
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-row-head">
                  <span className="insp-label">셀 테두리</span>
                  <button
                    type="button"
                    className="insp-link-btn"
                    onClick={() => {
                      setCellAttr('borderStyle', null)
                      setCellAttr('borderWidth', null)
                      setCellAttr('borderColor', null)
                    }}
                  >
                    기본 테두리
                  </button>
                </div>

                <div className="insp-control-row">
                  <span className="insp-sub-label">선 스타일</span>
                  <select
                    className="insp-select"
                    style={{ width: '115px', height: '26px', fontSize: '11px' }}
                    value={activeCellBorderStyle}
                    onChange={(e) =>
                      setCellAttr('borderStyle', e.target.value as CellBorderStyle)
                    }
                  >
                    <option value="solid">실선</option>
                    <option value="dashed">파선</option>
                    <option value="dotted">점선</option>
                    <option value="double">이중선</option>
                    <option value="none">테두리 없음</option>
                  </select>
                </div>

                <div className="insp-control-row">
                  <span className="insp-sub-label">선 굵기</span>
                  <div className="insp-chip-row" style={{ marginTop: 0 }}>
                    {[0.5, 1, 1.5, 2, 3].map((w) => (
                      <button
                        key={w}
                        type="button"
                        className={Math.abs(activeCellBorderWidth - w) < 0.1 ? 'active' : ''}
                        onClick={() => setCellAttr('borderWidth', w)}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="insp-control-row">
                  <span className="insp-sub-label">테두리 색상</span>
                  <div className="insp-swatches">
                    {BORDER_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`insp-swatch ${activeCellBorderColor === hex ? 'active' : ''}`}
                        style={{ backgroundColor: hex }}
                        onClick={() => setCellAttr('borderColor', hex)}
                      />
                    ))}
                    <input
                      type="color"
                      className="insp-color-input"
                      value={activeCellBorderColor}
                      onChange={(e) => setCellAttr('borderColor', e.target.value)}
                    />
                  </div>
                </div>
              </section>

              <section className="insp-section">
                <div className="insp-control-row" style={{ marginTop: 0 }}>
                  <span className="insp-label" style={{ marginBottom: 0 }}>
                    셀 안쪽 여백
                  </span>
                  <div className="insp-stepper small">
                    <button
                      type="button"
                      onClick={() => setCellAttr('cellPadding', Math.max(2, activeCellPad - 2))}
                    >
                      <Minus size={10} />
                    </button>
                    <span className="insp-stepper-val">{activeCellPad}px</span>
                    <button
                      type="button"
                      onClick={() => setCellAttr('cellPadding', Math.min(24, activeCellPad + 2))}
                    >
                      <Plus size={10} />
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* ────────────────── 탭 2: 문서 인스펙터 (Apple Pages 용지 · 방향 · 여백 · 머리말/꼬리말 · 프린트) ────────────────── */}
      {activeTab === 'document' && (
        <div className="inspector-body">
          <section className="insp-section">
            <div className="insp-label">프린터 및 페이지 크기</div>
            <select
              className="insp-select"
              value={pageSetup.paperSize}
              onChange={(e) => onPageSetupChange({ paperSize: e.target.value as PaperSizeKey })}
            >
              {(Object.keys(PAPER_MM) as PaperSizeKey[]).map((key) => (
                <option key={key} value={key}>
                  {PAPER_MM[key].label}
                </option>
              ))}
            </select>

            <div className="insp-seg full" style={{ marginTop: '8px' }}>
              <button
                type="button"
                className={pageSetup.orientation === 'portrait' ? 'active' : ''}
                onClick={() => onPageSetupChange({ orientation: 'portrait' })}
              >
                세로 방향
              </button>
              <button
                type="button"
                className={pageSetup.orientation === 'landscape' ? 'active' : ''}
                onClick={() => onPageSetupChange({ orientation: 'landscape' })}
              >
                가로 방향
              </button>
            </div>
          </section>

          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">문서 여백 (mm)</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    onPageSetupChange({
                      marginTop: 14,
                      marginBottom: 14,
                      marginLeft: 14,
                      marginRight: 14
                    })
                  }
                >
                  좁게
                </button>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    onPageSetupChange({
                      marginTop: 22,
                      marginBottom: 22,
                      marginLeft: 24,
                      marginRight: 24
                    })
                  }
                >
                  표준
                </button>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    onPageSetupChange({
                      marginTop: 30,
                      marginBottom: 30,
                      marginLeft: 34,
                      marginRight: 34
                    })
                  }
                >
                  넓게
                </button>
              </div>
            </div>

            <div className="insp-two-col">
              <div>
                <span className="insp-sub-label">위쪽</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginTop: Math.max(5, pageSetup.marginTop - 2) })
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{pageSetup.marginTop}mm</span>
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginTop: Math.min(60, pageSetup.marginTop + 2) })
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div>
                <span className="insp-sub-label">아래쪽</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginBottom: Math.max(5, pageSetup.marginBottom - 2) })
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{pageSetup.marginBottom}mm</span>
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginBottom: Math.min(60, pageSetup.marginBottom + 2) })
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div>
                <span className="insp-sub-label">왼쪽</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginLeft: Math.max(5, pageSetup.marginLeft - 2) })
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{pageSetup.marginLeft}mm</span>
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginLeft: Math.min(60, pageSetup.marginLeft + 2) })
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div>
                <span className="insp-sub-label">오른쪽</span>
                <div className="insp-stepper small">
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginRight: Math.max(5, pageSetup.marginRight - 2) })
                    }
                  >
                    <Minus size={10} />
                  </button>
                  <span className="insp-stepper-val">{pageSetup.marginRight}mm</span>
                  <button
                    type="button"
                    onClick={() =>
                      onPageSetupChange({ marginRight: Math.min(60, pageSetup.marginRight + 2) })
                    }
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="insp-section">
            <div className="insp-label">머리말 · 꼬리말 · 쪽 번호</div>
            <input
              type="text"
              className="insp-input"
              value={pageSetup.headerText}
              onChange={(e) => onPageSetupChange({ headerText: e.target.value })}
              placeholder="머리말 텍스트 (예: 문서 제목)"
            />
            <input
              type="text"
              className="insp-input"
              style={{ marginTop: '6px' }}
              value={pageSetup.footerText}
              onChange={(e) => onPageSetupChange({ footerText: e.target.value })}
              placeholder="꼬리말 텍스트"
            />
            <label className="insp-check">
              <input
                type="checkbox"
                checked={pageSetup.showPageNumbers}
                onChange={(e) => onPageSetupChange({ showPageNumbers: e.target.checked })}
              />
              <span>페이지 하단에 쪽 번호 표시</span>
            </label>
          </section>

          <section className="insp-section">
            <div className="insp-label">페이지 배경색 (섹션 배경)</div>
            <div className="insp-swatches" style={{ flexWrap: 'wrap', gap: '6px' }}>
              {['#fffdf8', '#ffffff', '#fcf8ee', '#f6f7f9', '#f2f9f5', '#f7f4fc'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`insp-swatch ${(pageSetup.pageBgColor || '#fffdf8').toLowerCase() === hex ? 'active' : ''}`}
                  style={{ backgroundColor: hex, width: '22px', height: '22px' }}
                  onClick={() => onPageSetupChange({ pageBgColor: hex })}
                  title={hex}
                />
              ))}
              <input
                type="color"
                className="insp-color-input"
                value={pageSetup.pageBgColor || '#fffdf8'}
                onChange={(e) => onPageSetupChange({ pageBgColor: e.target.value })}
                title="사용자 지정 용지 배경색"
              />
            </div>
          </section>

          <section className="insp-section">
            <div className="insp-label">보기 및 페이지 표시</div>
            <div className="insp-seg full">
              <button
                type="button"
                className={pageSetup.viewMode === 'paged' ? 'active' : ''}
                onClick={() => onPageSetupChange({ viewMode: 'paged' })}
              >
                페이지 단위 보기
              </button>
              <button
                type="button"
                className={pageSetup.viewMode === 'continuous' ? 'active' : ''}
                onClick={() => onPageSetupChange({ viewMode: 'continuous' })}
              >
                연속 보기
              </button>
            </div>

            <label className="insp-check">
              <input
                type="checkbox"
                checked={pageSetup.showRuler}
                onChange={(e) => onPageSetupChange({ showRuler: e.target.checked })}
              />
              <span>상단 눈금자 표시 (⌘R)</span>
            </label>
            <label className="insp-check">
              <input
                type="checkbox"
                checked={pageSetup.showThumbnails}
                onChange={(e) => onPageSetupChange({ showThumbnails: e.target.checked })}
              />
              <span>왼쪽 탐색 사이드바 표시 (축소판·목차·책갈피·메모)</span>
            </label>

            <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
              <button
                type="button"
                className="primary-button"
                style={{ flex: 1, height: '32px', fontSize: '12px' }}
                onClick={onPrint}
              >
                <Printer size={13} /> 프린트… (⌘P)
              </button>
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1, height: '32px', fontSize: '12px' }}
                onClick={onEnterReading}
              >
                <BookOpen size={13} /> 책 보기
              </button>
            </div>
            <button
              type="button"
              className="secondary-button"
              style={{ width: '100%', height: '30px', fontSize: '11.5px', marginTop: '6px' }}
              onClick={onExportEpub}
            >
              <BookMarked size={13} /> EPUB 전자책 내보내기 (Apple Books)
            </button>
          </section>
        </div>
      )}

      {/* ────────────────── 탭 3: 유니버설 AI 인스펙터 ────────────────── */}
      {activeTab === 'ai' && (
        <div className="inspector-ai-host">
          <AIPanel
            open={true}
            embedded={true}
            settings={aiSettings}
            request={aiRequest}
            getSelection={getSelection}
            getDocumentText={getDocumentText}
            hasSelection={hasSelection}
            onInsert={onInsertAi}
            onUpdateSettings={onUpdateAiSettings}
            onOpenSettings={onOpenAiSettings}
            onClose={onClose}
            onToast={onToast}
          />
        </div>
      )}
    </aside>
  )
}
