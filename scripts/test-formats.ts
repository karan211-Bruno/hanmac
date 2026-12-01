import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { buildHwpx, parseHwpx } from '../src/main/formats/hwpx'
import { parseHwp } from '../src/main/formats/hwp'
import {
  detectCfbKind,
  parseDocBinary,
  parsePub,
  parseRtf
} from '../src/shared/docAndPub'
import { buildDocx, isDocxArchive, parseDocx } from '../src/shared/docx'
import { buildHwp5, buildPub, buildRtfDoc } from '../src/shared/exportFormats'
import { buildToo, isTooBytes, parseToo } from '../src/shared/tooFormat'
import {
  analyzeFuriganaOffline,
  segmentsToRubyHtml,
  splitTokenOkurigana
} from '../src/shared/furigana'
import {
  parseGdocFileContent,
  resolveCloudDocumentInput
} from '../src/shared/googleDocs'
import { blocksToHtml, blocksToText } from '../src/shared/hwpxHtml'
import type { HwpxBlock, HwpxParagraph, HwpxRun } from '../src/shared/types'

const HWP_SAMPLE =
  process.env.HANMAC_HWP_SAMPLE ?? '/Users/newborn/Documents/Welcome to Hwp.hwp'

const SAMPLE_BLOCKS: HwpxBlock[] = [
  {
    type: 'paragraph',
    heading: 1,
    align: 'center',
    runs: [
      {
        text: '한맥 문서 HWPX 검증',
        bold: true,
        color: '#a8432f',
        fontSize: 24,
        fontFamily: '함초롬바탕'
      }
    ]
  },
  {
    type: 'paragraph',
    align: 'justify',
    runs: [
      { text: '일반 텍스트 ' },
      { text: '굵게', bold: true },
      { text: ' ' },
      { text: '기울임', italic: true },
      { text: ' ' },
      { text: '밑줄', underline: true },
      { text: ' ' },
      { text: '취소선', strike: true },
      { text: ' ' },
      { text: '색상', color: '#2f6b57' },
      { text: ' ' },
      { text: '형광', highlight: '#fff1a8' },
      { text: ' ' },
      { text: '글꼴', fontFamily: 'Apple SD Gothic Neo', fontSize: 18 }
    ]
  },
  {
    type: 'paragraph',
    align: 'left',
    indent: 2,
    runs: [{ text: '왼쪽 들여쓰기 문단' }]
  },
  {
    type: 'paragraph',
    align: 'justify',
    quote: true,
    runs: [{ text: '인용 문단입니다.' }]
  },
  {
    type: 'paragraph',
    runs: [{ text: '목록 첫째' }],
    indent: 1,
    list: { kind: 'bullet', level: 0 }
  },
  {
    type: 'paragraph',
    runs: [{ text: '목록 둘째' }],
    indent: 1,
    list: { kind: 'ordered', level: 0, index: 2 }
  },
  {
    type: 'paragraph',
    runs: [],
    pageBreak: true
  },
  {
    type: 'paragraph',
    runs: [{ text: '페이지 나눈 뒤 문단' }]
  },
  {
    type: 'table',
    border: true,
    rows: [
      [
        {
          blocks: [{ type: 'paragraph', runs: [{ text: '머리1', bold: true }] }],
          background: '#f5f1e7'
        },
        {
          blocks: [{ type: 'paragraph', runs: [{ text: '머리2', bold: true }] }],
          background: '#f5f1e7'
        }
      ],
      [
        { blocks: [{ type: 'paragraph', runs: [{ text: '값1' }] }] },
        { blocks: [{ type: 'paragraph', runs: [{ text: '값2' }] }] }
      ]
    ]
  }
]

function runText(paragraph: HwpxParagraph): string {
  return paragraph.runs.map((run) => run.text).join('')
}

function paragraphs(blocks: HwpxBlock[]): HwpxParagraph[] {
  const output: HwpxParagraph[] = []
  for (const block of blocks) {
    if (block.type === 'paragraph') {
      output.push(block)
    } else if (block.type === 'table') {
      for (const row of block.rows) {
        for (const cell of row) output.push(...paragraphs(cell.blocks))
      }
    }
  }
  return output
}

