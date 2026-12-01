import { Check, Cpu, Loader2, RefreshCw, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type {
  AiModelInfo,
  AiProvider,
  AiPublicSettings,
  AiSettingsPatch,
  DetectedAiOption
} from '../../../shared/types'
import { errorMessage } from '../lib/document'

interface Props {
  open: boolean
  settings: AiPublicSettings | null
  onClose: () => void
  onSave: (patch: AiSettingsPatch) => Promise<void>
  onModels: (provider: AiProvider) => Promise<AiModelInfo[]>
}

const OPENAI_PRESETS: Array<{ label: string; baseUrl: string; model: string }> = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'LM Studio', baseUrl: 'http://localhost:1234/v1', model: 'local-model' },
  { label: 'MLX / llama.cpp', baseUrl: 'http://localhost:8080/v1', model: 'default' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { label: 'Perplexity', baseUrl: 'https://api.perplexity.ai', model: 'sonar' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' }
]

export function SettingsDialog({ open, settings, onClose, onSave, onModels }: Props) {
  const [provider, setProvider] = useState<AiProvider>('auto')
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState('http://localhost:11434')
  const [ollamaModel, setOllamaModel] = useState('qwen2.5:7b')
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState('https://api.openai.com/v1')
  const [openaiModel, setOpenaiModel] = useState('gpt-4o-mini')
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash')
  const [claudeModel, setClaudeModel] = useState('claude-sonnet-4-20250514')
  const [cliCommand, setCliCommand] = useState('auto')
  const [activeDetectedId, setActiveDetectedId] = useState('')
  const [temperature, setTemperature] = useState(0.3)
  const [systemPrompt, setSystemPrompt] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [clearKey, setClearKey] = useState(false)
  const [models, setModels] = useState<AiModelInfo[]>([])
  const [detected, setDetected] = useState<DetectedAiOption[]>([])
  const [scanning, setScanning] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)

  const scanDeviceAi = async (): Promise<void> => {
    setScanning(true)
    try {
      setDetected(await window.hanmac.detectAi())
    } catch {
      // ignore
    } finally {
      setScanning(false)
    }
  }

  useEffect(() => {
    if (!open || !settings) return
    setProvider(settings.provider)
    setOllamaBaseUrl(settings.ollamaBaseUrl)
    setOllamaModel(settings.ollamaModel)
    setOpenaiBaseUrl(settings.openaiBaseUrl)
    setOpenaiModel(settings.openaiModel)
    setGeminiModel(settings.geminiModel || 'gemini-2.5-flash')
    setClaudeModel(settings.claudeModel || 'claude-sonnet-4-20250514')
    setCliCommand(settings.cliCommand || 'auto')
    setActiveDetectedId(settings.activeDetectedId || '')
    setTemperature(settings.temperature)
    setSystemPrompt(settings.systemPrompt)
    setApiKey('')
    setClearKey(false)
    setModels([])
    setTestResult(null)
    void scanDeviceAi()
  }, [open, settings])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const loadModels = async (): Promise<void> => {
    setLoadingModels(true)
    setTestResult(null)
    try {
      const list = await onModels(provider)
      setModels(list)
      setTestResult({
        ok: true,
        message:
          list.length > 0
            ? `${list.length}개의 사용 가능한 AI/모델을 찾았습니다.`
            : '연결은 되었지만 목록이 비어 있습니다.'
      })
      if (provider === 'ollama' && !ollamaModel && list[0]) setOllamaModel(list[0].id)
      if (provider === 'openai' && !openaiModel && list[0]) setOpenaiModel(list[0].id)
      if (provider === 'gemini' && !geminiModel && list[0]) setGeminiModel(list[0].id)
      if (provider === 'claude' && !claudeModel && list[0]) setClaudeModel(list[0].id)
    } catch (error) {
      setTestResult({ ok: false, message: errorMessage(error) })
    } finally {
      setLoadingModels(false)
    }
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    setTestResult(null)
    try {
      await onSave({
        provider,
        ollamaBaseUrl,
        ollamaModel,
        openaiBaseUrl,
        openaiModel,
        geminiModel,
        claudeModel,
        cliCommand,
        activeDetectedId,
        temperature,
        systemPrompt,
        ...(apiKey.trim() ? { openaiApiKey: apiKey.trim() } : {}),
        ...(clearKey ? { clearApiKey: true } : {})
      })
      onClose()
    } catch (error) {
      setTestResult({ ok: false, message: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const directDetected = detected.filter((d) => d.kind !== 'app' && d.ready)

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal settings-modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <p className="modal-eyebrow">UNIVERSAL AI</p>
            <h2>AI 설정 (기기 내 모든 AI 연동)</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} title="닫기">
            <X size={17} />
          </button>
        </div>

        <div className="provider-tabs" style={{ flexWrap: 'wrap', gap: '4px' }}>
          {(
            [
              { id: 'auto', label: '자동 감지' },
              { id: 'cli', label: '설치된 CLI' },
              { id: 'ollama', label: 'Ollama 로컬' },
              { id: 'gemini', label: 'Gemini API' },
              { id: 'claude', label: 'Claude API' },
              { id: 'openai', label: 'OpenAI 호환' }
            ] as Array<{ id: AiProvider; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={provider === tab.id ? 'active' : ''}
              onClick={() => {
                setProvider(tab.id)
                setModels([])
                setTestResult(null)
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {provider === 'auto' && (
          <div className="field">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <label style={{ margin: 0 }}>이 기기에서 찾은 AI</label>
              <button
                type="button"
                className="secondary-button small"
                onClick={() => void scanDeviceAi()}
                disabled={scanning}
              >
                <RefreshCw size={12} className={scanning ? 'spin' : ''} /> 다시 찾기
              </button>
            </div>
            {directDetected.length === 0 ? (
              <p className="field-hint">
                현재 직접 호출 가능한 로컬 AI/CLI가 감지되지 않았습니다. Ollama·LM Studio·MLX Core를 실행하거나,
                아래 탭에서 API 키를 입력하거나, AI 패널의 &ldquo;설치된 AI 앱으로 보내기&rdquo;를 사용해 주세요.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {directDetected.map((item) => {
                  const selected = activeDetectedId === item.id || (!activeDetectedId && item === directDetected[0])
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveDetectedId(item.id)
                        if (item.provider === 'ollama' && item.baseUrl) {
                          setOllamaBaseUrl(item.baseUrl)
                          if (item.model) setOllamaModel(item.model)
                        }
                        if (item.provider === 'cli' && item.cliCommand) {
                          setCliCommand(item.cliCommand)
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: selected ? '1.5px solid #a8432f' : '1px solid var(--border, #d8d2c6)',
                        backgroundColor: selected ? 'rgba(168, 67, 47, 0.08)' : 'transparent',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {item.kind === 'cli' ? <Cpu size={15} /> : <Sparkles size={15} />}
                        <div>
                          <div style={{ fontSize: '12.5px', fontWeight: 700 }}>{item.name}</div>
                          <div style={{ fontSize: '11px', opacity: 0.7 }}>{item.detail}</div>
                        </div>
                      </div>
                      {selected && <Check size={15} style={{ color: '#a8432f' }} />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {provider === 'cli' && (
          <div className="field">
            <label htmlFor="cli-cmd">설치된 AI CLI 선택</label>
            <select
              id="cli-cmd"
              value={cliCommand}
              onChange={(e) => setCliCommand(e.target.value)}
              style={{ width: '100%', height: '34px', padding: '0 10px', borderRadius: '8px' }}
            >
              <option value="auto">자동 선택 (설치된 첫 CLI 사용)</option>
              <option value="claude">Claude CLI (claude)</option>
              <option value="gemini">Gemini CLI (gemini)</option>
              <option value="codex">OpenAI Codex CLI (codex)</option>
              <option value="ollama">Ollama CLI (ollama run)</option>
            </select>
            <p className="field-hint">
              컴퓨터에 이미 로그인되어 있는 Claude · Gemini · Codex · Ollama CLI를 별도 API 키 없이 바로 사용합니다.
            </p>
          </div>
        )}

        {provider === 'ollama' && (
          <>
            <div className="field">
              <label htmlFor="ollama-base">서버 주소 (로컬 또는 같은 Wi-Fi PC IP)</label>
              <input
                id="ollama-base"
                value={ollamaBaseUrl}
                onChange={(event) => setOllamaBaseUrl(event.target.value)}
                placeholder="http://localhost:11434"
              />
            </div>
            <div className="field">
              <label htmlFor="ollama-model">모델</label>
              <div className="field-row">
                <input
                  id="ollama-model"
                  list="ollama-model-list"
                  value={ollamaModel}
                  onChange={(event) => setOllamaModel(event.target.value)}
                  placeholder="qwen2.5:7b"
                />
                <button
                  type="button"
                  className="secondary-button small"
                  onClick={() => void loadModels()}
                  disabled={loadingModels}
                >
                  {loadingModels ? <Loader2 size={14} className="spin" /> : null}
                  모델 불러오기
                </button>
                <datalist id="ollama-model-list">
                  {models.map((model) => (
                    <option key={model.id} value={model.id} />
                  ))}
                </datalist>
              </div>
            </div>
          </>
        )}

        {provider === 'gemini' && (
          <>
            <div className="field">
              <label htmlFor="gemini-model">Google Gemini 모델</label>
              <div className="field-row">
                <input
                  id="gemini-model"
                  list="gemini-model-list"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  placeholder="gemini-2.5-flash"
                />
                <button
                  type="button"
                  className="secondary-button small"
                  onClick={() => void loadModels()}
                  disabled={loadingModels}
                >
                  모델 불러오기
                </button>
                <datalist id="gemini-model-list">
                  <option value="gemini-2.5-flash" />
                  <option value="gemini-2.5-pro" />
                  <option value="gemini-2.0-flash" />
                  {models.map((m) => (
                    <option key={m.id} value={m.id} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="field">
              <label htmlFor="gemini-key">Gemini API 키</label>
              <input
                id="gemini-key"
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={settings?.hasApiKey ? '저장된 키 사용 중 — 변경하려면 입력' : 'AIza…'}
                disabled={clearKey}
                autoComplete="off"
              />
            </div>
          </>
        )}

        {provider === 'claude' && (
          <>
            <div className="field">
              <label htmlFor="claude-model">Anthropic Claude 모델</label>
              <input
                id="claude-model"
                list="claude-model-list"
                value={claudeModel}
                onChange={(e) => setClaudeModel(e.target.value)}
                placeholder="claude-sonnet-4-20250514"
              />
              <datalist id="claude-model-list">
                <option value="claude-sonnet-4-20250514" />
                <option value="claude-3-7-sonnet-latest" />
                <option value="claude-3-5-haiku-latest" />
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="claude-key">Claude API 키</label>
              <input
                id="claude-key"
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={settings?.hasApiKey ? '저장된 키 사용 중 — 변경하려면 입력' : 'sk-ant-…'}
                disabled={clearKey}
                autoComplete="off"
              />
            </div>
          </>
        )}

        {provider === 'openai' && (
          <>
            <div className="field">
              <label>빠른 프리셋 선택</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '6px' }}>
                {OPENAI_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="secondary-button small"
                    onClick={() => {
                      setOpenaiBaseUrl(preset.baseUrl)
                      setOpenaiModel(preset.model)
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <label htmlFor="openai-base">Base URL</label>
              <input
                id="openai-base"
                value={openaiBaseUrl}
                onChange={(event) => setOpenaiBaseUrl(event.target.value)}
                placeholder="https://api.openai.com/v1"
              />
            </div>
            <div className="field">
              <label htmlFor="openai-model">모델</label>
              <div className="field-row">
                <input
                  id="openai-model"
                  list="openai-model-list"
                  value={openaiModel}
                  onChange={(event) => setOpenaiModel(event.target.value)}
                  placeholder="gpt-4o-mini"
                />
                <button
                  type="button"
                  className="secondary-button small"
                  onClick={() => void loadModels()}
                  disabled={loadingModels}
                >
                  {loadingModels ? <Loader2 size={14} className="spin" /> : null}
                  모델 불러오기
                </button>
                <datalist id="openai-model-list">
                  {models.map((model) => (
                    <option key={model.id} value={model.id} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="field">
              <label htmlFor="openai-key">API 키 (로컬 서버는 비워 두세요)</label>
              <input
                id="openai-key"
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={
                  settings?.hasApiKey ? '저장된 키 사용 중 — 변경하려면 입력' : 'sk-…'
                }
                disabled={clearKey}
                autoComplete="off"
              />
            </div>
          </>
        )}

        {(provider === 'openai' || provider === 'gemini' || provider === 'claude') && settings?.hasApiKey && (
          <label className="check-row" style={{ marginTop: '-6px', marginBottom: '10px' }}>
            <input
              type="checkbox"
              checked={clearKey}
              onChange={(event) => setClearKey(event.target.checked)}
            />
            저장된 API 키 삭제
          </label>
        )}

        <div className="field">
          <label htmlFor="system-prompt">시스템 프롬프트</label>
          <textarea
            id="system-prompt"
            rows={3}
            value={systemPrompt}
            onChange={(event) => setSystemPrompt(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="temperature">
            창의성 <span className="field-value">{temperature.toFixed(2)}</span>
          </label>
          <input
            id="temperature"
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={temperature}
            onChange={(event) => setTemperature(Number(event.target.value))}
          />
        </div>

        {testResult && (
          <div className={`test-result ${testResult.ok ? 'ok' : 'error'}`}>
            {testResult.ok && <Check size={14} />}
            <span>{testResult.message}</span>
          </div>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => void loadModels()}
            disabled={loadingModels}
          >
            연결 테스트
          </button>
          <div className="spacer" />
          <button type="button" className="secondary-button" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => void save()}
            disabled={saving}
          >
            {saving ? <Loader2 size={15} className="spin" /> : null}
            저장
          </button>
        </div>
      </div>
    </div>
  )
}
