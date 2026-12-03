import {
  BookOpen,
  Download,
  FileCode2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderOpen,
  Globe,
  Paintbrush,
  PanelLeft,
  Printer,
  Save,
  Settings,
  Sparkles
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ExportKind, FileKind, MenuActionType } from '../../../shared/types'
import type { InspectorTab } from './PagesInspector'

interface Props {
  name: string
  kind: FileKind
  dirty: boolean
  path: string | null
  inspectorOpen: boolean
  inspectorTab: InspectorTab
  thumbnailsOpen: boolean
  readingMode: boolean
  zoom: number
  onZoomChange: (zoom: number) => void
  onMenuAction: (type: MenuActionType) => void
  onNew: () => void
  onOpen: () => void
  onOpenCloud: () => void
  onSave: () => void
  onSaveAsHwpx: () => void
  onSaveAsDocx: () => void
  onExport: (kind: ExportKind) => void
  onToggleReading: () => void
  onToggleThumbnails: () => void
  onToggleInspectorTab: (tab: InspectorTab) => void
  onSettings: () => void
}

const KIND_LABEL: Record<FileKind, string> = {
  too: 'Too',
  hwp: 'HWP',
  hwpx: 'HWPX',
  docx: 'DOCX',
  doc: 'DOC',
  pub: 'PUB',
  gdoc: '구글독스',
  rtf: 'RTF',
  html: 'HTML',
  text: 'TXT',
  markdown: 'MD',
  new: '새 문서'
}

type PagesMenuKey = 'file' | 'edit' | 'insert' | 'format' | 'view' | null

