import {
  Bold,
  CheckSquare,
  ClipboardPaste,
  Copy,
  Eraser,
  Italic,
  Languages,
  Pencil,
  Scissors,
  Sparkles,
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
}

export function EditorContextMenu({
  open,
  x,
  y,
  selectedText,
  hasFurigana,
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
  onAiRefine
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
  const clampedX = Math.min(x, Math.max(16, window.innerWidth - 260))
  const clampedY = Math.min(y, Math.max(16, window.innerHeight - 400))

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