function findParagraph(blocks: HwpxBlock[], needle: string): HwpxParagraph {
  const found = paragraphs(blocks).find((paragraph) => runText(paragraph).includes(needle))
  assert.ok(found, `문단을 찾지 못했습니다: ${needle}`)
  return found
}

function findRun(blocks: HwpxBlock[], needle: string): HwpxRun {
  for (const paragraph of paragraphs(blocks)) {
    const found = paragraph.runs.find((run) => run.text.includes(needle))
    if (found) return found
  }
  assert.fail(`런을 찾지 못했습니다: ${needle}`)
}

function testHwp(): void {
  if (!existsSync(HWP_SAMPLE)) {
    console.warn(`⚠ HWP 샘플이 없어 테스트를 건너뜁니다: ${HWP_SAMPLE}`)
    return
  }

  const buffer = readFileSync(HWP_SAMPLE)
  assert.equal(buffer.subarray(0, 8).toString('hex'), 'd0cf11e0a1b11ae1', 'CFB 서명')

  const result = parseHwp(buffer)
  assert.ok(result.text.length > 500, `본문이 너무 짧습니다: ${result.text.length}`)
  assert.ok(result.blocks.length >= 5, `HWP 블록이 복원되어야 합니다: ${result.blocks.length}`)
  assert.match(result.text, /[가-힣]/, '한글 본문이 있어야 합니다.')
  assert.ok(result.version.startsWith('5.'), `HWP 5.x 버전이어야 합니다: ${result.version}`)
  assert.ok(result.sections >= 1, '섹션이 하나 이상이어야 합니다.')
  assert.ok(!result.text.includes('\uFFFD'), '치환 문자(U+FFFD)가 없어야 합니다.')
  assert.doesNotMatch(
    result.text,
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/,
    '제어 문자가 남아 있으면 안 됩니다.'
  )
  const hwpHtml = blocksToHtml(result.blocks)
  assert.match(hwpHtml, /font-size:|<strong>|<span/, 'HWP 서식이 HTML에 반영되어야 합니다.')

  console.log(
    `✓ HWP 파싱: ${result.text.length.toLocaleString()}자 · ${result.blocks.length}블록 · v${result.version} · ` +
      `${result.sections}섹션 · 압축 ${result.compressed ? 'O' : 'X'} · ` +
      `미리보기 ${result.usedPreview ? 'O' : 'X'}`
  )
  console.log(`  ${result.text.slice(0, 120).replace(/\n/g, ' / ')}`)

  const tableSample = '/Users/newborn/Documents/2.RESUME.hwp'
  if (existsSync(tableSample)) {
    const resumeResult = parseHwp(readFileSync(tableSample))
    assert.ok(resumeResult.tables >= 1, '표가 포함된 HWP에서 표 개수가 1 이상이어야 합니다.')
    const tableBlocks = resumeResult.blocks.filter((b) => b.type === 'table')
    assert.ok(tableBlocks.length >= 1, 'HwpxTable 블록이 복원되어야 합니다.')
    const resumeHtml = blocksToHtml(resumeResult.blocks)
    assert.match(resumeHtml, /<table>/, 'HWP 표가 HTML <table>로 변환되어야 합니다.')
    console.log(
      `✓ HWP 표·서식 복원 검증 (${tableSample.split('/').pop()}): 표 ${resumeResult.tables}개 · 블록 ${resumeResult.blocks.length}개`
    )
  }
}

