import { clipboard, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { promisify } from 'node:util'
import type {
  AiChatRequest,
  AiChunk,
  AiModelInfo,
  AiProvider,
  DetectedAiOption
} from '../shared/types'
import type { FullAiSettings } from './store'

const execFileAsync = promisify(execFile)

function buildSearchPaths(): string[] {
  const home = homedir()
  const existing = (process.env.PATH ?? '').split(delimiter).filter(Boolean)
  const extras =
    process.platform === 'win32'
      ? [
          join(home, 'AppData', 'Local', 'Programs', 'Ollama'),
          join(home, 'AppData', 'Roaming', 'npm'),
          join(home, '.local', 'bin'),
          'C:\\Program Files\\nodejs'
        ]
      : [
          '/opt/homebrew/bin',
          '/usr/local/bin',
          join(home, '.local', 'bin'),
          join(home, '.npm-global', 'bin'),
          join(home, '.volta', 'bin'),
          join(home, '.asdf', 'shims'),
          '/usr/bin',
          '/bin'
        ]
  return Array.from(new Set([...existing, ...extras]))
}

function findCliBinary(command: string): string | null {
  const paths = buildSearchPaths()
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : ['']
  for (const dir of paths) {
    for (const ext of exts) {
      const candidate = join(dir, `${command}${ext}`)
      if (existsSync(candidate)) return candidate
    }
  }
  return null
}

function childEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: buildSearchPaths().join(delimiter)
  }
}

async function probeOllamaServer(baseUrl: string): Promise<string[] | null> {
  try {
    const res = await fetch(`${trimTrailingSlash(baseUrl)}/api/tags`, {
      signal: AbortSignal.timeout(700)
    })
    if (!res.ok) return null
    const data = (await res.json()) as { models?: Array<{ name?: string; model?: string }> }
    return (data.models ?? [])
      .map((m) => m.name ?? m.model ?? '')
      .filter((n) => n.length > 0)
  } catch {
    return null
  }
}

async function probeOpenAiLocalServer(baseUrl: string): Promise<string[] | null> {
  try {
    const res = await fetch(`${trimTrailingSlash(baseUrl)}/models`, {
      signal: AbortSignal.timeout(650)
    })
    if (!res.ok) return null
    const data = (await res.json()) as { data?: Array<{ id?: string }> }
    if (!Array.isArray(data.data)) return null
    return data.data.map((m) => m.id ?? '').filter((id) => id.length > 0)
  } catch {
    return null
  }
}

