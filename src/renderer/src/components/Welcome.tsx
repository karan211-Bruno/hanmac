import { Clock3, FilePlus2, FileText, FolderOpen, Globe, LayoutTemplate, Sparkles } from 'lucide-react'
import { useState } from 'react'
import {
  DOCUMENT_TEMPLATES,
  TEMPLATE_CATEGORIES,
  type DocumentTemplate,
  type TemplateCategory
} from '../lib/templates'

interface Props {
  recent: string[]
  onNew: () => void
  onSelectTemplate: (template: DocumentTemplate) => void
  onOpen: () => void
  onOpenCloud: () => void
  onOpenRecent: (path: string) => void
  version: string
}

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

function dirName(path: string): string {
  const parts = path.split(/[\\/]/)
  parts.pop()
  return parts.join('/')
}

function kindOf(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase() ?? ''
  return extension === 'too'
    ? 'TOO'
    : extension === 'hwpx'
      ? 'HWPX'
      : extension === 'hwp'
        ? 'HWP'
        : extension === 'docx'
          ? 'DOCX'
          : extension === 'doc'
            ? 'DOC'
            : extension === 'pub'
              ? 'PUB'
              : extension === 'gdoc'
                ? 'GDOC'
                : extension === 'rtf'
                  ? 'RTF'
                  : extension === 'md' || extension === 'markdown'
                    ? 'MD'
                    : extension === 'html' || extension === 'htm'
                      ? 'HTML'
                      : 'TXT'
}

export function Welcome({
  recent,
  onNew,
  onSelectTemplate,
  onOpen,
  onOpenCloud,
  onOpenRecent,
  version
}: Props) {
  const [category, setCategory] = useState<TemplateCategory>('all')

  const templates =
    category === 'all'
      ? DOCUMENT_TEMPLATES
      : DOCUMENT_TEMPLATES.filter((t) => t.category === category)

  return (
    <div className="welcome">
      <div className="welcome-card welcome-gallery-card">
        <div className="welcome-top-row">
          <div className="welcome-brand-inline">
            <div className="welcome-mark" aria-hidden="true">
              T
            </div>
            <div style={{ textAlign: 'left' }}>
              <p className="welcome-eyebrow" style={{ margin: 0 }}>
                TOOWORD · v{version || '0.6.0'}
              </p>
              <h1 style={{ margin: '2px 0 0', fontSize: '24px' }}>Tooword</h1>
            </div>
          </div>

          <div className="welcome-actions" style={{ margin: 0 }}>
            <button type="button" className="primary-button" onClick={onNew}>
              <FilePlus2 size={16} />
              새 빈 문서
            </button>
            <button type="button" className="secondary-button" onClick={onOpen}>
              <FolderOpen size={16} />
              파일 열기
            </button>
            <button type="button" className="secondary-button" onClick={onOpenCloud}>
              <Globe size={16} />
              구글독스 · 온라인
            </button>
          </div>
        </div>

        {/* Apple Pages 스타일 템플릿 선택기 */}
        <div className="welcome-templates-section">
          <div className="welcome-templates-head">
            <div className="welcome-section-title" style={{ margin: 0 }}>
              <LayoutTemplate size={13} />
              템플릿 선택 (Apple Pages 스타일)
            </div>
            <div className="welcome-cat-pills">
              {TEMPLATE_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={category === c.key ? 'active' : ''}
                  onClick={() => setCategory(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="welcome-template-grid">
            {templates.map((tpl) => {
              const isLandscape = tpl.pageSetup?.orientation === 'landscape'
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className="welcome-template-card"
                  onClick={() => onSelectTemplate(tpl)}
                >
                  <div
                    className={`welcome-tpl-preview ${isLandscape ? 'landscape' : ''}`}
                    style={{ backgroundColor: tpl.paperTint }}
                  >
                    <span
                      className="welcome-tpl-bar"
                      style={{ backgroundColor: tpl.accent }}
                    />
                    <span className="welcome-tpl-lines">
                      <span style={{ width: '76%', backgroundColor: tpl.accent, opacity: 0.45 }} />
                      <span style={{ width: '92%' }} />
                      <span style={{ width: '84%' }} />
                      <span style={{ width: '62%' }} />
                    </span>
                    <span className="welcome-tpl-badge" style={{ color: tpl.accent }}>
                      {tpl.badge}
                    </span>
                  </div>
                  <div className="welcome-tpl-meta">
                    <strong>{tpl.title}</strong>
                    <span>{tpl.subtitle}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* 최근 문서 */}
        <div className="welcome-recent">
          <div className="welcome-section-title">
            <Clock3 size={13} />
            최근 문서
          </div>
          {recent.length === 0 ? (
            <p className="welcome-empty">
              최근 문서가 없습니다. <strong>.Too</strong>, <strong>.hwp</strong>,{' '}
              <strong>.hwpx</strong>, <strong>.docx</strong>, <strong>.doc</strong>,{' '}
              <strong>.pub</strong>, <strong>.gdoc</strong> 파일을 끌어다 놓으세요.
            </p>
          ) : (
            <ul>
              {recent.slice(0, 5).map((path) => (
                <li key={path}>
                  <button type="button" onClick={() => onOpenRecent(path)} title={path}>
                    <FileText size={15} />
                    <span className="recent-name">{fileName(path)}</span>
                    <span className="recent-dir">{dirName(path)}</span>
                    <span className="recent-kind">{kindOf(path)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="welcome-footer">
          <span>.Too · HWP · HWPX · DOC · DOCX · 구글독스 · 페이지스 · EPUB · PUB</span>
          <span className="welcome-ai">
            <Sparkles size={12} /> 유니버설 AI 자동 연동
          </span>
          <span>v{version}</span>
        </div>
      </div>
    </div>
  )
}