async function testHwpx(): Promise<void> {
  const buffer = await buildHwpx(SAMPLE_BLOCKS, '테스트 문서')
  assert.equal(buffer.subarray(0, 2).toString(), 'PK', 'HWPX는 ZIP이어야 합니다.')

  // HWPX 규격: 첫 항목은 압축하지 않은 mimetype이어야 한다.
  assert.equal(buffer.readUInt32LE(0), 0x04034b50, 'ZIP 로컬 헤더')
  assert.equal(buffer.readUInt16LE(8), 0, 'mimetype은 STORE 압축')
  const nameLength = buffer.readUInt16LE(26)
  assert.equal(buffer.subarray(30, 30 + nameLength).toString(), 'mimetype')

  const zip = await JSZip.loadAsync(buffer)
  const names = Object.keys(zip.files)
  assert.equal(names[0], 'mimetype', 'mimetype이 첫 항목이어야 합니다.')
  for (const required of [
    'version.xml',
    'META-INF/container.xml',
    'META-INF/manifest.xml',
    'Contents/content.hpf',
    'Contents/header.xml',
    'Contents/section0.xml'
  ]) {
    assert.ok(zip.file(required), `${required} 항목이 필요합니다.`)
  }

  const mimetype = await zip.file('mimetype')?.async('string')
  assert.equal(mimetype, 'application/hwp+zip')

  const sectionXml = await zip.file('Contents/section0.xml')?.async('string')
  assert.ok(sectionXml, 'section0.xml을 읽을 수 있어야 합니다.')
  assert.match(sectionXml, /<hp:tbl[\s>]/, '표 XML이 있어야 합니다.')
  assert.match(sectionXml, /pageBreak="1"/, '페이지 나누기 속성이 있어야 합니다.')
  assert.match(sectionXml, /<hp:t>한맥 문서 HWPX 검증<\/hp:t>/, '제목 텍스트')

  const headerXml = await zip.file('Contents/header.xml')?.async('string')
  assert.ok(headerXml, 'header.xml을 읽을 수 있어야 합니다.')
  assert.match(headerXml, /<hh:charPr[\s>]/, '글자 모양 정의')
  assert.match(headerXml, /<hh:paraPr[\s>]/, '문단 모양 정의')
  assert.match(headerXml, /face="함초롬바탕"/, '글꼴 정의')
  assert.match(headerXml, /shadeColor="#fff1a8"/, '형광펜 색')

  const parsed = await parseHwpx(buffer)
  assert.equal(parsed.sections, 1)
  assert.equal(parsed.title, '테스트 문서')

  const title = findParagraph(parsed.blocks, '한맥 문서 HWPX 검증')
  assert.equal(title.heading, 1, '제목 수준')
  assert.equal(title.align, 'center', '가운데 정렬')
  const titleRun = title.runs.find((run) => run.text.includes('한맥')) ?? title.runs[0]
  assert.equal(titleRun.bold, true, '굵게')
  assert.equal(titleRun.color, '#a8432f', '글자 색')
  assert.equal(titleRun.fontSize, 24, '글자 크기')
  assert.equal(titleRun.fontFamily, '함초롬바탕', '글꼴')

  assert.equal(findRun(parsed.blocks, '굵게').bold, true)
  assert.equal(findRun(parsed.blocks, '기울임').italic, true)
  assert.equal(findRun(parsed.blocks, '밑줄').underline, true)
  assert.equal(findRun(parsed.blocks, '취소선').strike, true)
  assert.equal(findRun(parsed.blocks, '색상').color, '#2f6b57')
  assert.equal(findRun(parsed.blocks, '형광').highlight, '#fff1a8')
  assert.equal(findRun(parsed.blocks, '글꼴').fontFamily, 'Apple SD Gothic Neo')
  assert.equal(findRun(parsed.blocks, '글꼴').fontSize, 18)

  const indented = findParagraph(parsed.blocks, '왼쪽 들여쓰기 문단')
  assert.equal(indented.align, 'left')
  assert.equal(indented.indent, 2)

  const pageBreak = paragraphs(parsed.blocks).find((paragraph) => paragraph.pageBreak)
  assert.ok(pageBreak, '페이지 나누기가 복원되어야 합니다.')
  assert.ok(
    findParagraph(parsed.blocks, '페이지 나눈 뒤 문단'),
    '페이지 나누기 뒤 문단이 있어야 합니다.'
  )

  const bullets = findParagraph(parsed.blocks, '목록 첫째')
  const ordered = findParagraph(parsed.blocks, '목록 둘째')
  assert.match(runText(bullets), /^• /, '글머리 기호가 유지되어야 합니다.')
  assert.match(runText(ordered), /^2\. /, '번호가 유지되어야 합니다.')

  const table = parsed.blocks.find((block) => block.type === 'table')
  assert.ok(table && table.type === 'table', '표가 복원되어야 합니다.')
  assert.equal(table.rows.length, 2, '표 행 수')
  assert.equal(table.rows[0].length, 2, '표 열 수')
  assert.equal(table.rows[0][0].background, '#f5f1e7', '머리글 배경색')
  assert.match(blocksToText(table.rows[0][0].blocks), /머리1/)
  assert.match(blocksToText(table.rows[1][1].blocks), /값2/)

  const html = blocksToHtml(parsed.blocks)
  assert.match(html, /<h1[^>]*>/, 'HTML 제목')
  assert.match(html, /<strong>/, 'HTML 굵게')
  assert.match(html, /<table>/, 'HTML 표')
  assert.match(html, /data-page-break="true"/, 'HTML 페이지 나누기')
  assert.doesNotMatch(
    html,
    /<div data-page-break="true" class="page-break"><\/div><p><br><\/p>/,
    '빈 페이지 나누기 블록 뒤에 불필요한 빈 문단이 추가되면 안 됩니다.'
  )

  const text = blocksToText(parsed.blocks)
  assert.match(text, /한맥 문서 HWPX 검증/)
  assert.match(text, /머리1\t머리2/)

  console.log(`✓ HWPX 왕복: ${parsed.blocks.length}블록 · ${buffer.length.toLocaleString()}바이트`)
  console.log(`  XML ${sectionXml.length.toLocaleString()}자 · 표 ${table.rows.length}×${table.rows[0].length}`)
}

