# Tooword v0.5.0

**`.Too` · HWP · HWPX · DOC · DOCX · 구글독스(.gdoc / URL) · 맥 페이지스 · Microsoft Publisher(.pub)** 문서를 모두 읽고 편집·저장할 수 있는 **macOS · Windows · iPadOS · Android 태블릿** 멀티플랫폼 워드프로세서입니다.

<br />

## 주요 기능 (v0.5.0 — Apple Pages 풀 에디션)

| 영역 | 지원 내용 |
| --- | --- |
| **Apple Pages 스타일 오른쪽 인스펙터 (`⌥⌘I`)** | 상단 우측 `포맷` · `문서` · `AI` 버튼으로 언제든 열고 닫을 수 있는 접이식 사이드바 — 단락 스타일, 서체, 자간, 색상/강조색, 정렬, 행간/문단 간격, 들여쓰기, 표 편집, 용지·여백·머리말/꼬리말, 유니버설 AI까지 한곳에서 조절 |
| **전체 시스템 서체 지원 + 폰트 검색** | OS에 설치된 모든 서체 자동 로드(macOS `atsutil` · Windows `InstalledFontCollection` · Linux `fc-list`) + 한국어·일본어·영문 추천 서체 40여 종 통합, 검색 및 서체 미리보기 지원 |
| **상세 문자·문단 조판 설정** | 자간(`-12% ~ +50%`), 줄 간격/행간(`0.80 ~ 3.00` + 프리셋), 문단 앞/뒤 간격(`0 ~ 60pt`), 첫 줄 들여쓰기(`-36 ~ +72pt`), 왼쪽/오른쪽 여백(`0 ~ 140pt`), 색상·강조색 팔레트 |
| **페이지 단위 보기 · 눈금자 · 축소판** | 용지 크기(`A4`, `Letter`, `B5`, `A5`, `Legal`), 세로/가로 방향, mm 단위 여백, 상단 센티미터(cm) 눈금자(`⌘R`), 왼쪽 페이지 축소판 사이드바(`⌥⌘P`), 머리말/꼬리말 및 쪽 번호, 페이지 경계 구분선 |
| **네이티브 OS 프린트 대화상자 (`⌘P`)** | PDF 강제 저장 대신 운영체제 기본 인쇄 대화상자를 열어 물리 프린터 선택 또는 인쇄기에서 PDF 저장 선택 가능 |
| **문서 열기 / 저장 / 내보내기** | 기본 저장 **`저장 (⌘S)` → `.Too`** 무손실 포맷 / **`다른 포맷으로 저장하기`** → **HWP · HWPX · DOC · DOCX · 구글독스 · 맥 페이지스 · Microsoft Publisher (`.pub`)** · PDF · HTML · Markdown · TXT |
| **전체화면 책 보기 모드 (`⇧⌘R`)** | 디바이스 화면 비율에 맞춘 테두리 없는 100% 전체화면 책 보기 + **화면 꺼짐 방지** 자동 활성화 + 클릭·우클릭·길게 터치 시 되돌아가기 및 글자·문단 조절 플로팅 메뉴 표시 |
| **유니버설 AI (기기 내 모든 AI 자동 연동)** | 로컬 AI(**Ollama · LM Studio · MLX Core · llama.cpp · Jan**), 설치된 CLI(**Claude CLI · Gemini CLI · Codex CLI**), 클라우드 API(**OpenAI · Gemini · Claude · DeepSeek · Groq · Perplexity · OpenRouter**), 설치된 AI 앱 및 태블릿 공유 시트 원클릭 전달 |
| **지원 플랫폼** | **macOS** (`arm64` & `x64`), **Windows** (`x64` & `arm64` 설치형/포터블/ZIP), **iPadOS** (`.ipa`, `.xcarchive`, Simulator), **Android 태블릿** (`.apk`) |

<br />

## 설치 파일 안내 (v0.5.0)

- **macOS**
  - `Tooword-0.5.0-arm64-mac.dmg` / `Tooword-0.5.0-arm64-mac.zip` (Apple Silicon M1/M2/M3/M4)
  - `Tooword-0.5.0-x64-mac.dmg` / `Tooword-0.5.0-mac.zip` (Intel Mac)
- **Windows**
  - `Tooword-Setup-0.5.0-x64.exe` / `Tooword-Setup-0.5.0-arm64.exe` (Windows 설치 파일)
  - `Tooword-Portable-0.5.0-x64.exe` / `Tooword-0.5.0-win-x64.zip` / `Tooword-0.5.0-win-arm64.zip`
- **Android 태블릿**
  - `Tooword-0.5.0-Android-Tablet.apk` (Android 8.0+ 태블릿 및 모바일 유니버설 서명 APK)
- **iPadOS**
  - `Tooword-0.5.0-iPad.ipa` / `Tooword-0.5.0-iPad.xcarchive.zip` / `Tooword-0.5.0-iPad-Simulator.app.zip`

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
| `⌘N` / `⌘O` / `⇧⌘O` | 신규 문서 / 파일 열기 / 구글독스·온라인 문서 열기 |
| `⌘S` / `⇧⌘S` | 저장 (`.Too`) / 별도 저장 (`.Too`) |
| `⌘P` | 네이티브 프린트 대화상자 열기 |
| `⌥⌘I` | 오른쪽 인스펙터 열기 / 닫기 (`포맷 · 문서 · AI`) |
| `⌘R` / `⌥⌘P` | 상단 눈금자 토글 / 왼쪽 페이지 축소판 토글 |
| `⇧⌘R` | 전체화면 책 보기 모드 전환 (`Esc`로 복귀) |
| `⌘Z` / `⇧⌘Z` | 실행 취소 / 실행 복귀 |
| `⌘B` / `⌘I` / `⌘U` / `⇧⌘X` | 볼드체 / 이탤릭체 / 밑줄체 / 취소선 |
| `⌘]` / `⌘[` | 들여쓰기 단계 증가 / 감소 |
| `⌘Return` / `⌥⌘T` / `⌘K` | 페이지 나누기 / 표 삽입 / 링크 |
| `⌘+` / `⌘-` / `⌘0` | 확대 / 축소 / 실제 크기(100%) |
| `⇧⌘A` / `⇧⌘W` | AI 인스펙터 열기 / 단어 수 표시 토글 |

<br />

## 라이선스

MIT License.
