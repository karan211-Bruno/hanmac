import { FileText, FolderOpen, Globe, Loader2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import type { LocalGdocItem } from '../../../shared/types'

interface Props {
  open: boolean
  onClose: () => void
  onSubmitUrl: (urlOrId: string) => void
  onOpenFinderGdoc: () => void
  onOpenLocalPath: (path: string) => void
}

export function CloudDocDialog({
  open,
  onClose,
  onSubmitUrl,
  onOpenFinderGdoc,
  onOpenLocalPath
}: Props) {
  const [url, setUrl] = useState('')
  const [localGdocs, setLocalGdocs] = useState<LocalGdocItem[]>([])
  const [loadingList, setLoadingList] = useState(false)

  useEffect(() => {
    if (!open) return
    setUrl('')
    let active = true
    setLoadingList(true)
    window.hanmac
      .listLocalGdocs()
      .then((items) => {
        if (active) setLocalGdocs(items)
      })
      .catch(() => {
        if (active) setLocalGdocs([])
      })
      .finally(() => {
        if (active) setLoadingList(false)
      })
    return () => {
      active = false
    }
  }, [open])

  if (!open) return null

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    const trimmed = url.trim()
    if (!trimmed) return
    onSubmitUrl(trimmed)
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal link-modal"
        style={{ width: '540px', maxWidth: '92vw' }}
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

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <label className="field">
            <span>URL로 불러오기 (Google Docs · OneDrive · SharePoint)</span>
            <input
              type="text"
              value={url}
              autoFocus
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://docs.google.com/document/d/... 또는 OneDrive 공유 링크"
            />
          </label>

          <div
            style={{
              borderTop: '1px solid #e2dccf',
              paddingTop: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px'
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#4b463e' }}>
                Finder에서 구글독스(.gdoc) 파일 찾기
              </span>
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '6px 12px', fontSize: '12px' }}
                onClick={() => {
                  onClose()
                  onOpenFinderGdoc()
                }}
              >
                <FolderOpen size={14} /> Finder에서 찾기…
              </button>
            </div>

            {loadingList ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  color: '#7b7363',
                  padding: '6px 0'
                }}
              >
                <Loader2 size={13} className="spin" /> Google Drive의 .gdoc 문서를 찾는 중…
              </div>
            ) : localGdocs.length > 0 ? (
              <div
                style={{
                  maxHeight: '180px',
                  overflowY: 'auto',
                  border: '1px solid #dfd9cc',
                  borderRadius: '8px',
                  background: '#faf8f3'
                }}
              >
                {localGdocs.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenLocalPath(item.path)
                    }}
                    title={item.path}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 10px',
                      border: 'none',
                      borderBottom: '1px solid #ece7dc',
                      background: 'transparent',
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: '#2f2a23',
                      fontSize: '12.5px'
                    }}
                  >
                    <FileText size={14} style={{ flex: '0 0 auto', color: '#1a66d2' }} />
                    <span
                      style={{
                        flex: '1 1 auto',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontWeight: 500
                      }}
                    >
                      {item.name}
                    </span>
                    <span
                      style={{
                        flex: '0 0 auto',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 5px',
                        borderRadius: '4px',
                        background: '#e6effc',
                        color: '#1a66d2'
                      }}
                    >
                      GDOC
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '12px', color: '#7b7363' }}>
                위 <strong>Finder에서 찾기…</strong> 버튼을 눌러 Google Drive 폴더의{' '}
                <code>.gdoc</code> 파일을 직접 선택하거나, Finder에서 바로 끌어다 놓을 수 있습니다.
              </p>
            )}
          </div>
        </div>

        <footer className="modal-footer">
          <span />
          <div className="footer-right">
            <button type="button" className="ghost-button" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="primary-button" disabled={!url.trim()}>
              URL로 불러오기
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}