async function testDocx(): Promise<void> {
  const docxBytes = await buildDocx(SAMPLE_BLOCKS, '한맥워드 DOCX 검증')
  assert.equal(await isDocxArchive(docxBytes), true, '생성된 DOCX가 인식되어야 합니다.')

  const parsed = await parseDocx(docxBytes)
  assert.equal(parsed.title, '한맥워드 DOCX 검증')
  assert.ok(parsed.blocks.length >= 6, 'DOCX 블록이 복원되어야 합니다.')

  const title = findParagraph(parsed.blocks, '한맥 문서 HWPX 검증')
  assert.equal(title.heading, 1, 'DOCX 제목 수준')
  assert.equal(title.align, 'center', 'DOCX 가운데 정렬')
  assert.equal(findRun(parsed.blocks, '굵게').bold, true)
  assert.equal(findRun(parsed.blocks, '기울임').italic, true)
  assert.equal(findRun(parsed.blocks, '밑줄').underline, true)
  assert.equal(findRun(parsed.blocks, '취소선').strike, true)
  assert.equal(findRun(parsed.blocks, '색상').color, '#2f6b57')

  const table = parsed.blocks.find((b) => b.type === 'table')
  assert.ok(table && table.type === 'table', 'DOCX 표가 복원되어야 합니다.')
  assert.equal(table.rows.length, 2)
  assert.equal(table.rows[0].length, 2)

  console.log(
    `✓ DOCX 왕복: ${parsed.blocks.length}블록 · ${docxBytes.length.toLocaleString()}바이트 · 표 ${table.rows.length}×${table.rows[0].length}`
  )

  const realDocx =
    '/Users/newborn/Library/Mobile Documents/com~apple~CloudDocs/Documents/주보 내보내기/YG1[2026.8.02].docx'
  if (existsSync(realDocx)) {
    const realBuf = readFileSync(realDocx)
    assert.equal(await isDocxArchive(realBuf), true)
    const realParsed = await parseDocx(realBuf)
    const realText = blocksToText(realParsed.blocks)
    assert.ok(realText.length > 50, '실제 DOCX 본문이 추출되어야 합니다.')
    console.log(
      `✓ 실제 DOCX 파일 검증 (${realDocx.split('/').pop()}): ${realText.length.toLocaleString()}자 · ${realParsed.blocks.length}블록`
    )
  }
}

function testDocAndRtf(): void {
  const rtfDoc =
    '{\\rtf1\\ansi\\uc1\\pard\\b \\u54620?\\u47589?\\u50892?\\u46300?\\b0  RTF \\i \\u47928?\\u49436?\\i0\\par \\u46160?\\u48264?\\u51704? \\u47928?\\u45800?\\par}'
  const rtfBytes = Buffer.from(rtfDoc, 'ascii')
  const parsedDoc = parseDocBinary(rtfBytes)
  assert.match(parsedDoc.text, /한맥워드 RTF 문서/)
  assert.match(parsedDoc.text, /두번째 문단/)
  const rtfParsed = parseRtf(rtfDoc)
  assert.equal(findRun(rtfParsed.blocks, '한맥워드').bold, true)
  assert.equal(findRun(rtfParsed.blocks, '문서').italic, true)
  console.log(`✓ DOC / RTF 파싱 검증: "${parsedDoc.text.replace(/\n/g, ' / ')}"`)
}

