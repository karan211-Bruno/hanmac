import { Languages, Trash2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

interface Props {
  open: boolean
  baseText: string
  initialReading: string
  onClose: () => void
  onApply: (reading: string | null) => void
}

export function FuriganaDialog({
  open,
  baseText,
  initialReading,
  onClose,
  onApply
}: Props) {
  const [reading, setReading] = useState('')

  useEffect(() => {
    if (open) setReading(initialReading)
  }, [open, initialReading])

  if (!open) return null

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    const trimmed = reading.trim()
    onApply(trimmed.length > 0 ? trimmed : null)
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal link-modal"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <header className="modal-header">
          <h2>
            <Languages size={17} /> 요미카타(문자읽기 · 후리가나) 설정
          </h2>
          <button type="button" onClick={onClose} title="닫기">
            <X size={16} />
          </button>
        </header>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              padding: '16px 14px 12px',
              borderRadius: '8px',
              background: '#faf8f3',
              border: '1px solid #dfd9cc',
              textAlign: 'center',
              fontSize: '20px'
            }}
          >
            <span
              className="hanmac-ruby"
              data-ruby={reading.trim() || 'よみかた'}
              style={{ fontWeight: 600, color: '#26221c' }}
            >
              {baseText || '漢字'}
            </span>
          </div>

          <label className="field">
            <span>글자 위에 작게 표시할 요미카타(읽기)</span>
            <input
              type="text"
              value={reading}
              autoFocus
              onChange={(event) => setReading(event.target.value)}
              placeholder="예: きょうかい, うけいれ"
            />
          </label>
        </div>

        <footer className="modal-footer">
          {initialReading ? (
            <button
              type="button"
              className="ghost-button danger"
              onClick={() => {
                onApply(null)
                onClose()
              }}
            >
              <Trash2 size={14} /> 요미카타 지우기
            </button>
          ) : (
            <span />
          )}
          <div className="footer-right">
            <button type="button" className="ghost-button" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="primary-button">
              적용
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}