function detectInstalledDesktopApps(): DetectedAiOption[] {
  const found: DetectedAiOption[] = []
  const home = homedir()

  if (process.platform === 'darwin') {
    const macApps: Array<{ id: string; name: string; paths: string[] }> = [
      {
        id: 'app:chatgpt',
        name: 'ChatGPT 앱',
        paths: ['/Applications/ChatGPT.app', join(home, 'Applications', 'ChatGPT.app')]
      },
      {
        id: 'app:claude',
        name: 'Claude 앱',
        paths: ['/Applications/Claude.app', join(home, 'Applications', 'Claude.app')]
      },
      {
        id: 'app:gemini',
        name: 'Gemini 앱',
        paths: ['/Applications/Gemini.app', join(home, 'Applications', 'Gemini.app')]
      },
      {
        id: 'app:copilot',
        name: 'Copilot 앱',
        paths: ['/Applications/Copilot.app', join(home, 'Applications', 'Copilot.app')]
      },
      {
        id: 'app:perplexity',
        name: 'Perplexity 앱',
        paths: ['/Applications/Perplexity.app', join(home, 'Applications', 'Perplexity.app')]
      },
      {
        id: 'app:mlx',
        name: 'MLX Core 앱',
        paths: ['/Applications/MLX Core.app', join(home, 'Applications', 'MLX Core.app')]
      },
      {
        id: 'app:lmstudio',
        name: 'LM Studio 앱',
        paths: ['/Applications/LM Studio.app', join(home, 'Applications', 'LM Studio.app')]
      }
    ]
    for (const app of macApps) {
      const hit = app.paths.find((p) => existsSync(p))
      if (hit) {
        found.push({
          id: app.id,
          kind: 'app',
          name: app.name,
          detail: '설치된 데스크톱 AI 앱으로 프롬프트 전달',
          ready: true,
          appTarget: hit
        })
      }
    }
  } else if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
    const progFiles = process.env.ProgramFiles ?? 'C:\\Program Files'
    const winApps: Array<{ id: string; name: string; paths: string[] }> = [
      {
        id: 'app:claude',
        name: 'Claude 앱',
        paths: [join(localApp, 'AnthropicClaude', 'claude.exe')]
      },
      {
        id: 'app:lmstudio',
        name: 'LM Studio 앱',
        paths: [join(localApp, 'LM-Studio', 'LM Studio.exe')]
      },
      {
        id: 'app:ollama',
        name: 'Ollama 앱',
        paths: [join(localApp, 'Programs', 'Ollama', 'ollama app.exe')]
      },
      {
        id: 'app:copilot',
        name: 'Windows Copilot',
        paths: [join(progFiles, 'WindowsApps')]
      }
    ]
    for (const app of winApps) {
      if (app.id === 'app:copilot') {
        found.push({
          id: app.id,
          kind: 'app',
          name: 'Copilot (Windows)',
          detail: '웹/앱으로 프롬프트 복사 후 열기',
          ready: true,
          appTarget: 'https://copilot.microsoft.com'
        })
        continue
      }
      const hit = app.paths.find((p) => existsSync(p))
      if (hit) {
        found.push({
          id: app.id,
          kind: 'app',
          name: app.name,
          detail: '설치된 Windows AI 앱으로 전달',
          ready: true,
          appTarget: hit
        })
      }
    }
  }

  // 웹 AI 바로가기도 항상 보조 수단으로 제공 (앱 미설치 PC에서도 사용 가능)
  const webFallbacks: Array<{ id: string; name: string; url: string }> = [
    { id: 'app:chatgpt', name: 'ChatGPT 웹', url: 'https://chatgpt.com' },
    { id: 'app:gemini', name: 'Gemini 웹', url: 'https://gemini.google.com' },
    { id: 'app:claude', name: 'Claude 웹', url: 'https://claude.ai' },
    { id: 'app:perplexity', name: 'Perplexity 웹', url: 'https://www.perplexity.ai' }
  ]
  for (const wf of webFallbacks) {
    if (!found.some((item) => item.id === wf.id)) {
      found.push({
        id: wf.id,
        kind: 'app',
        name: wf.name,
        detail: '프롬프트 자동 복사 후 브라우저로 열기',
        ready: true,
        appTarget: wf.url
      })
    }
  }

  return found
}

