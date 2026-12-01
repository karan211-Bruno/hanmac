import {
  Briefcase,
  Copy,
  ExternalLink,
  Languages,
  Loader2,
  PenLine,
  Plus,
  RefreshCw,
  Replace,
  Scissors,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type {
  AiPublicSettings,
  AiSettingsPatch,
  DetectedAiOption
} from '../../../shared/types'
import { actionInstruction, truncateContext, type AiAction } from '../lib/ai'
import { errorMessage } from '../lib/document'

interface Props {
  open: boolean
  embedded?: boolean
  settings: AiPublicSettings | null
  request: { action: AiAction; nonce: number } | null
  getSelection: () => string
  getDocumentText: () => string
  hasSelection: boolean
  onInsert: (text: string, replace: boolean) => void
  onUpdateSettings: (patch: AiSettingsPatch) => Promise<void>
  onOpenSettings: () => void
  onClose: () => void
  onToast: (message: string, tone: 'info' | 'success' | 'error') => void
}

const ACTIONS: Array<{ id: AiAction; label: string; icon: ReactNode }> = [
  { id: 'summarize', label: '요약', icon: <Sparkles size={14} /> },
  { id: 'refine', label: '다듬기', icon: <Wand2 size={14} /> },
  { id: 'formal', label: '격식체', icon: <Briefcase size={14} /> },
  { id: 'concise', label: '간결하게', icon: <Scissors size={14} /> },
  { id: 'translate-en', label: '영어로', icon: <Languages size={14} /> },
  { id: 'translate-ko', label: '한국어로', icon: <Languages size={14} /> },
  { id: 'continue', label: '이어쓰기', icon: <PenLine size={14} /> }
]

export function AIPanel({
  open,
  embedded = false,
  settings,
  request,
  getSelection,
  getDocumentText,
  hasSelection,
  onInsert,
  onUpdateSettings,
  onOpenSettings,
  onClose,
  onToast
}: Props) {
  const [prompt, setPrompt] = useState('')
  const [useSelection, setUseSelection] = useState(true)
  const [result, setResult] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [streaming, setStreaming] = useState(false)
  const [lastAction, setLastAction] = useState<AiAction | null>(null)
  const [detected, setDetected] = useState<DetectedAiOption[]>([])
  const [scanning, setScanning] = useState(false)
  const activeIdRef = useRef<string | null>(null)

  const scanDeviceAi = async (): Promise<void> => {
    setScanning(true)
    try {
      const list = await window.hanmac.detectAi()
      setDetected(list)
    } catch {
      // ignore detection error
    } finally {
      setScanning(false)
    }
  }

  useEffect(() => {
    if (open) {
      void scanDeviceAi()
    }
  }, [open])

  useEffect(() => {
    return window.hanmac.onAiChunk((chunk) => {
      if (chunk.requestId !== activeIdRef.current) return
      if (chunk.delta) setResult((previous) => previous + chunk.delta)
      if (chunk.error) {
        setError(chunk.error)
        setStreaming(false)
      }
      if (chunk.done) setStreaming(false)
    })
  }, [])

  const buildCombinedPrompt = (action: AiAction, customPrompt?: string): string | null => {
    const selection = getSelection()
    const source = useSelection && selection.trim() ? selection : getDocumentText()
    const instruction = customPrompt?.trim() || actionInstruction(action)
    if (!source.trim() && !instruction) {
      onToast('문서에 내용이 없습니다.', 'info')
      return null
    }
    if (!source.trim()) return instruction
    if (!instruction) return truncateContext(source)
    return `${instruction}\n\n---\n${truncateContext(source)}`
  }

  const run = async (action: AiAction, customPrompt?: string): Promise<void> => {
    if (!settings) {
      onOpenSettings()
      return
    }
    if (streaming) return

    const selection = getSelection()
    const source = useSelection && selection.trim() ? selection : getDocumentText()
    if (!source.trim()) {
      onToast('문서에 내용이 없습니다.', 'info')
      return
    }

    const instruction = customPrompt?.trim() || actionInstruction(action)
    if (!instruction) return

    const requestId = crypto.randomUUID()
    activeIdRef.current = requestId
    setResult('')
    setError(null)
    setStreaming(true)
    setLastAction(action)

    try {
      const text = await window.hanmac.aiChat({
        requestId,
        messages: [
          {
            role: 'user',
            content: `${instruction}\n\n---\n${truncateContext(source)}`
          }
        ],
        temperature: settings.temperature
      })
      setResult((previous) => previous || text)
    } catch (caught) {
      setError((previous) => previous ?? errorMessage(caught))
    } finally {
      if (activeIdRef.current === requestId) activeIdRef.current = null
      setStreaming(false)
    }
  }

  const runRef = useRef(run)
  runRef.current = run

  useEffect(() => {
    if (!request) return
    void runRef.current(request.action)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce])

  const cancel = (): void => {
    if (activeIdRef.current) {
      void window.hanmac.aiCancel(activeIdRef.current)
      activeIdRef.current = null
    }
    setStreaming(false)
  }

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(result)
      onToast('복사했습니다.', 'success')
    } catch {
      onToast('복사하지 못했습니다.', 'error')
    }
  }

  const sendToApp = async (option: DetectedAiOption): Promise<void> => {
    if (!option.appTarget) return
    const text = buildCombinedPrompt(lastAction ?? 'refine', prompt)
    if (!text) return
    try {
      const res = await window.hanmac.sendToExternalAi(option.appTarget, text)
      onToast(res.message, 'success')
    } catch (err) {
      onToast(errorMessage(err), 'error')
    }
  }

  const directEngines = detected.filter((d) => d.kind !== 'app' && d.ready)
  const appEngines = detected.filter((d) => d.kind === 'app')

  const selectedEngineValue = (): string => {
    if (!settings) return 'auto'
    if (settings.provider === 'auto') {
      return settings.activeDetectedId ? `detected:${settings.activeDetectedId}` : 'auto'
    }
    return `provider:${settings.provider}`
  }

  const handleEngineChange = async (val: string): Promise<void> => {
    if (val === 'auto') {
      await onUpdateSettings({ provider: 'auto', activeDetectedId: '' })
      return
    }
    if (val.startsWith('detected:')) {
      const id = val.slice('detected:'.length)
      const opt = directEngines.find((d) => d.id === id)
      await onUpdateSettings({
        provider: 'auto',
        activeDetectedId: id,
        ...(opt?.provider === 'ollama' && opt.baseUrl
          ? { ollamaBaseUrl: opt.baseUrl, ollamaModel: opt.model ?? settings?.ollamaModel }
          : {}),
        ...(opt?.provider === 'cli' && opt.cliCommand ? { cliCommand: opt.cliCommand } : {})
      })
      return
    }
    if (val.startsWith('provider:')) {
      const prov = val.slice('provider:'.length) as AiPublicSettings['provider']
      await onUpdateSettings({ provider: prov })
    }
  }

  const activeAutoEngine =
    (settings?.activeDetectedId
      ? directEngines.find((d) => d.id === settings.activeDetectedId)
      : undefined) ?? directEngines[0]

  const providerName = !settings
    ? '설정 필요'
    : settings.provider === 'auto'
      ? activeAutoEngine
        ? activeAutoEngine.name
        : settings.hasApiKey
          ? '클라우드 API'
          : '자동 감지'
      : settings.provider === 'cli'
        ? `CLI (${settings.cliCommand || '자동'})`
        : settings.provider === 'gemini'
          ? 'Google Gemini'
          : settings.provider === 'claude'
            ? 'Anthropic Claude'
            : settings.provider === 'ollama'
              ? 'Ollama'
              : 'OpenAI 호환'

  const modelName = !settings
    ? ''
    : settings.provider === 'auto'
      ? activeAutoEngine?.model ?? activeAutoEngine?.cliCommand ?? (settings.hasApiKey ? settings.openaiModel : '기기 AI 앱 사용 가능')
      : settings.provider === 'gemini'
        ? settings.geminiModel || 'gemini-2.5-flash'
        : settings.provider === 'claude'
          ? settings.claudeModel || 'claude-sonnet-4-20250514'
          : settings.provider === 'cli'
            ? settings.cliCommand || 'auto'
            : settings.provider === 'ollama'
              ? settings.ollamaModel
              : settings.openaiModel

  return (
    <aside
      className={`ai-panel ${open ? 'open' : 'closed'} ${embedded ? 'embedded' : ''}`}
      aria-hidden={!open}
    >
      <div className="ai-head">
        <div className="ai-title">
          <Sparkles size={15} />
          <span>유니버설 AI 도우미</span>
        </div>
        <div className="ai-head-actions">
          <button
            type="button"
            onClick={() => void scanDeviceAi()}
            title="내 컴퓨터·태블릿의 AI 다시 찾기"
            disabled={scanning}
          >
            <RefreshCw size={14} className={scanning ? 'spin' : ''} />
          </button>
          <button type="button" onClick={onOpenSettings} title="AI 설정">
            <Settings size={15} />
          </button>
          {!embedded && (
            <button type="button" onClick={onClose} title="AI 패널 닫기">
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="ai-body">
        {!settings ? (
          <div className="ai-setup">
            <div className="ai-setup-icon">
              <Sparkles size={22} />
            </div>
            <h3>AI를 탐색하고 있습니다</h3>
            <p>기기 내 로컬 AI, CLI, 클라우드 API, 설치된 AI 앱을 모두 연동할 수 있습니다.</p>
            <button type="button" className="primary-button" onClick={onOpenSettings}>
              AI 설정 열기
            </button>
          </div>
        ) : (
          <>
            <div className="ai-provider">
              <span className={`provider-dot ${settings.provider === 'ollama' ? 'ollama' : 'openai'}`} />
              <span className="provider-name">{providerName}</span>
              <span className="ai-model" title={modelName}>
                {modelName || '자동'}
              </span>
            </div>

            {/* 기기에서 감지된 AI 즉시 선택 드롭다운 */}
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <select
                value={selectedEngineValue()}
                onChange={(e) => void handleEngineChange(e.target.value)}
                title="사용할 AI 엔진 선택"
                style={{
                  flex: '1 1 auto',
                  height: '29px',
                  padding: '0 8px',
                  borderRadius: '7px',
                  border: '1px solid var(--border, #d8d2c6)',
                  backgroundColor: 'var(--paper, #fffdf8)',
                  color: 'var(--ink, #1f1d1a)',
                  fontSize: '11.5px',
                  fontWeight: 600
                }}
              >
                <option value="auto">
                  자동 감지 ({activeAutoEngine ? activeAutoEngine.name : '사용 가능한 AI 자동 선택'})
                </option>
                {directEngines.map((eng) => (
                  <option key={eng.id} value={`detected:${eng.id}`}>
                    [감지됨] {eng.name}
                    {eng.model ? ` · ${eng.model}` : ''}
                  </option>
                ))}
                <option value="provider:ollama">Ollama 로컬 서버</option>
                <option value="provider:gemini">Google Gemini API</option>
                <option value="provider:claude">Anthropic Claude API</option>
                <option value="provider:openai">OpenAI 호환 API</option>
              </select>
            </div>

            <div className="ai-actions">
              {ACTIONS.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className={`ai-chip ${lastAction === action.id && (streaming || result) ? 'active' : ''}`}
                  onClick={() => void run(action.id)}
                  disabled={streaming}
                >
                  {action.icon}
                  {action.label}
                </button>
              ))}
            </div>

            <label className="ai-toggle">
              <input
                type="checkbox"
                checked={useSelection}
                onChange={(event) => setUseSelection(event.target.checked)}
              />
              <span>선택 영역 사용</span>
              <span className={`ai-selection-state ${hasSelection ? 'has' : ''}`}>
                {hasSelection ? '선택됨' : '선택 없음'}
              </span>
            </label>

            <div className="ai-prompt">
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault()
                    if (prompt.trim() && !streaming) {
                      void run('custom', prompt)
                    }
                  }
                }}
                placeholder="AI에게 무엇을 할까요? 예: 이 문단을 더 정중하게 고쳐 줘."
                rows={3}
              />
              <button
                type="button"
                className="ai-send"
                title="보내기 (⌘↵)"
                disabled={streaming || !prompt.trim()}
                onClick={() => void run('custom', prompt)}
              >
                <Send size={14} />
              </button>
            </div>

            {(streaming || result || error) && (
              <div className={`ai-result ${error ? 'error' : ''}`}>
                <div className="ai-result-head">
                  <span>
                    {error ? '오류' : streaming ? '생성 중…' : '결과'}
                  </span>
                  {streaming ? (
                    <button type="button" onClick={cancel}>
                      <Square size={11} />
                      중지
                    </button>
                  ) : result ? (
                    <button type="button" onClick={() => void copy()}>
                      <Copy size={13} />
                      복사
                    </button>
                  ) : null}
                </div>

                <div className="ai-result-text">
                  {error ?? result}
                  {streaming && <span className="ai-cursor" />}
                  {streaming && !result && !error && (
                    <span className="ai-thinking">
                      <Loader2 size={13} className="spin" />
                      AI가 응답을 준비하고 있습니다…
                    </span>
                  )}
                </div>

                {!streaming && (result || error) && (
                  <div className="ai-result-actions">
                    <button
                      type="button"
                      onClick={() => onInsert(result, false)}
                      disabled={!result}
                      title="커서 위치에 삽입"
                    >
                      <Plus size={13} />
                      삽입
                    </button>
                    <button
                      type="button"
                      onClick={() => onInsert(result, true)}
                      disabled={!result || !hasSelection}
                      title="선택한 텍스트를 결과로 교체"
                    >
                      <Replace size={13} />
                      선택 영역 교체
                    </button>
                    <button
                      type="button"
                      className="icon-only"
                      onClick={() => {
                        setResult('')
                        setError(null)
                        setLastAction(null)
                      }}
                      title="결과 지우기"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 컴퓨터·태블릿에 설치된 AI 앱으로 바로 보내기 */}
            {appEngines.length > 0 && (
              <div
                style={{
                  marginTop: '4px',
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border, #e0d9cc)'
                }}
              >
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--muted, #6f685c)',
                    marginBottom: '6px'
                  }}
                >
                  설치된 AI 앱으로 보내기 (자동 복사)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {appEngines.slice(0, 6).map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => void sendToApp(app)}
                      title={app.detail}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid var(--border, #d8d2c6)',
                        backgroundColor: 'var(--paper, #fffdf8)',
                        color: 'var(--ink, #1f1d1a)',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      <ExternalLink size={11} />
                      {app.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="ai-hint">
              컴퓨터·태블릿에 설치된 AI(로컬 서버 · CLI · 내장 AI · AI 앱 · API)를 자동으로 찾아 연동합니다.
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