function testPub(): void {
  const realPub =
    '/Users/newborn/Library/CloudStorage/GoogleDrive-obedadam@gmail.com/다른 컴퓨터/내 노트북 (2)/문서/nuevo joobo.pub'
  if (!existsSync(realPub)) {
    console.warn(`⚠ PUB 샘플이 없어 건너뜁니다: ${realPub}`)
    return
  }
  const pubBuf = readFileSync(realPub)
  assert.equal(detectCfbKind(pubBuf), 'pub', 'CFB가 MS Publisher(.pub)로 감지되어야 합니다.')
  const parsed = parsePub(pubBuf)
  assert.ok(parsed.text.length > 200, 'PUB 텍스트가 추출되어야 합니다.')
  assert.match(parsed.text, /예배/, 'PUB 한글 본문이 포함되어야 합니다.')
  console.log(
    `✓ Microsoft Publisher (.pub) 파싱 검증 (nuevo joobo.pub): ${parsed.text.length.toLocaleString()}자 · ${parsed.blocks.length}블록`
  )
}

function testCloudDescriptors(): void {
  const gdocJson =
    '{"":"경고","doc_id":"1Pz5BEb9DygWQn69O8J98xZi1ZB3MGFx5pBo1JWCkpjY","resource_key":"","email":"obedadam@gmail.com"}'
  const gdoc = parseGdocFileContent(gdocJson, '기획서.gdoc')
  assert.equal(gdoc.kind, 'gdoc')
  assert.equal(gdoc.docId, '1Pz5BEb9DygWQn69O8J98xZi1ZB3MGFx5pBo1JWCkpjY')
  assert.equal(gdoc.title, '기획서')
  assert.match(gdoc.docxExportUrl ?? '', /export\?format=docx/)

  const fromUrl = resolveCloudDocumentInput(
    'https://docs.google.com/document/d/1Pz5BEb9DygWQn69O8J98xZi1ZB3MGFx5pBo1JWCkpjY/edit?usp=sharing'
  )
  assert.equal(fromUrl.kind, 'gdoc')
  assert.equal(fromUrl.docId, '1Pz5BEb9DygWQn69O8J98xZi1ZB3MGFx5pBo1JWCkpjY')

  const msPublic = resolveCloudDocumentInput(
    'https://onedrive.live.com/view.aspx?resid=12345&authkey=!ABCDE'
  )
  assert.equal(msPublic.kind, 'ms-public')
  assert.match(msPublic.directDownloadUrl, /download=1/)
  console.log('✓ Google Docs (.gdoc / URL) 및 Microsoft 온라인 공개 문서 링크 해석 검증 완료')
}

async function testFurigana(): Promise<void> {
  const split1 = splitTokenOkurigana('受け入れ', 'うけいれ')
  assert.deepEqual(split1, [
    { text: '受', ruby: 'う' },
    { text: 'け' },
    { text: '入', ruby: 'い' },
    { text: 'れ' }
  ])

  const offline = analyzeFuriganaOffline('互いに受け入れ合った。教会で礼拝と説教を聞く。')
  const html = segmentsToRubyHtml(offline)
  assert.match(html, /data-ruby="たが"[^>]*>互<\/span>い/)
  assert.match(html, /data-ruby="きょうかい"[^>]*>教会<\/span>/)
  assert.match(html, /data-ruby="れいはい"[^>]*>礼拝<\/span>/)
  assert.match(html, /data-ruby="せっきょう"[^>]*>説教<\/span>/)

  // HWPX & DOCX ruby round-trip
  const rubyBlocks: HwpxBlock[] = [
    {
      type: 'paragraph',
      runs: [
        { text: '教会', ruby: 'きょうかい', bold: true },
        { text: 'で' },
        { text: '礼拝', ruby: 'れいはい' }
      ]
    }
  ]

  const hwpxBuf = await buildHwpx(rubyBlocks, '요미카타 검증')
  const hwpxParsed = await parseHwpx(hwpxBuf)
  assert.equal(findRun(hwpxParsed.blocks, '教会').ruby, 'きょうかい', 'HWPX 요미카타 보존')
  assert.equal(findRun(hwpxParsed.blocks, '礼拝').ruby, 'れいはい', 'HWPX 요미카타 보존 2')

  const docxBuf = await buildDocx(rubyBlocks, '요미카타 검증')
  const docxParsed = await parseDocx(docxBuf)
  assert.equal(findRun(docxParsed.blocks, '教会').ruby, 'きょうかい', 'DOCX <w:ruby> 요미카타 보존')
  assert.equal(findRun(docxParsed.blocks, '礼拝').ruby, 'れいはい', 'DOCX <w:ruby> 요미카타 보존 2')

  console.log('✓ 일본어 요미카타(문자읽기 · 후리가나) 분석 및 HWPX/DOCX 루비 왕복 검증 완료')
}