/** 컴퓨터에 실행 중이거나 설치된 모든 AI(로컬 서버 · CLI · 데스크톱 앱)를 자동 탐색한다. */
export async function detectAvailableAi(settings: FullAiSettings): Promise<DetectedAiOption[]> {
  const results: DetectedAiOption[] = []

  const ollamaCandidates = Array.from(
    new Set([trimTrailingSlash(settings.ollamaBaseUrl || 'http://127.0.0.1:11434'), 'http://127.0.0.1:11434'])
  )

  const localOpenAiCandidates: Array<{ id: string; name: string; baseUrl: string }> = [
    { id: 'local:lmstudio', name: 'LM Studio (로컬)', baseUrl: 'http://127.0.0.1:1234/v1' },
    { id: 'local:mlx8080', name: 'MLX / llama.cpp (8080)', baseUrl: 'http://127.0.0.1:8080/v1' },
    { id: 'local:mlx8000', name: 'MLX / vLLM (8000)', baseUrl: 'http://127.0.0.1:8000/v1' },
    { id: 'local:jan', name: 'Jan 로컬 AI (1337)', baseUrl: 'http://127.0.0.1:1337/v1' }
  ]

  const [ollamaResList, openAiResList] = await Promise.all([
    Promise.all(ollamaCandidates.map(async (url) => ({ url, models: await probeOllamaServer(url) }))),
    Promise.all(
      localOpenAiCandidates.map(async (cand) => ({
        ...cand,
        models: await probeOpenAiLocalServer(cand.baseUrl)
      }))
    )
  ])

  const ollamaHit = ollamaResList.find((r) => r.models !== null)
  if (ollamaHit && ollamaHit.models) {
    results.push({
      id: 'local:ollama',
      kind: 'local-server',
      name: 'Ollama (로컬 실행 중)',
      detail:
        ollamaHit.models.length > 0
          ? `${ollamaHit.url} · 모델 ${ollamaHit.models.length}개 (${ollamaHit.models[0]})`
          : `${ollamaHit.url} · 실행 중`,
      ready: ollamaHit.models.length > 0,
      provider: 'ollama',
      baseUrl: ollamaHit.url,
      model: ollamaHit.models[0] ?? settings.ollamaModel,
      models: ollamaHit.models
    })
  }

  for (const hit of openAiResList) {
    if (hit.models && hit.models.length > 0) {
      results.push({
        id: hit.id,
        kind: 'local-server',
        name: hit.name,
        detail: `${hit.baseUrl} · ${hit.models[0]}`,
        ready: true,
        provider: 'openai',
        baseUrl: hit.baseUrl,
        model: hit.models[0],
        models: hit.models
      })
    }
  }

  // 설치된 CLI AI 엔진 감지 (API 키 없이 로그인된 계정 그대로 앱 안에서 즉시 실행 가능)
  const cliSpecs: Array<{ cmd: string; id: string; name: string }> = [
    { cmd: 'claude', id: 'cli:claude', name: 'Claude CLI (설치됨)' },
    { cmd: 'gemini', id: 'cli:gemini', name: 'Gemini CLI (설치됨)' },
    { cmd: 'codex', id: 'cli:codex', name: 'Codex CLI (설치됨)' }
  ]
  for (const spec of cliSpecs) {
    const binPath = findCliBinary(spec.cmd)
    if (binPath) {
      results.push({
        id: spec.id,
        kind: 'cli',
        name: spec.name,
        detail: `${binPath} · 앱 안에서 바로 응답 생성`,
        ready: true,
        provider: 'cli',
        cliCommand: spec.cmd
      })
    }
  }

  // Ollama 서버가 꺼져 있더라도 ollama CLI가 설치되어 있으면 목록에 표시
  if (!ollamaHit) {
    const ollamaBin = findCliBinary('ollama')
    if (ollamaBin) {
      results.push({
        id: 'cli:ollama',
        kind: 'cli',
        name: 'Ollama CLI (설치됨)',
        detail: `${ollamaBin} · 모델: ${settings.ollamaModel || '자동'}`,
        ready: true,
        provider: 'cli',
        cliCommand: 'ollama',
        model: settings.ollamaModel
      })
    }
  }

  // 설치된 데스크톱 AI 앱 + 웹 AI 바로가기 추가
  results.push(...detectInstalledDesktopApps())

  return results
}

