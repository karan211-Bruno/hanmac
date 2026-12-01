# Tooword v0.3.1

**`.Too` · HWP · HWPX · DOC · DOCX · 구글독스(.gdoc / URL) · 맥 페이지스 · Microsoft Publisher(.pub)** 문서를 모두 읽고 편집·저장할 수 있는 **macOS · Windows · iPadOS · Android 태블릿** 멀티플랫폼 워드프로세서입니다.

<br />

## 주요 기능 (v0.3.1)

| 영역 | 지원 내용 |
| --- | --- |
| **문서 열기** | **Tooword (`.Too`)**, **HWP 5.0 / 3.0**(글자·문단 서식 및 표·병합 셀 복원), **HWPX**, **Microsoft Word (`.docx`, `.doc`, `.rtf`)**, **Microsoft Publisher (`.pub`)**, **Google Docs (`.gdoc` 파일 및 공유 URL)**, **OneDrive / SharePoint 공개 문서 URL**, HTML, TXT, Markdown |
| **기본 저장 및 다른 포맷으로 저장** | 기본 저장 **`저장 (⌘S)` → `.Too`** 무손실 포맷 / **`다른 포맷으로 저장하기`** → **HWP (`.hwp`) · HWPX (`.hwpx`) · DOC (`.doc`) · DOCX (`.docx`) · 구글독스 (Google Docs) · 맥 페이지스 (Apple Pages) · Microsoft Publisher (`.pub`)** · PDF · HTML · Markdown · TXT |
| **전체화면 책 보기 모드 (`⇧⌘R`)** | 디바이스 화면 비율(가로·세로 회전)에 맞춘 테두리 없는 100% 전체화면 책 보기 + **화면 꺼짐 방지** 자동 활성화 + 마우스 클릭·우클릭·길게 터치 시 되돌아가기 및 글자·문단 모양 조절 플로팅 메뉴 표시 |
| **유니버설 AI (기기 내 모든 AI 자동 연동)** | 컴퓨터·태블릿에 있는 어떤 AI든 자동 감지·연동 — 로컬 AI(**Ollama · LM Studio · MLX Core · llama.cpp · Jan**), 설치된 CLI(**Claude CLI · Gemini CLI · Codex CLI**), 기기 내장 Web AI, 클라우드 API(**OpenAI · Google Gemini · Anthropic Claude · DeepSeek · Groq · Perplexity · OpenRouter**), 그리고 설치된 AI 앱(**ChatGPT · Claude · Gemini · Copilot · Perplexity · 태블릿 공유 시트**)으로 원클릭 전달 |
| **편집 및 UI** | **Apple Pages(한국어)** 스타일 메뉴 체계, 일본어 **요미카타(후리가나)** 우클릭 자동 달기, 트랙패드/터치 두 손가락 핀치 30%~300% 확대·축소 |
| **지원 플랫폼** | **macOS** (`arm64` & `x64`), **Windows** (`x64` & `arm64` 설치형/포터블/ZIP), **iPadOS** (`.ipa`, `.xcarchive`, Simulator), **Android 태블릿** (`.apk`) |

<br />

## 설치 파일 안내 (v0.3.1)

- **macOS**
  - `Tooword-0.3.1-arm64-mac.dmg` / `Tooword-0.3.1-arm64-mac.zip` (Apple Silicon M1/M2/M3/M4)
  - `Tooword-0.3.1-x64-mac.dmg` / `Tooword-0.3.1-mac.zip` (Intel Mac)
- **Windows**
  - `Tooword-Setup-0.3.1-x64.exe` / `Tooword-Setup-0.3.1-arm64.exe` (Windows 설치 파일)
  - `Tooword-Portable-0.3.1-x64.exe` / `Tooword-0.3.1-win-x64.zip` / `Tooword-0.3.1-win-arm64.zip`
- **Android 태블릿**
  - `Tooword-0.3.1-Android-Tablet.apk` (Android 8.0+ 태블릿 및 모바일 유니버설 서명 APK)
- **iPadOS**
  - `Tooword-0.3.1-iPad.ipa` / `Tooword-0.3.1-iPad.xcarchive.zip` / `Tooword-0.3.1-iPad-Simulator.app.zip`

<br />

## 개발 및 빌드

```bash
npm install
npm run dev                     # 개발 서버 실행
npm run typecheck               # TypeScript 타입 검사
npm run test:formats            # .Too/HWP/HWPX/DOCX/DOC/PUB/구글독스/요미카타 통합 테스트
npm run dist                    # macOS DMG / ZIP 빌드
python3 scripts/generate-ios-project.py  # iPadOS Xcode 프로젝트 생성
python3 scripts/build-android.py         # Android 태블릿 서명 APK 빌드
```

<br />

## 주요 단축키 (Apple Pages 호환)

| 단축키 | 동작 |
| --- | --- |
| `⌘N` | 신규 문서 |
| `⌘O` | 파일 열기 |
| `⇧⌘O` | 구글독스 · 온라인 문서 열기 (URL 및 Finder `.gdoc` 탐색) |
| `⌘S` | 저장 (`.Too`) |
| `⇧⌘S` | 별도 저장 (`.Too`) |
| `⇧⌘R` | 전체화면 책 보기 모드 전환 (`Esc`로 복귀) |
| `⌘P` | 프린트 / PDF 내보내기 |
| `⌘Z` / `⇧⌘Z` | 실행 취소 / 실행 복귀 |
| `⌘B` / `⌘I` / `⌘U` / `⇧⌘X` | 볼드체 / 이탤릭체 / 밑줄체 / 취소선 |
| `⌘]` / `⌘[` | 들여쓰기 단계 증가 / 감소 |
| `⌘Return` / `⌥⌘T` / `⌘K` | 페이지 나누기 / 표 삽입 / 링크 |
| `⌘+` / `⌘-` / `⌘0` | 확대 / 축소 / 실제 크기(100%) |
| `⇧⌘A` / `⇧⌘W` | 포맷 · AI 인스펙터 보기 / 단어 수 보기 |

<br />

## 라이선스

MIT License.
