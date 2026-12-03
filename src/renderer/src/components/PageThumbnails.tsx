import type { Editor } from '@tiptap/core'
import { Bookmark, FileText, ListTree, MessageSquarePlus, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useReducer, useState } from 'react'
import { getPaperDimensionsPx, type PageSetupConfig } from '../../../shared/pageSetup'

export type LeftSidebarTab = 'thumbnails' | 'toc' | 'bookmarks' | 'comments'

export interface DocBookmark {
  id: string
  label: string
  pos: number
  snippet: string
}

export interface DocComment {
  id: string
  quote: string
  body: string
  pos: number
  createdAt: string
}

interface Props {
  open: boolean
  activeTab: LeftSidebarTab
  onTabChange: (tab: LeftSidebarTab) => void
  editor: Editor | null
  pageCount: number
  activePage: number
  setup: PageSetupConfig
  previewText: string
  bookmarks: DocBookmark[]
  comments: DocComment[]
  onSelectPage: (pageIndex: number) => void
  onAddBookmark: () => void
  onDeleteBookmark: (id: string) => void
  onAddComment: (body: string) => void
  onDeleteComment: (id: string) => void
  onJumpToPos: (pos: number) => void
  onClose: () => void
}

/** Apple Pages 스타일 왼쪽 4탭 사이드바 (축소판 | 목차 | 책갈피 | 메모) */
export function PageThumbnails({
  open,
  activeTab,
  onTabChange,
  editor,
  pageCount,
  activePage,
  setup,
  previewText,
  bookmarks,
  comments,
  onSelectPage,
  onAddBookmark,
  onDeleteBookmark,
  onAddComment,
  onDeleteComment,
  onJumpToPos,
  onClose
}: Props) {
  const [, force] = useReducer((v: number) => v + 1, 0)
  const [commentDraft, setCommentDraft] = useState('')

  useEffect(() => {
    if (!editor || !open) return
    const bump = (): void => force()
    editor.on('update', bump)
    return () => {
      editor.off('update', bump)
    }
  }, [editor, open])

  const tocItems = useMemo(() => {
    if (!editor || !open) return []
    const items: Array<{ pos: number; level: number; text: string }> = []
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        const text = node.textContent.trim()
        if (text) {
          items.push({ pos, level: Number(node.attrs.level) || 1, text })
        }
      }
    })
    return items
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, open, previewText])

  if (!open) return null

  const { widthPx, heightPx } = getPaperDimensionsPx(setup)
  const ratio = heightPx / Math.max(1, widthPx)
  const thumbWidth = 104
  const thumbHeight = Math.round(thumbWidth * ratio)

  const total = Math.max(1, pageCount)
  const charsPerPage = Math.max(120, Math.ceil(previewText.length / total))

  const submitComment = (): void => {
    const trimmed = commentDraft.trim()
    if (!trimmed) return
    onAddComment(trimmed)
    setCommentDraft('')
  }

  return (
    <aside className="pages-thumbnails-sidebar" aria-label="문서 탐색 사이드바">
      <div className="pages-thumbnails-head">
        <div className="left-sidebar-tabs" role="tablist">
          <button
            type="button"
            className={activeTab === 'thumbnails' ? 'active' : ''}
            onClick={() => onTabChange('thumbnails')}
            title="페이지 축소판"
          >
            <FileText size={12} />
          </button>
          <button
            type="button"
            className={activeTab === 'toc' ? 'active' : ''}
            onClick={() => onTabChange('toc')}
            title="목차 (제목 자동 탐색)"
          >
            <ListTree size={12} />
          </button>
          <button
            type="button"
            className={activeTab === 'bookmarks' ? 'active' : ''}
            onClick={() => onTabChange('bookmarks')}
            title="책갈피"
          >
            <Bookmark size={12} />
          </button>
          <button
            type="button"
            className={activeTab === 'comments' ? 'active' : ''}
            onClick={() => onTabChange('comments')}
            title="메모 · 코멘트"
          >
            <MessageSquarePlus size={12} />
          </button>
        </div>
        <button type="button" onClick={onClose} title="왼쪽 사이드바 가리기 (⌥⌘P)">
          <X size={13} />
        </button>
      </div>

      {/* 탭 1: 페이지 축소판 */}
      {activeTab === 'thumbnails' && (
        <div className="pages-thumbnails-list">
          <div className="left-panel-subtitle">페이지 축소판 ({total}쪽)</div>
          {Array.from({ length: total }).map((_, idx) => {
            const snippet = previewText
              .slice(idx * charsPerPage, idx * charsPerPage + 220)
              .trim()
            const active = idx === activePage
            return (
              <button
                key={idx}
                type="button"
                className={`page-thumb-item ${active ? 'active' : ''}`}
                onClick={() => onSelectPage(idx)}
              >
                <div
                  className="page-thumb-sheet"
                  style={{
                    width: `${thumbWidth}px`,
                    height: `${thumbHeight}px`,
                    backgroundColor: setup.pageBgColor || '#fffdf8'
                  }}
                >
                  {setup.headerText && (
                    <div className="page-thumb-header">{setup.headerText}</div>
                  )}
                  <div className="page-thumb-text">
                    {snippet || (idx === 0 ? '빈 페이지' : '')}
                  </div>
                  {setup.showPageNumbers && (
                    <div className="page-thumb-footer">{idx + 1}</div>
                  )}
                </div>
                <span className="page-thumb-num">{idx + 1}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* 탭 2: 목차 (Table of Contents) */}
      {activeTab === 'toc' && (
        <div className="left-panel-body">
          <div className="left-panel-subtitle">목차 ({tocItems.length})</div>
          {tocItems.length === 0 ? (
            <p className="left-panel-empty">
              문서에 <strong>제목(머리말 1~4)</strong>을 추가하면 목차가 자동으로 생성됩니다.
            </p>
          ) : (
            <ul className="left-toc-list">
              {tocItems.map((item, idx) => (
                <li key={`${item.pos}-${idx}`} style={{ paddingLeft: `${(item.level - 1) * 10}px` }}>
                  <button type="button" onClick={() => onJumpToPos(item.pos + 1)}>
                    <span className="toc-level-dot">H{item.level}</span>
                    <span className="toc-text">{item.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 탭 3: 디지털 책갈피 (Bookmarks) */}
      {activeTab === 'bookmarks' && (
        <div className="left-panel-body">
          <div className="left-panel-subtitle">
            <span>책갈피 ({bookmarks.length})</span>
            <button type="button" className="left-mini-add" onClick={onAddBookmark}>
              <Plus size={11} /> 현재 위치 추가
            </button>
          </div>
          {bookmarks.length === 0 ? (
            <p className="left-panel-empty">
              긴 문서나 책 원고에서 자주 돌아올 문단에 커서를 두고 <strong>현재 위치 추가</strong>를 누르세요.
            </p>
          ) : (
            <ul className="left-card-list">
              {bookmarks.map((bm) => (
                <li key={bm.id} className="left-card-item">
                  <button type="button" className="left-card-main" onClick={() => onJumpToPos(bm.pos)}>
                    <strong>{bm.label}</strong>
                    <span>{bm.snippet}</span>
                  </button>
                  <button
                    type="button"
                    className="left-card-del"
                    onClick={() => onDeleteBookmark(bm.id)}
                    title="책갈피 삭제"
                  >
                    <Trash2 size={11} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 탭 4: 메모 · 코멘트 (Comments) */}
      {activeTab === 'comments' && (
        <div className="left-panel-body">
          <div className="left-panel-subtitle">메모 · 코멘트 ({comments.length})</div>
          <div className="left-comment-composer">
            <textarea
              rows={2}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="선택한 글이나 현재 문단에 메모 남기기…"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  submitComment()
                }
              }}
            />
            <button
              type="button"
              className="primary-button"
              style={{ width: '100%', height: '26px', fontSize: '11px' }}
              onClick={submitComment}
              disabled={!commentDraft.trim()}
            >
              메모 추가 (⌘↩)
            </button>
          </div>
          {comments.length === 0 ? (
            <p className="left-panel-empty">
              아직 메모가 없습니다. 교정·리뷰 메모를 남겨두고 클릭해 해당 위치로 이동하세요.
            </p>
          ) : (
            <ul className="left-card-list">
              {comments.map((cm) => (
                <li key={cm.id} className="left-card-item comment">
                  <button type="button" className="left-card-main" onClick={() => onJumpToPos(cm.pos)}>
                    {cm.quote && <em className="comment-quote">“{cm.quote}”</em>}
                    <strong>{cm.body}</strong>
                    <span className="comment-date">{cm.createdAt}</span>
                  </button>
                  <button
                    type="button"
                    className="left-card-del"
                    onClick={() => onDeleteComment(cm.id)}
                    title="메모 해결(삭제)"
                  >
                    <Trash2 size={11} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  )
}