export async function sendToExternalAi(
  appTarget: string,
  promptText: string
): Promise<{ launched: boolean; message: string }> {
  clipboard.writeText(promptText)
  if (/^https?:\/\//i.test(appTarget)) {
    await shell.openExternal(appTarget)
    return {
      launched: true,
      message: 'AI 페이지를 열고 요청 내용을 클립보드에 복사했습니다. 바로 붙여넣기(⌘V / Ctrl+V) 하세요.'
    }
  }
  if (process.platform === 'darwin') {
    await execFileAsync('/usr/bin/open', ['-a', appTarget])
    const appName = appTarget.split('/').pop()?.replace(/\.app$/i, '') ?? 'AI 앱'
    return {
      launched: true,
      message: `${appName} 앱을 열고 요청 내용을 클립보드에 복사했습니다. ⌘V로 바로 붙여넣으세요.`
    }
  }
  if (process.platform === 'win32') {
    const err = await shell.openPath(appTarget)
    if (err) throw new Error(err)
    return {
      launched: true,
      message: 'AI 앱을 열고 요청 내용을 클립보드에 복사했습니다. Ctrl+V로 바로 붙여넣으세요.'
    }
  }
  return {
    launched: false,
    message: '요청 내용을 클립보드에 복사했습니다. 사용 중인 AI 앱에 붙여넣으세요.'
  }
}

