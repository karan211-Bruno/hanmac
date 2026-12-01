import { X } from 'lucide-react'
import { getPaperDimensionsPx, type PageSetupConfig } from '../../../shared/pageSetup'

interface Props {
  open: boolean
  pageCount: number
  activePage: number
  setup: PageSetupConfig
  previewText: string
  onSelectPage: (pageIndex: number) => void
  onClose: () => void
}

/** Apple Pages 스타일 왼쪽 페이지 축소판 사이드바 */
export function PageThumbnails({
  open,
  pageCount,
  activePage,
  setup,
  previewText,
  onSelectPage,
  onClose
}: Props) {
  if (!open) return null

  const { widthPx, heightPx } = getPaperDimensionsPx(setup)
  const ratio = heightPx / Math.max(1, widthPx)
  const thumbWidth = 96
  const thumbHeight = Math.round(thumbWidth * ratio)

  const total = Math.max(1, pageCount)
  const charsPerPage = Math.max(120, Math.ceil(previewText.length / total))

  return (
    <aside className="pages-thumbnails-sidebar" aria-label="페이지 축소판">
      <div className="pages-thumbnails-head">
        <span>페이지 ({total})</span>
        <button type="button" onClick={onClose} title="페이지 축소판 가리기">
          <X size={13} />
        </button>
      </div>
      <div className="pages-thumbnails-list">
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
                style={{ width: `${thumbWidth}px`, height: `${thumbHeight}px` }}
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
    </aside>
  )
}
