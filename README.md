# Tooword v0.3.0

**`.Too` · HWP · HWPX · DOC · DOCX · 구글독스(.gdoc / URL) · 맥 페이지스 · Microsoft Publisher(.pub)** 문서를 모두 읽고 편집·저장할 수 있는 **macOS · iPadOS · Android 태블릿** 멀티플랫폼 워드프로세서입니다.

<br />

## 주요 기능 (v0.3.0)

| 영역 | 지원 내용 |
| --- | --- |
| **문서 열기** | **Tooword (`.Too`)**, **HWP 5.0 / 3.0**(글자·문단 서식 및 표·병합 셀 복원), **HWPX**, **Microsoft Word (`.docx`, `.doc`, `.rtf`)**, **Microsoft Publisher (`.pub`)**, **Google Docs (`.gdoc` 파일 및 공유 URL)**, **OneDrive / SharePoint 공개 문서 URL**, HTML, TXT, Markdown |
| **기본 저장 및 다른 포맷으로 저장** | 기본 저장 **`저장 (⌘S)` → `.Too`** 무손실 포맷 / **`다른 포맷으로 저장하기`** → **HWP (`.hwp`) · HWPX (`.hwpx`) · DOC (`.doc`) · DOCX (`.docx`) · 구글독스 (Google Docs) · 맥 페이지스 (Apple Pages) · Microsoft Publisher (`.pub`)** · PDF · HTML · Markdown · TXT |
| **전체화면 책 보기 모드 (`⇧⌘R`)** | 모든 메뉴 숨김 + 테두리 없는 화면 100% 전체 채움(두 쪽 책 / 한 쪽 책 / 연속 스크롤) + **화면 꺼짐 방지** 자동 활성화 + 마우스 클릭·우클릭·길게 터치 시 되돌아가기 및 글자 크기·문단 모양 조절 플로팅 메뉴 표시 |
| **편집 및 UI** | **Apple Pages(한국어)** 스타일 메뉴 체계(`Tooword / 파일 / 편집 / 삽입 / 포맷 / 보기 / 지능형 기능 / 윈도우 / 도움말`), 단락 스타일·서체·크기·색·하이라이트, 표(행/열 추가·삭제·셀 병합/해제), 링크, 페이지 나누기, 구분선 |
| **일본어 요미카타 (후리가나)** | 일본어 한자를 드래그해 **우클릭 → `요미카타(문자읽기) 위에 표시`** 선택 시 형태소 분석을 통해 한자 위에 히라가나 읽기를 작게 자동 표시 (`직접 입력/수정` 및 `지우기` 지원, `.Too` · HWPX · DOCX `<w:ruby>` · PDF · HTML 저장 호환) |
| **확대 / 축소** | **맥북 트랙패드 두 손가락 핀치(벌리기/오므리기)** 및 **iPad / Android 태블릿 두 손가락 터치 핀치**로 문서 용지 30% ~ 300% 연속 확대·축소 |
| **지능형 기능 (AI)** | 로컬 **Ollama** 및 **OpenAI 호환 API** 연동 — 요약·다듬기·번역·이어쓰기·사용자 지시 |
| **지원 플랫폼** | **macOS** (Apple Silicon `arm64` & Intel `x64`), **iPadOS** (`.ipa`, `.xcarchive`, Simulator), **Android 태블릿** (`.apk`, 삼성 DeX 및 멀티윈도우 화면 분할 지원) |

<br />

## 설치 파일 안내 (v0.3.0)

- **macOS**
  - `Tooword-0.3.0-arm64-mac.dmg` / `Tooword-0.3.0-arm64-mac.zip` (Apple Silicon M1/M2/M3/M4)
  - `Tooword-0.3.0-x64-mac.dmg` / `Tooword-0.3.0-mac.zip` (Intel Mac)
- **Android 태블릿**
  - `Tooword-0.3.0-Android-Tablet.apk` (Android 8.0+ 태블릿 및 모바일 유니버설 서명 APK)
- **iPadOS**
  - `Tooword-0.3.0-iPad.ipa` / `Tooword-0.3.0-iPad.xcarchive.zip` / `Tooword-0.3.0-iPad-Simulator.app.zip`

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