export async function listModels(
  provider: AiProvider,
  settings: FullAiSettings
): Promise<AiModelInfo[]> {
  if (provider === 'auto') {
    const detected = await detectAvailableAi(settings)
    const direct = detected.filter((d) => d.kind !== 'app' && d.ready)
    return direct.map((d) => ({
      id: d.model ? `${d.id}::${d.model}` : d.id,
      label: d.model ? `${d.name} — ${d.model}` : d.name
    }))
  }

  if (provider === 'cli') {
    const detected = await detectAvailableAi(settings)
    return detected
      .filter((d) => d.kind === 'cli')
      .map((d) => ({ id: d.cliCommand ?? d.id, label: d.name }))
  }

  if (provider === 'gemini') {
    if (!settings.openaiApiKey) {
      return [
        { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
        { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
        { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash' }
      ]
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
      settings.openaiApiKey
    )}`
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) throw await responseError(res, 'Gemini')
    const data = (await res.json()) as { models?: Array<{ name?: string; displayName?: string }> }
    return (data.models ?? [])
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter((id) => id.includes('gemini'))
      .map((id) => ({ id, label: id }))
  }

  if (provider === 'claude') {
    return [
      { id: 'claude-sonnet-4-20250514', label: 'claude-sonnet-4-20250514' },
      { id: 'claude-3-7-sonnet-latest', label: 'claude-3-7-sonnet-latest' },
      { id: 'claude-3-5-haiku-latest', label: 'claude-3-5-haiku-latest' }
    ]
  }

  if (provider === 'ollama') {
    const base = trimTrailingSlash(settings.ollamaBaseUrl)
    const response = await fetch(`${base}/api/tags`, {
      signal: AbortSignal.timeout(10_000)
    })
    if (!response.ok) throw await responseError(response, 'Ollama')
    const data = (await response.json()) as {
      models?: Array<{ name?: string; model?: string }>
    }
    return (data.models ?? [])
      .map((model) => model.name ?? model.model ?? '')
      .filter((name) => name.length > 0)
      .map((name) => ({ id: name, label: name }))
  }

  const base = trimTrailingSlash(settings.openaiBaseUrl)
  const headers: Record<string, string> = {}
  if (settings.openaiApiKey) headers.Authorization = `Bearer ${settings.openaiApiKey}`
  const response = await fetch(`${base}/models`, {
    headers,
    signal: AbortSignal.timeout(10_000)
  })
  if (!response.ok) throw await responseError(response, 'AI')
  const data = (await response.json()) as { data?: Array<{ id?: string }> }
  return (data.data ?? [])
    .map((model) => model.id ?? '')
    .filter((id) => id.length > 0)
    .map((id) => ({ id, label: id }))
}

export async function chat(
  request: AiChatRequest,
  settings: FullAiSettings,
  send: (chunk: AiChunk) => void,
  signal: AbortSignal
): Promise<string> {
  const messages = [...request.messages]
  if (!messages.some((message) => message.role === 'system') && settings.systemPrompt.trim()) {
    messages.unshift({ role: 'system', content: settings.systemPrompt })
  }
  const temperature = clampTemperature(request.temperature ?? settings.temperature)

  if (settings.provider === 'auto') {
    const detected = await detectAvailableAi(settings)
    const runnable = detected.filter((d) => d.kind !== 'app' && d.ready)
    const chosen =
      (settings.activeDetectedId
        ? runnable.find((d) => d.id === settings.activeDetectedId)
        : undefined) ?? runnable[0]

    if (chosen) {
      if (chosen.provider === 'ollama' && chosen.baseUrl) {
        return chatOllama(
          request,
          messages,
          request.model || chosen.model || settings.ollamaModel,
          temperature,
          { ...settings, ollamaBaseUrl: chosen.baseUrl },
          send,
          signal
        )
      }
      if (chosen.provider === 'openai' && chosen.baseUrl) {
        return chatOpenAI(
          request,
          messages,
          request.model || chosen.model || settings.openaiModel,
          temperature,
          { ...settings, openaiBaseUrl: chosen.baseUrl, openaiApiKey: '' },
          send,
          signal
        )
      }
      if (chosen.provider === 'cli' && chosen.cliCommand) {
        return chatCli(request, messages, chosen.cliCommand, chosen.model || settings.ollamaModel, send, signal)
      }
    }

    // 로컬/CLI가 없으면 API 키가 설정된 클라우드 API 사용
    if (settings.openaiApiKey) {
      return chatOpenAI(
        request,
        messages,
        request.model || settings.openaiModel,
        temperature,
        settings,
        send,
        signal
      )
    }

    throw new Error(
      '실행 중인 로컬 AI나 CLI를 찾지 못했습니다. 아래 "기기 AI 앱으로 보내기"를 누르거나 AI 설정에서 Ollama·LM Studio·API 키를 연결해 주세요.'
    )
  }

  if (settings.provider === 'cli') {
    const detected = await detectAvailableAi(settings)
    const cliTarget =
      settings.cliCommand && settings.cliCommand !== 'auto'
        ? settings.cliCommand
        : detected.find((d) => d.kind === 'cli')?.cliCommand
    if (!cliTarget) {
      throw new Error('설치된 AI CLI(claude, gemini, codex, ollama)를 찾지 못했습니다.')
    }
    return chatCli(request, messages, cliTarget, request.model || settings.ollamaModel, send, signal)
  }

  if (settings.provider === 'gemini') {
    return chatGemini(
      request,
      messages,
      request.model || settings.geminiModel || 'gemini-2.5-flash',
      temperature,
      settings,
      send,
      signal
    )
  }

  if (settings.provider === 'claude') {
    return chatClaude(
      request,
      messages,
      request.model || settings.claudeModel || 'claude-sonnet-4-20250514',
      temperature,
      settings,
      send,
      signal
    )
  }

  if (settings.provider === 'ollama') {
    return chatOllama(
      request,
      messages,
      request.model || settings.ollamaModel,
      temperature,
      settings,
      send,
      signal
    )
  }

  return chatOpenAI(
    request,
    messages,
    request.model || settings.openaiModel,
    temperature,
    settings,
    send,
    signal
  )
}

async function chatCli(
  request: AiChatRequest,
  messages: AiChatRequest['messages'],
  cliCommand: string,
  ollamaModel: string,
  send: (chunk: AiChunk) => void,
  signal: AbortSignal
): Promise<string> {
  const binPath = findCliBinary(cliCommand)
  if (!binPath) {
    throw new Error(`${cliCommand} CLI를 찾지 못했습니다.`)
  }

  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n')
  const userText = messages
    .filter((m) => m.role !== 'system')
    .map((m) => m.content)
    .join('\n\n')
  const combinedPrompt = systemText ? `${systemText}\n\n${userText}` : userText

  let args: string[] = []
  let useStdin = false
  if (cliCommand === 'claude') {
    args = ['-p', '--output-format', 'text']
    useStdin = true
  } else if (cliCommand === 'gemini') {
    args = ['-p', combinedPrompt]
    useStdin = false
  } else if (cliCommand === 'codex') {
    args = ['exec', combinedPrompt]
    useStdin = false
  } else if (cliCommand === 'ollama') {
    const model = ollamaModel || 'qwen2.5:7b'
    args = ['run', model]
    useStdin = true
  } else {
    args = ['-p', combinedPrompt]
  }

  return new Promise<string>((resolve, reject) => {
    const child = spawn(binPath, args, {
      env: childEnv(),
      stdio: ['pipe', 'pipe', 'pipe']
    })

    let full = ''
    let stderrText = ''

    const onAbort = (): void => {
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
    }
    signal.addEventListener('abort', onAbort, { once: true })

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8')
      if (text) {
        full += text
        send({ requestId: request.requestId, delta: text })
      }
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf8')
    })

    child.on('error', (err) => {
      signal.removeEventListener('abort', onAbort)
      reject(new Error(`${cliCommand} 실행 실패: ${err.message}`))
    })

    child.on('close', (code) => {
      signal.removeEventListener('abort', onAbort)
      if (signal.aborted) {
        resolve(full)
        return
      }
      if (code !== 0 && !full.trim()) {
        reject(
          new Error(
            `${cliCommand} CLI 응답 오류 (종료 코드 ${code}): ${stderrText.trim().slice(0, 260)}`
          )
        )
        return
      }
      resolve(full.trim())
    })

    if (useStdin) {
      child.stdin.write(combinedPrompt, 'utf8')
    }
    child.stdin.end()
  })
}

async function chatGemini(
  request: AiChatRequest,
  messages: AiChatRequest['messages'],
  model: string,
  temperature: number,
  settings: FullAiSettings,
  send: (chunk: AiChunk) => void,
  signal: AbortSignal
): Promise<string> {
  if (!settings.openaiApiKey) {
    throw new Error('Google Gemini API 키가 필요합니다. AI 설정에서 API 키를 입력해 주세요.')
  }
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n')
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }))

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(settings.openaiApiKey)}`

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
      contents,
      generationConfig: { temperature }
    }),
    signal
  })

  if (!response.ok) throw await responseError(response, 'Gemini')
  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? ''
  if (text) send({ requestId: request.requestId, delta: text })
  return text
}

