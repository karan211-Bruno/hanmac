import type { PageSetupConfig } from '../../../shared/pageSetup'

export type TemplateCategory = 'all' | 'basic' | 'report' | 'newsletter' | 'book' | 'letter' | 'edu'

export interface DocumentTemplate {
  id: string
  title: string
  subtitle: string
  category: Exclude<TemplateCategory, 'all'>
  accent: string
  paperTint: string
  badge: string
  pageSetup?: Partial<PageSetupConfig>
  html: string
}

export const TEMPLATE_CATEGORIES: Array<{ key: TemplateCategory; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'basic', label: '기본' },
  { key: 'report', label: '보고서' },
  { key: 'newsletter', label: '뉴스레터 · 다단' },
  { key: 'book', label: '책 · 원고' },
  { key: 'letter', label: '편지 · 공문' },
  { key: 'edu', label: '교육 · 수료증' }
]

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'blank',
    title: '빈 문서',
    subtitle: '깨끗한 A4 세로 페이지에서 바로 시작',
    category: 'basic',
    accent: '#a8432f',
    paperTint: '#fffdf8',
    badge: 'A4 기본',
    pageSetup: { columns: 1, orientation: 'portrait', pageBgColor: '#fffdf8' },
    html: '<p></p>'
  },
  {
    id: 'business-report',
    title: '비즈니스 보고서',
    subtitle: '요약 박스 · 핵심 지표 표 · 차트 포함',
    category: 'report',
    accent: '#1e3a5f',
    paperTint: '#ffffff',
    badge: '보고서',
    pageSetup: { columns: 1, headerText: '2026 분기 성과 보고서', showPageNumbers: true, pageBgColor: '#ffffff' },
    html: `<h1>2026년 1분기 업무 성과 보고서</h1>
<p style="color:#6b6356;">작성일: 2026년 12월 · 작성 부서: 기획전략팀</p>
<p data-para-bg="#ebf2fc" data-para-border="left" data-para-border-color="#1e3a5f" data-para-border-width="3" style="background-color:#ebf2fc; border-left:3px solid #1e3a5f; padding:8px 12px; border-radius:4px;"><strong>핵심 요약:</strong> 이번 분기 전체 목표 달성률은 118%를 기록했으며, 신규 고객 유입과 리텐션 지표가 모두 전년 대비 크게 개선되었습니다.</p>
<h2>1. 주요 성과 지표</h2>
<table data-table-theme="navy" data-zebra="true" data-border-preset="all" data-table-width="100%" data-table-align="center" data-cell-padding="8">
  <tbody>
    <tr><th>구분</th><th>목표</th><th>실적</th><th>달성률</th></tr>
    <tr><td>매출 성장</td><td>100억</td><td>118억</td><td>118%</td></tr>
    <tr><td>신규 가입</td><td>25,000명</td><td>31,400명</td><td>125.6%</td></tr>
    <tr><td>고객 만족도</td><td>4.5 / 5.0</td><td>4.8 / 5.0</td><td>106.7%</td></tr>
  </tbody>
</table>
<h2>2. 분기별 추이</h2>
<div data-tooword-chart="true" data-chart-type="bar" data-title="분기별 성과 추이" data-labels="1분기,2분기,3분기,4분기" data-values="72,88,104,118" data-accent="#1e3a5f" data-width="85"></div>
<h2>3. 다음 분기 실행 계획</h2>
<ul><li>핵심 제품 기능 고도화 및 사용자 피드백 즉시 반영</li><li>글로벌 멀티플랫폼(macOS · Windows · Ubuntu · iPad · Android) 배포 자동화</li></ul>`
  },
  {
    id: 'newsletter-2col',
    title: '2단 뉴스레터 · 소식지',
    subtitle: 'Apple Pages 스타일 2단 레이아웃과 구분선',
    category: 'newsletter',
    accent: '#9d3a27',
    paperTint: '#fffdf8',
    badge: '2단 소식지',
    pageSetup: { columns: 1, headerText: '월간 소식지 · 제 12호', showPageNumbers: true, pageBgColor: '#fffdf8' },
    html: `<h1 style="text-align:center;">월간 커뮤니티 뉴스레터</h1>
<p style="text-align:center; color:#7a7060;">2026년 12월호 · 발행처: 편집위원회</p>
<hr />
<div data-columns-section="true" data-cols="2" data-gap-mm="10" data-rule="solid" data-rule-color="#d5cebf" class="tooword-columns-section" style="column-count:2; column-gap:10mm; column-rule:1px solid #d5cebf;">
  <h2>이달의 주요 소식</h2>
  <p data-drop-cap="true">새 계절을 맞아 더욱 풍성한 이야기와 새로운 프로젝트 소식을 전해 드립니다. 두 단으로 나누어진 신문·잡지 형식의 편집을 통해 긴 기사도 한눈에 시원하게 읽을 수 있습니다.</p>
  <p>오른쪽 포맷 인스펙터의 <strong>레이아웃</strong> 탭에서 단 개수(2~4단), 단 간격, 구분선 스타일을 실시간으로 조절하실 수 있습니다.</p>
  <div data-column-break="true" class="tooword-column-break" contenteditable="false"><span class="tooword-column-break-label">단 나누기 (다음 단으로)</span></div>
  <h2>다가오는 일정 안내</h2>
  <ul><li>12월 10일 — 연말 정기 모임 및 강연</li><li>12월 18일 — 겨울 워크숍 및 전시회</li><li>12월 24일 — 송년 음악회</li></ul>
  <p data-para-bg="#f7f3ea" style="background-color:#f7f3ea; padding:7px 10px; border-radius:4px;"><strong>알림:</strong> 행사 참여 신청은 홈페이지 또는 사무국으로 문의해 주세요.</p>
</div>`
  },
  {
    id: 'book-chapter',
    title: '책 · 소설 원고 (드롭캡)',
    subtitle: '장 제목, 첫 글자 장식(Drop Cap), EPUB 출판 최적화',
    category: 'book',
    accent: '#6b4c35',
    paperTint: '#fcf8ee',
    badge: '전자책 · EPUB',
    pageSetup: {
      columns: 1,
      marginTop: 26,
      marginBottom: 26,
      marginLeft: 30,
      marginRight: 30,
      headerText: '제1장. 여정의 시작',
      showPageNumbers: true,
      pageBgColor: '#fcf8ee'
    },
    html: `<p style="text-align:center; color:#8c8372; letter-spacing:0.15em;">CHAPTER 01</p>
<h1 style="text-align:center;">여정의 시작</h1>
<hr />
<p data-drop-cap="true" style="line-height:2.05; text-align:justify;">오래된 서재 창문 너머로 아침 햇살이 조용히 스며들었다. 책상 위에 놓인 원고지 한 장에는 아직 쓰이지 않은 수많은 이야기의 첫 문장이 기다리고 있었다.</p>
<p style="line-height:2.05; text-align:justify; text-indent:16pt;">책 보기 모드(⇧⌘R)로 전환하면 트랙패드 두 손가락 좌우 밀기로 실제 책처럼 페이지를 넘겨 읽을 수 있으며, 완고 후에는 <strong>EPUB 전자책(.epub)</strong>으로 내보내 Apple Books에서 바로 열어볼 수 있습니다.</p>
<blockquote>“좋은 문장은 독자의 호흡을 닮아 있다.”</blockquote>`
  },
  {
    id: 'formal-letter',
    title: '공식 편지 · 공문서',
    subtitle: '깔끔한 수신·발신·제목·서명 레이아웃',
    category: 'letter',
    accent: '#2f6b57',
    paperTint: '#ffffff',
    badge: '공문 · 편지',
    pageSetup: { columns: 1, showPageNumbers: false, pageBgColor: '#ffffff' },
    html: `<p style="text-align:right; color:#6b6356;">문서번호: 제 2026-1203 호<br />시행일자: 2026년 12월 3일</p>
<h2>협조 요청 및 안내의 건</h2>
<p><strong>수신:</strong> 관계자 귀하<br /><strong>참조:</strong> 담당 부서장</p>
<hr />
<p style="line-height:1.95;">안녕하십니까. 귀 기관의 무궁한 발전을 기원합니다.</p>
<p style="line-height:1.95;">아래와 같이 주요 업무 협조 사항을 안내드리오니 검토 후 회신해 주시면 감사하겠습니다.</p>
<table data-table-theme="classic" data-border-preset="all" data-table-width="100%" data-table-align="center" data-cell-padding="8">
  <tbody>
    <tr><th>항목</th><th>세부 내용</th></tr>
    <tr><td>일시</td><td>2026년 12월 15일 (화) 오후 2시</td></tr>
    <tr><td>장소</td><td>본관 3층 대회의실</td></tr>
    <tr><td>담당자</td><td>홍길동 팀장 (contact@example.com)</td></tr>
  </tbody>
</table>
<p style="margin-top:28pt; text-align:right;"><strong>발신기관 대표자 (인)</strong></p>`
  },
  {
    id: 'study-notes',
    title: '강의 계획 · 학습 노트',
    subtitle: '목차, 핵심 정리 박스, 수식 및 시간표',
    category: 'edu',
    accent: '#2563eb',
    paperTint: '#ffffff',
    badge: '강의 · 노트',
    pageSetup: { columns: 1, headerText: '2026 학기 강의 노트', showPageNumbers: true, pageBgColor: '#ffffff' },
    html: `<h1>강의 노트: 현대 물리학과 수학의 이해</h1>
<p style="color:#6b6356;">담당 교수 · 3주차 핵심 정리</p>
<h2>1. 핵심 공식</h2>
<div data-tooword-equation="true" data-formula="E = mc²   |   ∫₀^∞ e^(-x²) dx = √π / 2"></div>
<h2>2. 주차별 학습 일정</h2>
<table data-table-theme="forest" data-zebra="true" data-border-preset="all" data-table-width="100%" data-table-align="center" data-cell-padding="8">
  <tbody>
    <tr><th>주차</th><th>주제</th><th>과제</th></tr>
    <tr><td>1주차</td><td>기초 개념 및 역사</td><td>교재 1장 읽기</td></tr>
    <tr><td>2주차</td><td>핵심 원리와 증명</td><td>연습문제 1~5번</td></tr>
    <tr><td>3주차</td><td>응용 사례 분석</td><td>발표 자료 준비</td></tr>
  </tbody>
</table>
<h2>3. 핵심 메모</h2>
<p data-para-bg="#fef6d8" style="background-color:#fef6d8; padding:8px 10px; border-radius:4px;">중요 포인트는 왼쪽 사이드바의 <strong>책갈피</strong> 또는 <strong>메모</strong>에 기록해 두면 언제든 바로 이동할 수 있습니다.</p>`
  },
  {
    id: 'certificate',
    title: '수료증 · 상장 (가로)',
    subtitle: '가로 방향 상장 레이아웃과 장식 테두리',
    category: 'edu',
    accent: '#9a6b2f',
    paperTint: '#fdf9f0',
    badge: '가로 수료증',
    pageSetup: {
      orientation: 'landscape',
      columns: 1,
      marginTop: 26,
      marginBottom: 26,
      marginLeft: 32,
      marginRight: 32,
      showPageNumbers: false,
      pageBgColor: '#fdf9f0'
    },
    html: `<p style="text-align:center; letter-spacing:0.25em; color:#9a6b2f; margin-top:16pt;">CERTIFICATE OF COMPLETION</p>
<h1 style="text-align:center; font-size:32px; letter-spacing:0.2em;">수 료 증</h1>
<hr />
<p style="text-align:center; font-size:18px; margin-top:20pt;">성 명: <strong>홍 길 동</strong></p>
<p style="text-align:center; font-size:15px; line-height:2.1; margin-top:18pt;">위 사람은 본 기관에서 주관한 전문 교육 과정을 성실히 이수하고<br />우수한 성적으로 수료하였기에 이 증서를 수여합니다.</p>
<p style="text-align:center; margin-top:28pt; color:#6b6356;">2026년 12월 3일</p>
<h3 style="text-align:center; margin-top:14pt; letter-spacing:0.15em;">투워드 아카데미 원장</h3>`
  },
  {
    id: 'brochure-3col',
    title: '3단 브로셔 · 안내문 (가로)',
    subtitle: '가로 용지 3단 접지 브로셔 레이아웃',
    category: 'newsletter',
    accent: '#235347',
    paperTint: '#ffffff',
    badge: '가로 3단',
    pageSetup: {
      orientation: 'landscape',
      columns: 3,
      columnGapMm: 10,
      columnRule: 'dashed',
      columnRuleColor: '#c9c0b1',
      marginTop: 18,
      marginBottom: 18,
      marginLeft: 18,
      marginRight: 18,
      showPageNumbers: false,
      pageBgColor: '#ffffff'
    },
    html: `<h2>01. 소개</h2>
<p>가로 3단 접지형 안내문·브로셔 템플릿입니다. 각 단은 점선으로 깔끔하게 구분되어 인쇄 후 3단으로 접어 배포할 수 있습니다.</p>
<div data-column-break="true" class="tooword-column-break" contenteditable="false"><span class="tooword-column-break-label">단 나누기 (다음 단으로)</span></div>
<h2>02. 주요 프로그램</h2>
<ul><li>맞춤형 컨설팅 및 워크숍</li><li>실습 중심 멘토링 세션</li><li>온라인 자료실 상시 지원</li></ul>
<div data-column-break="true" class="tooword-column-break" contenteditable="false"><span class="tooword-column-break-label">단 나누기 (다음 단으로)</span></div>
<h2>03. 오시는 길 및 문의</h2>
<p>전화: 02-1234-5678<br />이메일: hello@tooword.app<br />운영시간: 평일 09:00 ~ 18:00</p>`
  }
]
