import { Globe, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  onSubmit: (urlOrId: string) => void
}

export function CloudDocDialog({ open, onClose, onSubmit }: Props) {
  const [url, setUrl] = useState('')

  useEffect(() => {
    if (open) setUrl('')
  }, [open])

  if (!open) return null

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    const trimmed = url.trim()
    if (!trimmed) return
    onSubmit(trimmed)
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
            <Globe size={17} /> 구글독스 · MS 온라인 문서 불러오기
          </h2>
          <button type="button" onClick={onClose} title="닫기">
            <X size={16} />
          </button>
        </header>

        <div className="modal-body">
          <label className="field">
            <span>Google Docs 또는 Microsoft OneDrive / Office 공개 문서 URL</span>
            <input
              type="text"
              value={url}
              autoFocus
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://docs.google.com/document/d/... 또는 OneDrive 공유 링크"
            />
          </label>
          <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#6b6459', lineHeight: 1.55 }}>
            • <strong>Google Docs</strong>: 공유 링크를 붙여넣거나 Finder에서{' '}
            <code>.gdoc</code> 파일을 직접 열 수 있습니다.
            <br />• <strong>Microsoft 온라인 문서</strong>: OneDrive / SharePoint 공개 링크 또는
            직접 문서 URL(<code>.docx</code>, <code>.doc</code>, <code>.pub</code>)을 지원합니다.
          </p>
        </div>

        <footer className="modal-footer">
          <span />
          <div className="footer-right">
            <button type="button" className="ghost-button" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="primary-button" disabled={!url.trim()}>
              불러오기
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}