function testTooAndExportFormats(): void {
  // 1. .Too native format round-trip
  const html = blocksToHtml(SAMPLE_BLOCKS)
  const tooBytes = buildToo(SAMPLE_BLOCKS, html, '투워드 기본 문서')
  assert.equal(isTooBytes(tooBytes), true, '.Too 서명이 인식되어야 합니다.')
  const parsedToo = parseToo(tooBytes, '투워드 기본 문서.Too')
  assert.equal(parsedToo.title, '투워드 기본 문서')
  assert.match(parsedToo.text, /한맥 문서 HWPX 검증/)
  assert.match(parsedToo.html, /<table>/)
  console.log(`✓ Tooword (.Too) 기본 포맷 왕복: ${tooBytes.length.toLocaleString()}바이트`)

  // 2. HWP 5.0 (.hwp) write & round-trip via parseHwp
  const hwpBytes = Buffer.from(buildHwp5(SAMPLE_BLOCKS, 'HWP 5.0 내보내기'))
  assert.equal(detectCfbKind(hwpBytes), 'hwp', '생성된 .hwp가 CFB HWP로 인식되어야 합니다.')
  const parsedHwp = parseHwp(hwpBytes)
  assert.match(parsedHwp.text, /한맥 문서 HWPX 검증/)
  assert.match(parsedHwp.text, /왼쪽 들여쓰기 문단/)
  console.log(`✓ HWP 5.0 (.hwp) 저장 및 왕복 검증: ${hwpBytes.length.toLocaleString()}바이트`)

  // 3. DOC / RTF (.doc) write & round-trip
  const rtfOut = buildRtfDoc(SAMPLE_BLOCKS, 'DOC 내보내기')
  const parsedRtfOut = parseDocBinary(rtfOut)
  assert.match(parsedRtfOut.text, /한맥 문서 HWPX 검증/)
  console.log(`✓ DOC (.doc) 저장 및 왕복 검증: ${rtfOut.length.toLocaleString()}바이트`)

  // 4. Microsoft Publisher (.pub) write & round-trip via parsePub
  const pubOut = buildPub(SAMPLE_BLOCKS, 'Publisher 내보내기')
  assert.equal(detectCfbKind(pubOut), 'pub', '생성된 .pub이 CFB Publisher로 인식되어야 합니다.')
  const parsedPubOut = parsePub(pubOut)
  assert.match(parsedPubOut.text, /한맥 문서 HWPX 검증/)
  assert.match(parsedPubOut.text, /값2/)
  console.log(`✓ Microsoft Publisher (.pub) 저장 및 왕복 검증: ${pubOut.length.toLocaleString()}바이트`)
}

async function main(): Promise<void> {
  console.log('Tooword — 다중 문서 형식 테스트\n')
  testTooAndExportFormats()
  testHwp()
  await testHwpx()
  await testDocx()
  testDocAndRtf()
  testPub()
  testCloudDescriptors()
  await testFurigana()
  console.log('\n모든 형식 테스트를 통과했습니다.')
}

main().catch((error: unknown) => {
  console.error('\n✗ 형식 테스트 실패')
  console.error(error instanceof Error ? error.stack ?? error.message : error)
  process.exitCode = 1
})
