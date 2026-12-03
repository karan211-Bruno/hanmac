import type { Editor } from '@tiptap/core'
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

interface Props {
  open: boolean
  editor: Editor | null
  onClose: () => void
  onToast: (message: string, tone: 'info' | 'success' | 'error') => void
}

interface TextMatch {
  from: number
  to: number
}

function findMatchesInDoc(editor: Editor | null, query: string, caseSensitive: boolean): TextMatch[] {
  if (!editor || !query) return []
  const needle = caseSensitive ? query : query.toLowerCase()
  const matches: TextMatch[] = []
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return
    const hay = caseSensitive ? node.text : node.text.toLowerCase()
    let idx = 0
    while (idx <= hay.length - needle.length) {
      const found = hay.indexOf(needle, idx)
      if (found === -1) break
      matches.push({ from: pos + found, to: pos + found + needle.length })
      idx = found + Math.max(1, needle.length)
    }
  })
  return matches
}

/** Apple Pages 스타일 찾기 및 바꾸기 (⌘F) 플로팅 바 */
export function FindReplaceBar({ open, editor, onClose, onToast }: Props) {
  const [query, setQuery] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [activeIdx, setActiveIdx] = useState(0)
  const [rev, setRev] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      }, 20)
    }
  }, [open])

  useEffect(() => {
    if (!open || !editor) return
    const bump = (): void => setRev((v) => v + 1)
    editor.on('update', bump)
    return () => {
      editor.off('update', bump)
    }
  }, [open, editor])

  const matches = useMemo(
    () => (open ? findMatchesInDoc(editor, query, caseSensitive) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, editor, query, caseSensitive, rev]
  )

  useEffect(() => {
    if (matches.length === 0) {
      setActiveIdx(0)
      return
    }
    setActiveIdx((prev) => Math.min(prev, matches.length - 1))
  }, [matches.length])

  if (!open) return null

  const selectMatch = (idx: number): void => {
    if (!editor || matches.length === 0) return
    const wrapped = ((idx % matches.length) + matches.length) % matches.length
    const target = matches[wrapped]
    setActiveIdx(wrapped)
    editor.chain().focus().setTextSelection({ from: target.from, to: target.to }).scrollIntoView().run()
  }

  const replaceCurrent = (): void => {
    if (!editor || matches.length === 0) return
    const target = matches[Math.min(activeIdx, matches.length - 1)]
    editor
      .chain()
      .focus()
      .insertContentAt({ from: target.from, to: target.to }, replaceText)
      .run()
    setRev((v) => v + 1)
  }

  const replaceAll = (): void => {
    if (!editor || matches.length === 0) return
    const tr = editor.state.tr
    // 뒤에서부터 교체하여 오프셋 유지
    for (let i = matches.length - 1; i >= 0; i -= 1) {
      const m = matches[i]
      tr.insertText(replaceText, m.from, m.to)
    }
    editor.view.dispatch(tr)
    setRev((v) => v + 1)
    onToast(`${matches.length}곳을 모두 바꾸었습니다.`, 'success')
  }

  return (
    <div
      className="find-replace-bar"
      role="search"
      aria-label="찾기 및 바꾸기"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      <div className="find-row">
        <div className="find-input-wrap">
          <Search size={13} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIdx(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                selectMatch(e.shiftKey ? activeIdx - 1 : activeIdx + (matches.length > 0 ? 1 : 0))
              }
            }}
            placeholder="문서에서 찾기…"
          />
          <span className="find-count">
            {query ? (matches.length > 0 ? `${activeIdx + 1} / ${matches.length}` : '0 / 0') : ''}
          </span>
        </div>

        <button
          type="button"
          className={`find-mini-btn ${caseSensitive ? 'active' : ''}`}
          onClick={() => setCaseSensitive((v) => !v)}
          title="대소문자 구분"
        >
          Aa
        </button>
        <button
          type="button"
          className="find-mini-btn"
          disabled={matches.length === 0}
          onClick={() => selectMatch(activeIdx - 1)}
          title="이전 결과 (⇧Enter)"
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          className="find-mini-btn"
          disabled={matches.length === 0}
          onClick={() => selectMatch(activeIdx + 1)}
          title="다음 결과 (Enter)"
        >
          <ChevronDown size={14} />
        </button>
        <button type="button" className="find-mini-btn" onClick={onClose} title="닫기 (Esc)">
          <X size={14} />
        </button>
      </div>

      <div className="find-row">
        <div className="find-input-wrap">
          <Replace size={13} />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="바꿀 내용…"
          />
        </div>
        <button
          type="button"
          className="find-action-btn"
          disabled={matches.length === 0}
          onClick={replaceCurrent}
        >
          바꾸기
        </button>
        <button
          type="button"
          className="find-action-btn primary"
          disabled={matches.length === 0}
          onClick={replaceAll}
        >
          모두 바꾸기
        </button>
      </div>
    </div>
  )
}
