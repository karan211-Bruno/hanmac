import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Bold,
  CheckSquare,
  ClipboardPaste,
  Copy,
  Eraser,
  Italic,
  Languages,
  Merge,
  Pencil,
  Scissors,
  Sparkles,
  Split,
  Table,
  Trash2,
  Underline,
  X
} from 'lucide-react'
import { useEffect, useRef } from 'react'

interface Props {
  open: boolean
  x: number
  y: number
  selectedText: string
  hasFurigana: boolean
  inTable: boolean
  onClose: () => void
  onCut: () => void
  onCopy: () => void
  onPaste: () => void
  onSelectAll: () => void
  onAutoFurigana: () => void
  onEditFurigana: () => void
  onClearFurigana: () => void
  onBold: () => void
  onItalic: () => void
  onUnderline: () => void
  onClearFormat: () => void
  onAiTranslate: () => void
  onAiRefine: () => void
  onTableAction?: (action: string) => void
}

export function EditorContextMenu({
  open,
  x,
  y,
  selectedText,
  hasFurigana,
  inTable,
  onClose,
  onCut,
  onCopy,
  onPaste,
  onSelectAll,
  onAutoFurigana,
  onEditFurigana,
  onClearFurigana,
  onBold,
  onItalic,
  onUnderline,
  onClearFormat,
  onAiTranslate,
  onAiRefine,
  onTableAction
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent): void => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose()
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  const hasSelection = selectedText.trim().length > 0
  const estHeight = inTable ? 520 : 400
  const clampedX = Math.min(x, Math.max(16, window.innerWidth - 260))
  const clampedY = Math.min(y, Math.max(16, window.innerHeight - estHeight))

  const run = (fn: () => void): void => {
    onClose()
    fn()
  }

  return (
    <div
      ref={menuRef}
      className="tool-menu editor-context-menu"
      style={{
        position: 'fixed',
        top: `${clampedY}px`,
        left: `${clampedX}px`,
        minWidth: '240px',
        maxHeight: '86vh',
        overflowY: 'auto',
        zIndex: 9999
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {hasSelection && (
        <>
          <div
            style={{
              padding: '5px 10px 4px',
              fontSize: '11px',
              fontWeight: 600,
              color: '#7a7060',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              borderBottom: '1px solid #e6dfd2',
              marginBottom: '4px'
            }}
          >
            선택: “{selectedText.trim().slice(0, 22)}
            {selectedText.trim().length > 22 ? '…' : ''}”
          </div>

          <button
            type="button"
            onClick={() => run(onAutoFurigana)}
            style={{ fontWeight: 600, color: '#9d3a27' }}
          >
            <Languages size={14} /> 요미카타(문자읽기) 위에 표시
          </button>
          <button type="button" onClick={() => run(onEditFurigana)}>
            <Pencil size={14} /> 요미카타(문자읽기) 직접 입력/수정…
          </button>
          {hasFurigana && (
            <button type="button" onClick={() => run(onClearFurigana)}>
              <X size={14} /> 요미카타(문자읽기) 지우기
            </button>
          )}
          <div className="tool-menu-separator" />
        </>
      )}

      {inTable && onTableAction && (
        <>
          <button
            type="button"
            style={{ fontWeight: 600, color: '#9d3a27' }}
            onClick={() => run(() => onTableAction('inspector-table'))}
          >
            <Table size={14} /> 표 · 셀 상세 인스펙터 열기
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-add-row-before'))}>
            <ArrowUpToLine size={14} /> 위에 행 추가
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-add-row-after'))}>
            <ArrowDownToLine size={14} /> 아래에 행 추가
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-add-col-before'))}>
            <ArrowLeftToLine size={14} /> 왼쪽에 열 추가
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-add-col-after'))}>
            <ArrowRightToLine size={14} /> 오른쪽에 열 추가
          </button>
          <div className="tool-menu-separator" />
          <button type="button" onClick={() => run(() => onTableAction('table-merge-cells'))}>
            <Merge size={14} /> 선택 셀 병합
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-split-cell'))}>
            <Split size={14} /> 셀 분할
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-delete-row'))}>
            <Trash2 size={14} /> 현재 행 삭제
          </button>
          <button type="button" onClick={() => run(() => onTableAction('table-delete-col'))}>
            <Trash2 size={14} /> 현재 열 삭제
          </button>
          <div className="tool-menu-separator" />
        </>
      )}

      <button type="button" disabled={!hasSelection} onClick={() => run(onCut)}>
        <Scissors size={14} /> 오려두기
        <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘X</span>
      </button>
      <button type="button" disabled={!hasSelection} onClick={() => run(onCopy)}>
        <Copy size={14} /> 복사
        <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘C</span>
      </button>
      <button type="button" onClick={() => run(onPaste)}>
        <ClipboardPaste size={14} /> 붙여넣기
        <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘V</span>
      </button>
      <button type="button" onClick={() => run(onSelectAll)}>
        <CheckSquare size={14} /> 전체 선택
        <span style={{ marginLeft: 'auto', opacity: 0.55, fontSize: 11 }}>⌘A</span>
      </button>

      {hasSelection && (
        <>
          <div className="tool-menu-separator" />
          <div style={{ display: 'flex', gap: '4px', padding: '2px 6px' }}>
            <button
              type="button"
              title="볼드체 (⌘B)"
              style={{ flex: 1, justifyContent: 'center', padding: '6px' }}
              onClick={() => run(onBold)}
            >
              <Bold size={14} />
            </button>
            <button
              type="button"
              title="이탤릭체 (⌘I)"
              style={{ flex: 1, justifyContent: 'center', padding: '6px' }}
              onClick={() => run(onItalic)}
            >
              <Italic size={14} />
            </button>
            <button
              type="button"
              title="밑줄체 (⌘U)"
              style={{ flex: 1, justifyContent: 'center', padding: '6px' }}
              onClick={() => run(onUnderline)}
            >
              <Underline size={14} />
            </button>
            <button
              type="button"
              title="포맷 지우기"
              style={{ flex: 1, justifyContent: 'center', padding: '6px' }}
              onClick={() => run(onClearFormat)}
            >
              <Eraser size={14} />
            </button>
          </div>

          <div className="tool-menu-separator" />
          <button type="button" onClick={() => run(onAiTranslate)}>
            <Sparkles size={14} /> AI 선택 영역 번역
          </button>
          <button type="button" onClick={() => run(onAiRefine)}>
            <Sparkles size={14} /> AI 선택 영역 다듬기
          </button>
        </>
      )}
    </div>
  )
}