async function chatClaude(
  request: AiChatRequest,
  messages: AiChatRequest['messages'],
  model: string,
  temperature: number,
  settings: FullAiSettings,
  send: (chunk: AiChunk) => void,
  signal: AbortSignal
): Promise<string> {
  if (!settings.openaiApiKey) {
    throw new Error('Anthropic Claude API 키가 필요합니다. AI 설정에서 API 키를 입력해 주세요.')
  }
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n')
  const anthropicMessages = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }))

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': settings.openaiApiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature,
      ...(systemText ? { system: systemText } : {}),
      messages: anthropicMessages
    }),
    signal
  })

  if (!response.ok) throw await responseError(response, 'Claude')
  const data = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>
  }
  const text =
    data.content
      ?.filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('')
      .trim() ?? ''
  if (text) send({ requestId: request.requestId, delta: text })
  return text
}

async function chatOllama(
  request: AiChatRequest,
  messages: AiChatRequest['messages'],
  model: string,
  temperature: number,
  settings: FullAiSettings,
  send: (chunk: AiChunk) => void,
  signal: AbortSignal
): Promise<string> {
  const base = trimTrailingSlash(settings.ollamaBaseUrl)
  const response = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      options: { temperature }
    }),
    signal
  })

  if (!response.ok) throw await responseError(response, 'Ollama')
  if (!response.body) throw new Error('Ollama 응답 스트림을 받지 못했습니다.')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''

  const handleLine = (line: string): void => {
    const trimmed = line.trim()
    if (!trimmed) return
    let parsed: {
      message?: { content?: string }
      response?: string
      done?: boolean
      error?: string
    }
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      return
    }
    if (parsed.error) throw new Error(parsed.error)
    const delta = parsed.message?.content ?? parsed.response ?? ''
    if (delta) {
      full += delta
      send({ requestId: request.requestId, delta })
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let newline = buffer.indexOf('\n')
    while (newline >= 0) {
      handleLine(buffer.slice(0, newline))
      buffer = buffer.slice(newline + 1)
      newline = buffer.indexOf('\n')
    }
  }
  buffer += decoder.decode()
  handleLine(buffer)

  return full
}