export function Titlebar({
  name,
  kind,
  dirty,
  path,
  inspectorOpen,
  inspectorTab,
  thumbnailsOpen,
  readingMode,
  zoom,
  onZoomChange,
  onMenuAction,
  onNew,
  onOpen,
  onOpenCloud,
  onSave,
  onSaveAsHwpx,
  onSaveAsDocx,
  onExport,
  onToggleReading,
  onToggleThumbnails,
  onToggleInspectorTab,
  onSettings
}: Props) {
  const [exportOpen, setExportOpen] = useState(false)
  const [activeMenu, setActiveMenu] = useState<PagesMenuKey>(null)
  const exportRef = useRef<HTMLDivElement>(null)
  const menuBarRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!exportOpen && !activeMenu) return
    const onPointerDown = (event: MouseEvent): void => {
      if (exportOpen && !exportRef.current?.contains(event.target as Node)) {
        setExportOpen(false)
      }
      if (activeMenu && !menuBarRef.current?.contains(event.target as Node)) {
        setActiveMenu(null)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [exportOpen, activeMenu])

  const runAction = (type: MenuActionType): void => {
    setActiveMenu(null)
    onMenuAction(type)
  }

  const toggleMenu = (key: Exclude<PagesMenuKey, null>): void => {
    setActiveMenu((prev) => (prev === key ? null : key))
  }

  const zoomPercent = Math.round(zoom * 100)
  const zoomPresets = [50, 75, 100, 125, 150, 200, 250, 300]
  const zoomOptions = Array.from(new Set([...zoomPresets, zoomPercent])).sort((a, b) => a - b)

  return (
    <header className="titlebar">
      <div className="app-mark" aria-hidden="true">
        T
      </div>

      {/* Apple Pages 스타일 인앱 메뉴 바 */}
      <nav
        className="pages-menubar"
        ref={menuBarRef}
        aria-label="Pages 스타일 메뉴"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2px',
          marginRight: '8px',
          WebkitAppRegion: 'no-drag'
        } as React.CSSProperties}
      >
        {/* 파일 */}
        <div className="tool-menu-wrap">
          <button
            type="button"
            className={activeMenu === 'file' ? 'active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: '12px', fontWeight: 500 }}
            onClick={() => toggleMenu('file')}
          >
            파일
          </button>
          {activeMenu === 'file' && (
            <div className="tool-menu" style={{ left: 0, right: 'auto', minWidth: '220px' }}>
              <button type="button" onClick={() => runAction('new')}>
                신규 <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘N</span>
              </button>
              <button type="button" onClick={() => runAction('open')}>
                열기… <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘O</span>
              </button>
              <button type="button" onClick={() => runAction('open-gdoc')}>
                구글독스 파일 열기 (Finder)…
              </button>
              <button type="button" onClick={() => runAction('open-url')}>
                구글독스 · 온라인 문서 URL…{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⇧⌘O</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('save')}>
                저장 (.Too)… <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘S</span>
              </button>
              <button type="button" onClick={() => runAction('save-as')}>
                별도 저장 (.Too)…{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⇧⌘S</span>
              </button>
              <button type="button" onClick={() => runAction('duplicate')}>
                복제
              </button>
              <div className="tool-menu-separator" />
              <div
                style={{
                  padding: '4px 10px 2px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  opacity: 0.6
                }}
              >
                다른 포맷으로 저장하기
              </div>
              <button type="button" onClick={() => runAction('export-hwp')}>
                HWP (한글 .hwp)…
              </button>
              <button type="button" onClick={() => runAction('export-hwpx')}>
                HWPX (한글 표준 .hwpx)…
              </button>
              <button type="button" onClick={() => runAction('export-doc')}>
                DOC (Word 97-2004 .doc)…
              </button>
              <button type="button" onClick={() => runAction('export-docx')}>
                DOCX (Microsoft Word .docx)…
              </button>
              <button type="button" onClick={() => runAction('export-gdoc')}>
                구글독스 (Google Docs)…
              </button>
              <button type="button" onClick={() => runAction('export-pages')}>
                맥 페이지스 (Apple Pages)…
              </button>
              <button type="button" onClick={() => runAction('export-pub')}>
                Microsoft Publisher (.pub)…
              </button>
              <button type="button" onClick={() => runAction('export-epub')}>
                EPUB 전자책 (.epub · Apple Books)…
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('export-pdf')}>
                PDF…
              </button>
              <button type="button" onClick={() => runAction('export-html')}>
                웹 페이지 (HTML)…
              </button>
              <button type="button" onClick={() => runAction('export-markdown')}>
                Markdown…
              </button>
              <button type="button" onClick={() => runAction('export-text')}>
                일반 텍스트 (TXT)…
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('print')}>
                프린트… <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘P</span>
              </button>
            </div>
          )}
        </div>

        {/* 편집 */}
        <div className="tool-menu-wrap">
          <button
            type="button"
            className={activeMenu === 'edit' ? 'active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: '12px', fontWeight: 500 }}
            onClick={() => toggleMenu('edit')}
          >
            편집
          </button>
          {activeMenu === 'edit' && (
            <div className="tool-menu" style={{ left: 0, right: 'auto', minWidth: '190px' }}>
              <button type="button" onClick={() => runAction('undo')}>
                실행 취소 <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘Z</span>
              </button>
              <button type="button" onClick={() => runAction('redo')}>
                실행 복귀{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⇧⌘Z</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('find-replace')}>
                찾기 및 바꾸기…{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘F</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('uppercase')}>
                변환: 대문자로 만들기
              </button>
              <button type="button" onClick={() => runAction('lowercase')}>
                변환: 소문자로 만들기
              </button>
              <button type="button" onClick={() => runAction('capitalize')}>
                변환: 대문자로 시작
              </button>
            </div>
          )}
        </div>

        {/* 삽입 */}
        <div className="tool-menu-wrap">
          <button
            type="button"
            className={activeMenu === 'insert' ? 'active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: '12px', fontWeight: 500 }}
            onClick={() => toggleMenu('insert')}
          >
            삽입
          </button>
          {activeMenu === 'insert' && (
            <div className="tool-menu" style={{ left: 0, right: 'auto', minWidth: '215px' }}>
              <button type="button" onClick={() => runAction('insert-page-break')}>
                페이지 나누기{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘↩</span>
              </button>
              <button type="button" onClick={() => runAction('insert-column-break')}>
                단 나누기 (다음 단으로)
              </button>
              <button type="button" onClick={() => runAction('insert-rule')}>
                구분선 (수평선)
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('insert-columns-2')}>
                2단 구역 삽입
              </button>
              <button type="button" onClick={() => runAction('insert-columns-3')}>
                3단 구역 삽입
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('insert-table')}>
                표 삽입 <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌥⌘T</span>
              </button>
              <button type="button" onClick={() => runAction('inspector-table')}>
                표 · 셀 상세 설정…
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('insert-image')}>
                이미지 삽입…
              </button>
              <button type="button" onClick={() => runAction('insert-shape')}>
                도형 삽입
              </button>
              <button type="button" onClick={() => runAction('insert-chart')}>
                차트 삽입 (막대 · 원형 · 꺾은선)
              </button>
              <button type="button" onClick={() => runAction('insert-equation')}>
                수식 삽입…
              </button>
              <button type="button" onClick={() => runAction('insert-footnote')}>
                각주 삽입…
              </button>
              <button type="button" onClick={() => runAction('add-bookmark')}>
                현재 위치 책갈피 추가
              </button>
              <button type="button" onClick={() => runAction('link')}>
                링크… <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘K</span>
              </button>
              <button type="button" onClick={() => runAction('blockquote')}>
                인용 블록
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('insert-datetime')}>
                날짜 및 시간
              </button>
            </div>
          )}
        </div>

        {/* 포맷 */}
        <div className="tool-menu-wrap">
          <button
            type="button"
            className={activeMenu === 'format' ? 'active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: '12px', fontWeight: 500 }}
            onClick={() => toggleMenu('format')}
          >
            포맷
          </button>
          {activeMenu === 'format' && (
            <div className="tool-menu" style={{ left: 0, right: 'auto', minWidth: '210px' }}>
              <button type="button" onClick={() => runAction('bold')}>
                서체: 볼드체{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘B</span>
              </button>
              <button type="button" onClick={() => runAction('italic')}>
                서체: 이탤릭체{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘I</span>
              </button>
              <button type="button" onClick={() => runAction('underline')}>
                서체: 밑줄체{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘U</span>
              </button>
              <button type="button" onClick={() => runAction('strike')}>
                서체: 취소선{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⇧⌘X</span>
              </button>
              <button type="button" onClick={() => runAction('font-larger')}>
                서체: 크게
              </button>
              <button type="button" onClick={() => runAction('font-smaller')}>
                서체: 작게
              </button>
              <div className="tool-menu-separator" />
              <button
                type="button"
                onClick={() => runAction('furigana-auto')}
                style={{ fontWeight: 600, color: '#9d3a27' }}
              >
                요미카타(문자읽기) 위에 표시
              </button>
              <button type="button" onClick={() => runAction('furigana-edit')}>
                요미카타(문자읽기) 직접 입력/수정…
              </button>
              <button type="button" onClick={() => runAction('furigana-clear')}>
                요미카타(문자읽기) 지우기
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('align-left')}>
                텍스트: 왼쪽 정렬
              </button>
              <button type="button" onClick={() => runAction('align-center')}>
                텍스트: 가운데 정렬
              </button>
              <button type="button" onClick={() => runAction('align-right')}>
                텍스트: 오른쪽 정렬
              </button>
              <button type="button" onClick={() => runAction('align-justify')}>
                텍스트: 좌우 정렬
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('indent-increase')}>
                들여쓰기 단계 증가{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘]</span>
              </button>
              <button type="button" onClick={() => runAction('indent-decrease')}>
                들여쓰기 단계 감소{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘[</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('clear-format')}>
                스타일 및 포맷 지우기
              </button>
            </div>
          )}
        </div>

        {/* 보기 */}
        <div className="tool-menu-wrap">
          <button
            type="button"
            className={activeMenu === 'view' ? 'active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: '12px', fontWeight: 500 }}
            onClick={() => toggleMenu('view')}
          >
            보기
          </button>
          {activeMenu === 'view' && (
            <div className="tool-menu" style={{ left: 0, right: 'auto', minWidth: '225px' }}>
              <button
                type="button"
                onClick={() => runAction('toggle-reading')}
                style={{ fontWeight: 600, color: '#9d3a27' }}
              >
                {readingMode ? '편집 모드로 전환' : '읽기 모드 (책처럼 보기)'}{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⇧⌘R</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('toggle-paged-view')}>
                페이지 단위 보기 / 연속 보기 전환
              </button>
              <button type="button" onClick={() => runAction('toggle-thumbnails')}>
                페이지 축소판 보기 / 가리기{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌥⌘P</span>
              </button>
              <button type="button" onClick={() => runAction('sidebar-toc')}>
                목차 보기 (자동 제목 탐색)
              </button>
              <button type="button" onClick={() => runAction('sidebar-bookmarks')}>
                책갈피 보기
              </button>
              <button type="button" onClick={() => runAction('sidebar-comments')}>
                메모 · 코멘트 패널 보기
              </button>
              <button type="button" onClick={() => runAction('toggle-ruler')}>
                눈금자 보기 / 가리기{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘R</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('toggle-inspector')}>
                오른쪽 인스펙터 열기 / 닫기{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌥⌘I</span>
              </button>
              <button type="button" onClick={() => runAction('toggle-toolbar')}>
                도구 막대 보기 / 가리기
              </button>
              <button type="button" onClick={() => runAction('toggle-statusbar')}>
                단어 수 보기 / 가리기{' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⇧⌘W</span>
              </button>
              <div className="tool-menu-separator" />
              <button type="button" onClick={() => runAction('zoom-in')}>
                확대 <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘+</span>
              </button>
              <button type="button" onClick={() => runAction('zoom-out')}>
                축소 <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘-</span>
              </button>
              <button type="button" onClick={() => runAction('zoom-reset')}>
                실제 크기 (100%){' '}
                <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘0</span>
              </button>
            </div>
          )}
        </div>
      </nav>

      <div className="doc-title">
        <span className="doc-name" title={path ?? name}>
          {name}
        </span>
        <span className={`kind-badge ${kind}`}>{KIND_LABEL[kind]}</span>
        {dirty && <span className="dirty-dot" title="저장되지 않은 변경 사항" />}
      </div>

      <div className="titlebar-actions">
        <button
          type="button"
          className={thumbnailsOpen ? 'active' : ''}
          title="페이지 축소판 사이드바 열기/닫기 (⌥⌘P)"
          aria-label="페이지 축소판"
          onClick={onToggleThumbnails}
        >
          <PanelLeft size={15} />
        </button>

        <button
          type="button"
          className={readingMode ? 'active' : ''}
          title={readingMode ? '편집 모드로 전환 (⇧⌘R)' : '책처럼 읽는 보기 모드 (⇧⌘R)'}
          aria-label="읽기 모드 전환"
          onClick={onToggleReading}
          style={{
            width: 'auto',
            padding: '0 9px',
            gap: '5px',
            fontSize: '11.5px',
            fontWeight: 600
          }}
        >
          <BookOpen size={15} />
          <span>{readingMode ? '편집 모드' : '책 보기'}</span>
        </button>

        <select
          className="tool-select"
          value={String(zoomPercent)}
          title="확대/축소 (트랙패드 핀치 지원)"
          aria-label="확대/축소"
          style={{ width: '72px', height: '26px', fontSize: '11.5px' }}
          onChange={(event) => onZoomChange(Number(event.target.value) / 100)}
        >
          {zoomOptions.map((pct) => (
            <option key={pct} value={pct}>
              {pct}%
            </option>
          ))}
        </select>

        <button type="button" title="신규 (⌘N)" aria-label="신규 (⌘N)" onClick={onNew}>
          <FilePlus2 size={16} />
        </button>
        <button type="button" title="열기… (⌘O)" aria-label="열기… (⌘O)" onClick={onOpen}>
          <FolderOpen size={16} />
        </button>
        <button
          type="button"
          title="구글독스 · MS 온라인 문서 열기 (⇧⌘O)"
          aria-label="구글독스 · MS 온라인 문서 열기 (⇧⌘O)"
          onClick={onOpenCloud}
        >
          <Globe size={16} />
        </button>
        <button type="button" title="저장 (.Too, ⌘S)" aria-label="저장 (.Too, ⌘S)" onClick={onSave}>
          <Save size={16} />
        </button>
        <div className="tool-menu-wrap" ref={exportRef}>
          <button
            type="button"
            className={exportOpen ? 'active' : ''}
            title="다른 포맷으로 저장하기"
            aria-label="다른 포맷으로 저장하기"
            onClick={() => setExportOpen((value) => !value)}
          >
            <Download size={16} />
          </button>
          {exportOpen && (
            <div className="tool-menu titlebar-menu">
              <div
                style={{
                  padding: '4px 10px 2px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  opacity: 0.6
                }}
              >
                다른 포맷으로 저장하기
              </div>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('hwp')
                }}
              >
                <Save size={14} /> HWP (한글 .hwp)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onSaveAsHwpx()
                }}
              >
                <Save size={14} /> HWPX (한글 표준 .hwpx)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('doc')
                }}
              >
                <Save size={14} /> DOC (Word 97-2004 .doc)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onSaveAsDocx()
                }}
              >
                <Save size={14} /> DOCX (Microsoft Word .docx)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('gdoc')
                }}
              >
                <Globe size={14} /> 구글독스 (Google Docs)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('pages')
                }}
              >
                <FileText size={14} /> 맥 페이지스 (Apple Pages)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('pub')
                }}
              >
                <FileSpreadsheet size={14} /> Microsoft Publisher (.pub)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('epub')
                }}
              >
                <BookOpen size={14} /> EPUB 전자책 (.epub · Apple Books)…
              </button>
              <div className="tool-menu-separator" />
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('pdf')
                }}
              >
                <FileSpreadsheet size={14} /> PDF…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('html')
                }}
              >
                <FileCode2 size={14} /> 웹 페이지 (HTML)…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('markdown')
                }}
              >
                <FileType2 size={14} /> Markdown…
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onExport('text')
                }}
              >
                <FileText size={14} /> 일반 텍스트 (TXT)…
              </button>
              <div className="tool-menu-separator" />
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  onMenuAction('print')
                }}
              >
                <Printer size={14} /> 프린트… (⌘P)
              </button>
            </div>
          )}
        </div>
        {/* Apple Pages 스타일 오른쪽 인스펙터 토글 버튼 (포맷 | 문서 | AI) */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '2px',
            marginLeft: '4px',
            paddingLeft: '6px',
            borderLeft: '1px solid #dfd8ca'
          }}
        >
          <button
            type="button"
            className={inspectorOpen && inspectorTab === 'format' ? 'active' : ''}
            title="포맷 인스펙터 열기/닫기 (서체 · 자간 · 문단 상세)"
            onClick={() => onToggleInspectorTab('format')}
            style={{ width: 'auto', padding: '0 8px', gap: '4px', fontSize: '11.5px', fontWeight: 600 }}
          >
            <Paintbrush size={13} />
            <span>포맷</span>
          </button>
          <button
            type="button"
            className={inspectorOpen && inspectorTab === 'document' ? 'active' : ''}
            title="문서 인스펙터 열기/닫기 (용지 · 여백 · 페이지 설정)"
            onClick={() => onToggleInspectorTab('document')}
            style={{ width: 'auto', padding: '0 8px', gap: '4px', fontSize: '11.5px', fontWeight: 600 }}
          >
            <FileText size={13} />
            <span>문서</span>
          </button>
          <button
            type="button"
            className={inspectorOpen && inspectorTab === 'ai' ? 'active' : ''}
            title="AI 인스펙터 열기/닫기 (⇧⌘A)"
            onClick={() => onToggleInspectorTab('ai')}
            style={{ width: 'auto', padding: '0 8px', gap: '4px', fontSize: '11.5px', fontWeight: 600 }}
          >
            <Sparkles size={13} />
            <span>AI</span>
          </button>
        </div>

        <button type="button" title="설정… (⌘,)" aria-label="설정… (⌘,)" onClick={onSettings}>
          <Settings size={15} />
        </button>
      </div>
    </header>
  )
}
