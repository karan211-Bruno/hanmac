import type { Editor } from '@tiptap/core'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  Columns3,
  FileText,
  Highlighter,
  Italic,
  Languages,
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
  type PageSetupConfig,
  type PaperSizeKey
} from '../../../shared/pageSetup'
import type { AiPublicSettings, AiSettingsPatch } from '../../../shared/types'
import type { AiAction } from '../lib/ai'
import type { FontOption } from '../lib/fonts'
import { AIPanel } from './AIPanel'

export type InspectorTab = 'format' | 'document' | 'ai'

interface Props {
  open: boolean
  activeTab: InspectorTab
  onTabChange: (tab: InspectorTab) => void
  onClose: () => void
  editor: Editor | null
  fonts: FontOption[]
  pageSetup: PageSetupConfig
  onPageSetupChange: (patch: Partial<PageSetupConfig>) => void
  onPrint: () => void
  onEnterReading: () => void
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

export function PagesInspector({
  open,
  activeTab,
  onTabChange,
  onClose,
  editor,
  fonts,
  pageSetup,
  onPageSetupChange,
  onPrint,
  onEnterReading,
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
  const currentHighlight =
    (editor?.getAttributes('highlight').color as string | undefined) ?? '#fff1a8'

  const currentLineHeight = parsePx(blockAttrs.lineHeight, 1.9)
  const currentSpaceBefore = parsePx(blockAttrs.spaceBefore, 0)
  const currentSpaceAfter = parsePx(blockAttrs.spaceAfter, 6)
  const currentFirstLine = parsePx(blockAttrs.firstLineIndent, 0)
  const currentLeftIndent = parsePx(blockAttrs.leftIndent, 0)
  const currentRightIndent = parsePx(blockAttrs.rightIndent, 0)
  const inTable = Boolean(editor?.isActive('table'))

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

      {/* 탭 1: 포맷 인스펙터 (Apple Pages 텍스트·서체·자간·문단 상세) */}
      {activeTab === 'format' && editor && (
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

          {/* 문단 간격 (행간 · 문단 앞 · 문단 뒤) */}
          <section className="insp-section">
            <div className="insp-row-head">
              <span className="insp-label">간격 (행간 · 문단)</span>
              <button
                type="button"
                className="insp-link-btn"
                onClick={() => editor.chain().focus().resetParagraphStyle().run()}
                title="문단 간격·들여쓰기 초기화"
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

          {/* 들여쓰기 (첫 줄 · 왼쪽 · 오른쪽) */}
          <section className="insp-section">
            <div className="insp-label">들여쓰기</div>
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

          {/* 일본어 요미카타 · 목록 · 표 */}
          <section className="insp-section">
            <div className="insp-label">목록 · 요미카타 · 표</div>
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
              <button
                type="button"
                onClick={() =>
                  editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
                }
              >
                <Table size={12} /> 표 삽입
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

            {inTable && (
              <div className="insp-table-tools">
                <div className="insp-sub-label" style={{ marginBottom: '5px' }}>
                  표 편집 (선택된 표)
                </div>
                <div className="insp-chip-row">
                  <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>
                    <Rows3 size={11} /> 행 추가
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>
                    <Columns3 size={11} /> 열 추가
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().mergeCells().run()}>
                    <Merge size={11} /> 병합
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().splitCell().run()}>
                    <Split size={11} /> 분할
                  </button>
                  <button type="button" onClick={() => editor.chain().focus().deleteTable().run()}>
                    <Trash2 size={11} /> 표 삭제
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 탭 2: 문서 인스펙터 (Apple Pages 용지 · 방향 · 여백 · 머리말/꼬리말 · 프린트) */}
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
                    onPageSetupChange({ marginTop: 14, marginBottom: 14, marginLeft: 14, marginRight: 14 })
                  }
                >
                  좁게
                </button>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    onPageSetupChange({ marginTop: 22, marginBottom: 22, marginLeft: 24, marginRight: 24 })
                  }
                >
                  표준
                </button>
                <button
                  type="button"
                  className="insp-link-btn"
                  onClick={() =>
                    onPageSetupChange({ marginTop: 30, marginBottom: 30, marginLeft: 34, marginRight: 34 })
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
              <span>왼쪽 페이지 축소판 표시 (⌥⌘P)</span>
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
          </section>
        </div>
      )}

      {/* 탭 3: 유니버설 AI 인스펙터 */}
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