async function chatOpenAI(
  request: AiChatRequest,
  messages: AiChatRequest['messages'],
  model: string,
  temperature: number,
  settings: FullAiSettings,
  send: (chunk: AiChunk) => void,
  signal: AbortSignal
): Promise<string> {
  const base = trimTrailingSlash(settings.openaiBaseUrl)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (settings.openaiApiKey) headers.Authorization = `Bearer ${settings.openaiApiKey}`

  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, messages, stream: true, temperature }),
    signal
  })

  if (!response.ok) throw await responseError(response, 'AI')

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown }; text?: string }>
      error?: { message?: string } | string
    }
    if (data.error) {
      throw new Error(
        typeof data.error === 'string' ? data.error : data.error.message ?? 'AI 요청에 실패했습니다.'
      )
    }
    const text = contentOf(data.choices?.[0]?.message?.content) || data.choices?.[0]?.text || ''
    if (text) send({ requestId: request.requestId, delta: text })
    return text
  }

  if (!response.body) throw new Error('AI 응답 스트림을 받지 못했습니다.')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''

  const handleLine = (rawLine: string): void => {
    let line = rawLine.trim()
    if (!line || line.startsWith(':')) return
    if (line.startsWith('data:')) line = line.slice(5).trim()
    if (!line || line === '[DONE]') return
    let parsed: {
      choices?: Array<{ delta?: { content?: unknown }; text?: string }>
      error?: { message?: string } | string
    }
    try {
      parsed = JSON.parse(line)
    } catch {
      return
    }
    if (parsed.error) {
      throw new Error(
        typeof parsed.error === 'string' ? parsed.error : parsed.error.message ?? 'AI 요청에 실패했습니다.'
      )
    }
    const delta = contentOf(parsed.choices?.[0]?.delta?.content) || parsed.choices?.[0]?.text || ''
    if (delta) {
      full += delta
      send({ requestId: request.requestId, delta })
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let newline = buffer.indexOf('\n')
    while (newline >= 0) {
      handleLine(buffer.slice(0, newline))
      buffer = buffer.slice(newline + 1)
      newline = buffer.indexOf('\n')
    }
  }
  buffer += decoder.decode()
  handleLine(buffer)

  return full
}

function contentOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object' && 'text' in item) {
          const text = (item as { text?: unknown }).text
          return typeof text === 'string' ? text : ''
        }
        return ''
      })
      .join('')
  }
  return ''
}

async function responseError(response: Response, label: string): Promise<Error> {
  let detail = ''
  try {
    const text = await response.text()
    try {
      const json = JSON.parse(text) as {
        error?: { message?: string } | string
        message?: string
      }
      detail =
        typeof json.error === 'string'
          ? json.error
          : json.error?.message ?? json.message ?? text
    } catch {
      detail = text
    }
  } catch {
    // 무시
  }

  const hint =
    response.status === 401
      ? ' API 키를 확인해 주세요.'
      : response.status === 404
        ? ' 모델 이름과 주소를 확인해 주세요.'
        : response.status === 0
          ? ' 서버가 실행 중인지 확인해 주세요.'
          : ''
  const suffix = detail ? `\n${String(detail).slice(0, 300)}` : ''
  return new Error(`${label} 요청에 실패했습니다. (${response.status})${hint}${suffix}`)
}

function trimTrailingSlash(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

function clampTemperature(value: number): number {
  if (!Number.isFinite(value)) return 0.3
  return Math.max(0, Math.min(2, value))
}
