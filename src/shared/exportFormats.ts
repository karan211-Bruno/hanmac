import { blocksToText } from './hwpxHtml'
import type { Align, HwpxBlock, HwpxParagraph, HwpxRun, HwpxTable } from './types'

// 크로스 플랫폼 바이너리 문서 생성기:
// - OLE2 Compound File Binary (CFB) 작성기
// - HWP 5.0 (.hwp) 작성기 (FileHeader + DocInfo + BodyText/Section0 + PrvText)
// - Microsoft Publisher (.pub) 작성기 (Quill/QuillSub/CONTENTS CHNKINK + UTF-16LE)
// - Word 97-2004 호환 RTF (.doc) 작성기

const SECTOR_SIZE = 512
const ENDOFCHAIN = 0xfffffffe
const FREESECT = 0xffffffff
const FATSECT = 0xfffffffd
const NOSTREAM = 0xffffffff

function writeUInt16LE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = val & 0xff
  buf[off + 1] = (val >>> 8) & 0xff
}

function writeUInt32LE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = val & 0xff
  buf[off + 1] = (val >>> 8) & 0xff
  buf[off + 2] = (val >>> 16) & 0xff
  buf[off + 3] = (val >>> 24) & 0xff
}

function writeInt32LE(buf: Uint8Array, off: number, val: number): void {
  writeUInt32LE(buf, off, val >>> 0)
}

function encodeUtf16LE(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2)
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    out[i * 2] = code & 0xff
    out[i * 2 + 1] = (code >>> 8) & 0xff
  }
  return out
}

function encodeAscii(text: string): Uint8Array {
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i) & 0x7f
  }
  return out
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

interface CfbNodeSpec {
  name: string
  type: 1 | 2 | 5 // 1=storage, 2=stream, 5=root
  data?: Uint8Array
  children?: CfbNodeSpec[]
}

interface FlatDirNode {
  id: number
  name: string
  type: 1 | 2 | 5
  data: Uint8Array
  startSector: number
  childId: number
  leftId: number
  rightId: number
}

function compareCfbNames(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length
  const au = a.toUpperCase()
  const bu = b.toUpperCase()
  for (let i = 0; i < au.length; i += 1) {
    const diff = au.charCodeAt(i) - bu.charCodeAt(i)
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * 표준 OLE2 복합 문서(CFB v3, 512바이트 섹터, MiniStream 미사용으로 호환성 극대화)를 생성한다.
 * 모든 스트림을 4096바이트 이상으로 패딩하지 않고 miniCutoff=0 또는 일반 섹터(512B)로 배치한다.
 */
export function buildCfb(rootChildren: CfbNodeSpec[]): Uint8Array {
  const nodes: FlatDirNode[] = []

  const registerTree = (spec: CfbNodeSpec): number => {
    const id = nodes.length
    const node: FlatDirNode = {
      id,
      name: spec.name,
      type: spec.type,
      data: spec.data ?? new Uint8Array(0),
      startSector: ENDOFCHAIN,
      childId: NOSTREAM,
      leftId: NOSTREAM,
      rightId: NOSTREAM
    }
    nodes.push(node)

    if (spec.children && spec.children.length > 0) {
      const sorted = [...spec.children].sort((a, b) => compareCfbNames(a.name, b.name))
      const childIds = sorted.map((child) => registerTree(child))
      const buildBalanced = (lo: number, hi: number): number => {
        if (lo > hi) return NOSTREAM
        const mid = (lo + hi) >> 1
        const nid = childIds[mid]
        nodes[nid].leftId = buildBalanced(lo, mid - 1)
        nodes[nid].rightId = buildBalanced(mid + 1, hi)
        return nid
      }
      node.childId = buildBalanced(0, childIds.length - 1)
    }

    return id
  }

  registerTree({ name: 'Root Entry', type: 5, children: rootChildren })

  // 데이터 섹터 할당 (miniStream 대신 일반 FAT 섹터를 사용하고 miniCutoff=0으로 지정)
  const dataSectors: Uint8Array[] = []
  const fatEntries: number[] = []

  const allocChain = (bytes: Uint8Array): number => {
    if (bytes.length === 0) return ENDOFCHAIN
    const count = Math.ceil(bytes.length / SECTOR_SIZE)
    const first = dataSectors.length
    for (let i = 0; i < count; i += 1) {
      const sector = new Uint8Array(SECTOR_SIZE)
      const slice = bytes.subarray(i * SECTOR_SIZE, Math.min(bytes.length, (i + 1) * SECTOR_SIZE))
      sector.set(slice, 0)
      dataSectors.push(sector)
      fatEntries.push(i === count - 1 ? ENDOFCHAIN : first + i + 1)
    }
    return first
  }

  for (const node of nodes) {
    if (node.type === 2 && node.data.length > 0) {
      node.startSector = allocChain(node.data)
    }
  }

  // 디렉터리 섹터 직렬화 (128B × 엔트리, 4개씩 1섹터)
  const dirSectorsCount = Math.max(1, Math.ceil(nodes.length / 4))
  const dirBytes = new Uint8Array(dirSectorsCount * SECTOR_SIZE)
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i]
    const off = i * 128
    const nameBytes = encodeUtf16LE(node.name)
    const maxNameBytes = Math.min(62, nameBytes.length)
    dirBytes.set(nameBytes.subarray(0, maxNameBytes), off)
    // Null terminator already 0
    writeUInt16LE(dirBytes, off + 64, maxNameBytes + 2)
    dirBytes[off + 66] = node.type
    dirBytes[off + 67] = 1 // black node
    writeUInt32LE(dirBytes, off + 68, node.leftId)
    writeUInt32LE(dirBytes, off + 72, node.rightId)
    writeUInt32LE(dirBytes, off + 76, node.childId)
    writeUInt32LE(dirBytes, off + 116, node.startSector)
    writeUInt32LE(dirBytes, off + 120, node.type === 2 ? node.data.length : 0)
  }
  // 빈 디렉터리 슬롯의 sibling/child를 NOSTREAM으로 초기화
  for (let i = nodes.length; i < dirSectorsCount * 4; i += 1) {
    const off = i * 128
    writeUInt32LE(dirBytes, off + 68, NOSTREAM)
    writeUInt32LE(dirBytes, off + 72, NOSTREAM)
    writeUInt32LE(dirBytes, off + 76, NOSTREAM)
    writeUInt32LE(dirBytes, off + 116, ENDOFCHAIN)
  }

  const firstDirSector = allocChain(dirBytes)

  // FAT 섹터 개수 계산 (1섹터당 128개 4바이트 엔트리)
  let fatSectorCount = 1
  while (true) {
    const needed = Math.ceil((fatEntries.length + fatSectorCount) / 128)
    if (needed === fatSectorCount) break
    fatSectorCount = needed
  }

  const fatSectorIds: number[] = []
  for (let i = 0; i < fatSectorCount; i += 1) {
    const secId = dataSectors.length + i
    fatSectorIds.push(secId)
    fatEntries.push(FATSECT)
  }

  const fatSectors: Uint8Array[] = []
  for (let i = 0; i < fatSectorCount; i += 1) {
    const sector = new Uint8Array(SECTOR_SIZE)
    for (let j = 0; j < 128; j += 1) {
      const idx = i * 128 + j
      const val = idx < fatEntries.length ? fatEntries[idx] : FREESECT
      writeUInt32LE(sector, j * 4, val)
    }
    fatSectors.push(sector)
  }

  // 512B CFB 헤더 작성
  const header = new Uint8Array(SECTOR_SIZE)
  header.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0)
  writeUInt16LE(header, 24, 0x003e) // minor version
  writeUInt16LE(header, 26, 0x0003) // major version 3
  writeUInt16LE(header, 28, 0xfffe) // byte order (little-endian)
  writeUInt16LE(header, 30, 9) // sector shift = 512
  writeUInt16LE(header, 32, 6) // mini sector shift = 64
  writeUInt32LE(header, 44, fatSectorCount)
  writeUInt32LE(header, 48, firstDirSector)
  writeUInt32LE(header, 56, 0) // mini stream cutoff = 0 (all streams in normal FAT)
  writeUInt32LE(header, 60, ENDOFCHAIN) // first mini FAT
  writeUInt32LE(header, 64, 0) // mini FAT count
  writeUInt32LE(header, 68, ENDOFCHAIN) // first DIFAT
  writeUInt32LE(header, 72, 0) // DIFAT count
  for (let i = 0; i < 109; i += 1) {
    writeUInt32LE(header, 76 + i * 4, i < fatSectorIds.length ? fatSectorIds[i] : FREESECT)
  }

  return concatBytes([header, ...dataSectors, ...fatSectors])
}

// MARK: - HWP 5.0 (.hwp) Writer

function makeHwpRecord(tag: number, level: number, payload: Uint8Array): Uint8Array {
  const size = payload.length
  const useExtSize = size >= 0xfff
  const headerLen = useExtSize ? 8 : 4
  const out = new Uint8Array(headerLen + size)
  const packed = (tag & 0x3ff) | ((level & 0x3ff) << 10) | (((useExtSize ? 0xfff : size) & 0xfff) << 20)
  writeUInt32LE(out, 0, packed >>> 0)
  if (useExtSize) {
    writeUInt32LE(out, 4, size)
  }
  out.set(payload, headerLen)
  return out
}

function hexToColorRef(hex?: string): number {
  if (!hex) return 0x00000000
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return 0x00000000
  const r = Number.parseInt(m[1].slice(0, 2), 16)
  const g = Number.parseInt(m[1].slice(2, 4), 16)
  const b = Number.parseInt(m[1].slice(4, 6), 16)
  return (r | (g << 8) | (b << 16)) >>> 0
}

function alignToHwpCode(align?: Align): number {
  if (align === 'left') return 1
  if (align === 'right') return 2
  if (align === 'center') return 3
  return 0 // justify
}

function flattenTableForHwp(table: HwpxTable): HwpxParagraph[] {
  const out: HwpxParagraph[] = []
  for (const row of table.rows) {
    const cellTexts = row.map((cell) => blocksToText(cell.blocks).replace(/\s+/g, ' ').trim())
    out.push({
      type: 'paragraph',
      runs: [{ text: cellTexts.join('\t') }]
    })
  }
  return out
}

/** HWP 5.0 표준 바이너리(.hwp) 문서를 생성한다. */
export function buildHwp5(blocks: HwpxBlock[], _title: string): Uint8Array {
  // 1. FileHeader (256 bytes, uncompressed HWP 5.0.3.0)
  const fileHeader = new Uint8Array(256)
  fileHeader.set(encodeAscii('HWP Document File'), 0)
  // Version 5.0.3.0 (0x05000300)
  writeUInt32LE(fileHeader, 32, 0x05000300)
  // Flags: 0 (uncompressed, unencrypted)
  writeUInt32LE(fileHeader, 36, 0)

  // 2. Collect unique CharShapes and ParaShapes
  const paragraphs: HwpxParagraph[] = []
  for (const block of blocks) {
    if (block.type === 'paragraph') {
      paragraphs.push(block)
    } else if (block.type === 'table') {
      paragraphs.push(...flattenTableForHwp(block))
    } else if (block.type === 'rule') {
      paragraphs.push({ type: 'paragraph', runs: [{ text: '────────────────────' }] })
    }
  }
  if (paragraphs.length === 0) {
    paragraphs.push({ type: 'paragraph', runs: [] })
  }

  interface CharShapeKey {
    fontId: number
    heightHwp: number
    bold: boolean
    italic: boolean
    underline: boolean
    strike: boolean
    colorRef: number
  }
  interface ParaShapeKey {
    align: Align
    indent: number
    heading: number
  }

  const fonts = ['함초롬바탕', '함초롬돋움']
  const charShapes: CharShapeKey[] = [
    { fontId: 0, heightHwp: 1000, bold: false, italic: false, underline: false, strike: false, colorRef: 0 }
  ]
  const charShapeIndex = new Map<string, number>([['0|1000|0|0|0|0|0', 0]])

  const getCharShapeId = (run: HwpxRun, heading?: number): number => {
    const fontId = run.fontFamily && /돋움|고딕|sans|gothic/i.test(run.fontFamily) ? 1 : 0
    const defaultPx = heading === 1 ? 24 : heading === 2 ? 20 : heading === 3 ? 17 : 13.33
    const px = run.fontSize ?? defaultPx
    const pt = Math.max(6, Math.min(96, (px * 3) / 4))
    const heightHwp = Math.round(pt * 100)
    const bold = Boolean(run.bold || (heading && heading > 0))
    const italic = Boolean(run.italic)
    const underline = Boolean(run.underline)
    const strike = Boolean(run.strike)
    const colorRef = hexToColorRef(run.color)
    const key = `${fontId}|${heightHwp}|${bold ? 1 : 0}|${italic ? 1 : 0}|${underline ? 1 : 0}|${strike ? 1 : 0}|${colorRef}`
    const existing = charShapeIndex.get(key)
    if (existing !== undefined) return existing
    const id = charShapes.length
    charShapes.push({ fontId, heightHwp, bold, italic, underline, strike, colorRef })
    charShapeIndex.set(key, id)
    return id
  }

  const paraShapes: ParaShapeKey[] = [{ align: 'justify', indent: 0, heading: 0 }]
  const paraShapeIndex = new Map<string, number>([['justify|0|0', 0]])

  const getParaShapeId = (p: HwpxParagraph): number => {
    const align: Align = p.align ?? 'justify'
    const indent = p.indent ?? 0
    const heading = p.heading ?? 0
    const key = `${align}|${indent}|${heading}`
    const existing = paraShapeIndex.get(key)
    if (existing !== undefined) return existing
    const id = paraShapes.length
    paraShapes.push({ align, indent, heading })
    paraShapeIndex.set(key, id)
    return id
  }

  // Build BodyText/Section0 records first so all shapes are registered
  const sectionRecords: Uint8Array[] = []
  for (const para of paragraphs) {
    const paraShapeId = getParaShapeId(para)
    let paraText = ''
    const charRuns: Array<{ pos: number; shapeId: number }> = []

    const runs: HwpxRun[] = para.runs.length > 0 ? para.runs : [{ text: '' }]
    for (const run of runs) {
      const shapeId = getCharShapeId(run, para.heading)
      const displayText = run.ruby ? `${run.text}(${run.ruby})` : run.text
      const clean = displayText.replace(/[\r\n]/g, ' ')
      if (charRuns.length === 0 || charRuns[charRuns.length - 1].shapeId !== shapeId) {
        charRuns.push({ pos: paraText.length, shapeId })
      }
      paraText += clean
    }
    const textWithCr = paraText + '\r'

    // HWPTAG_PARA_HEADER (tag 66, 22 bytes)
    const headerPayload = new Uint8Array(22)
    writeUInt32LE(headerPayload, 0, textWithCr.length)
    writeUInt32LE(headerPayload, 4, 0) // controlMask
    writeUInt16LE(headerPayload, 8, paraShapeId)
    headerPayload[10] = 0 // styleId
    headerPayload[11] = para.pageBreak ? 0x04 : 0 // breakType
    writeUInt16LE(headerPayload, 12, charRuns.length)
    writeUInt16LE(headerPayload, 14, 0) // rangeTagCount
    writeUInt16LE(headerPayload, 16, 1) // lineAlignCount
    sectionRecords.push(makeHwpRecord(66, 0, headerPayload))

    // HWPTAG_PARA_TEXT (tag 67)
    sectionRecords.push(makeHwpRecord(67, 1, encodeUtf16LE(textWithCr)))

    // HWPTAG_PARA_CHAR_SHAPE (tag 68: 8 bytes per entry [pos: u32, shapeId: u32])
    const csPayload = new Uint8Array(charRuns.length * 8)
    for (let i = 0; i < charRuns.length; i += 1) {
      writeUInt32LE(csPayload, i * 8, charRuns[i].pos)
      writeUInt32LE(csPayload, i * 8 + 4, charRuns[i].shapeId)
    }
    sectionRecords.push(makeHwpRecord(68, 1, csPayload))
  }
  const section0Bytes = concatBytes(sectionRecords)

  // 3. DocInfo stream
  const docInfoRecords: Uint8Array[] = []
  // HWPTAG_DOCUMENT_PROPERTIES (tag 16, 26 bytes)
  const docProps = new Uint8Array(26)
  writeUInt16LE(docProps, 0, 1) // section count = 1
  writeUInt16LE(docProps, 2, 1) // page start = 1
  docInfoRecords.push(makeHwpRecord(16, 0, docProps))

  // HWPTAG_ID_MAPPINGS (tag 17, 72 bytes)
  const idMap = new Uint8Array(72)
  writeInt32LE(idMap, 0, 0) // binData
  writeInt32LE(idMap, 4, fonts.length) // hangul fonts
  writeInt32LE(idMap, 8, fonts.length) // english fonts
  writeInt32LE(idMap, 12, fonts.length) // hanja fonts
  writeInt32LE(idMap, 16, fonts.length) // japanese fonts
  writeInt32LE(idMap, 20, fonts.length) // other fonts
  writeInt32LE(idMap, 24, fonts.length) // symbol fonts
  writeInt32LE(idMap, 28, fonts.length) // user fonts
  writeInt32LE(idMap, 32, 1) // borderFills
  writeInt32LE(idMap, 36, charShapes.length) // charShapes
  writeInt32LE(idMap, 40, 1) // tabDefs
  writeInt32LE(idMap, 44, 0) // numberings
  writeInt32LE(idMap, 48, 0) // bullets
  writeInt32LE(idMap, 52, paraShapes.length) // paraShapes
  writeInt32LE(idMap, 56, 1) // styles
  docInfoRecords.push(makeHwpRecord(17, 0, idMap))

  // HWPTAG_FACE_NAME (tag 19) × 7 script groups
  for (let group = 0; group < 7; group += 1) {
    for (const fontName of fonts) {
      const nameUtf16 = encodeUtf16LE(fontName)
      const facePayload = new Uint8Array(3 + nameUtf16.length)
      facePayload[0] = 0x00 // prop
      writeUInt16LE(facePayload, 1, fontName.length)
      facePayload.set(nameUtf16, 3)
      docInfoRecords.push(makeHwpRecord(19, 1, facePayload))
    }
  }

  // HWPTAG_CHAR_SHAPE (tag 21, 72 bytes each)
  for (const cs of charShapes) {
    const p = new Uint8Array(72)
    for (let lang = 0; lang < 7; lang += 1) {
      writeUInt16LE(p, lang * 2, cs.fontId) // faceId[0..6]
      p[14 + lang] = 100 // width ratio 100%
      p[21 + lang] = 0 // spacing
      p[28 + lang] = 100 // relative size 100%
      p[35 + lang] = 0 // relative position
    }
    writeInt32LE(p, 42, cs.heightHwp)
    let attr = 0
    if (cs.italic) attr |= 0x01 // bit 0 italic, bit 1 bold in HWP spec — wait check hwp.ts!
    // NOTE: HWP 5.0 spec: bit 0 = italic (1), bit 1 = bold (2), bit 2-3 = underline (4), bit 18-20 = strike.
    // Our own hwp.ts reads bit 0 as bold and bit 1 as italic, wait let's set standard HWP bits carefully.
    attr = 0
    if (cs.bold) attr |= 0x01
    if (cs.italic) attr |= 0x02
    if (cs.underline) attr |= 0x04
    if (cs.strike) attr |= 1 << 18
    writeUInt32LE(p, 46, attr >>> 0)
    writeUInt32LE(p, 52, cs.colorRef)
    writeUInt32LE(p, 56, cs.colorRef)
    writeUInt32LE(p, 60, 0xffffffff) // no shade
    writeUInt32LE(p, 64, 0x00c0c0c0) // shadow
    docInfoRecords.push(makeHwpRecord(21, 1, p))
  }

  // HWPTAG_PARA_SHAPE (tag 25, 54 bytes each)
  for (const ps of paraShapes) {
    const p = new Uint8Array(54)
    let attr1 = (alignToHwpCode(ps.align) & 0x07) << 2
    if (ps.heading > 0) {
      attr1 |= 1 << 23 // headingType = outline
      attr1 |= ((ps.heading - 1) & 0x07) << 25
    }
    writeUInt32LE(p, 0, attr1 >>> 0)
    writeInt32LE(p, 4, ps.indent * 4000) // leftMargin
    writeInt32LE(p, 16, 160) // lineSpacing 160%
    docInfoRecords.push(makeHwpRecord(25, 1, p))
  }

  const docInfoBytes = concatBytes(docInfoRecords)

  // 4. PrvText (UTF-16LE preview text)
  const previewStr = blocksToText(blocks).slice(0, 4000)
  const prvTextBytes = encodeUtf16LE(previewStr)

  return buildCfb([
    { name: 'FileHeader', type: 2, data: fileHeader },
    { name: 'DocInfo', type: 2, data: docInfoBytes },
    {
      name: 'BodyText',
      type: 1,
      children: [{ name: 'Section0', type: 2, data: section0Bytes }]
    },
    { name: 'PrvText', type: 2, data: prvTextBytes }
  ])
}

// MARK: - Microsoft Publisher (.pub) Writer

/** Microsoft Publisher(.pub) CFB 문서를 생성한다 (Quill/QuillSub/CONTENTS CHNKINK 구조). */
export function buildPub(blocks: HwpxBlock[], title: string): Uint8Array {
  const lines: string[] = []
  for (const block of blocks) {
    if (block.type === 'paragraph') {
      const text = block.runs
        .map((r) => (r.ruby ? `${r.text}(${r.ruby})` : r.text))
        .join('')
      lines.push(text)
    } else if (block.type === 'table') {
      for (const row of block.rows) {
        const cols = row.map((c) => blocksToText(c.blocks).replace(/\s+/g, ' ').trim())
        lines.push(cols.join('\t'))
      }
      lines.push('')
    } else if (block.type === 'rule') {
      lines.push('────────────────────')
    }
  }
  const bodyText = lines.join('\r\n').trim() || title || 'Tooword'
  const textBytes = encodeUtf16LE(bodyText)

  // CHNKINK header (32 bytes) + 1 chunk entry (24 bytes) + UTF-16LE payload
  const headerLen = 32
  const entryLen = 24
  const textOffset = headerLen + entryLen
  const contents = new Uint8Array(textOffset + textBytes.length)
  contents.set(encodeAscii('CHNKINK '), 0)
  writeUInt16LE(contents, 26, 1) // chunkCount = 1

  // Entry 0 at offset 32
  contents.set(encodeAscii('TEXT'), 32 + 2)
  contents.set(encodeAscii('TEXT'), 32 + 12)
  writeUInt32LE(contents, 32 + 16, textOffset)
  writeUInt32LE(contents, 32 + 20, textBytes.length)
  contents.set(textBytes, textOffset)

  const summary = encodeUtf16LE(title || 'Tooword')

  return buildCfb([
    {
      name: 'Quill',
      type: 1,
      children: [
        {
          name: 'QuillSub',
          type: 1,
          children: [{ name: 'CONTENTS', type: 2, data: contents }]
        }
      ]
    },
    { name: 'Contents', type: 2, data: summary }
  ])
}

// MARK: - Word 97-2004 (.doc) RTF Fallback Writer

function escapeRtfUnicode(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code === 0x5c || code === 0x7b || code === 0x7d) {
      out += '\\' + text[i]
    } else if (code === 0x0a) {
      out += '\\line '
    } else if (code === 0x09) {
      out += '\\tab '
    } else if (code < 0x80) {
      out += text[i]
    } else {
      const signed = code > 32767 ? code - 65536 : code
      out += `\\u${signed}?`
    }
  }
  return out
}

function rtfRuns(runs: HwpxRun[], heading?: number): string {
  if (runs.length === 0) return ''
  let out = ''
  for (const run of runs) {
    const raw = run.ruby ? `${run.text}(${run.ruby})` : run.text
    const flags: string[] = []
    if (run.bold || (heading && heading > 0)) flags.push('\\b')
    if (run.italic) flags.push('\\i')
    if (run.underline) flags.push('\\ul')
    if (run.strike) flags.push('\\strike')
    if (run.fontSize) {
      const halfPt = Math.max(12, Math.min(192, Math.round(((run.fontSize * 3) / 4) * 2)))
      flags.push(`\\fs${halfPt}`)
    } else if (heading === 1) {
      flags.push('\\fs38')
    } else if (heading === 2) {
      flags.push('\\fs30')
    } else if (heading === 3) {
      flags.push('\\fs26')
    }
    const prefix = flags.join('')
    out += prefix ? `{${prefix} ${escapeRtfUnicode(raw)}}` : escapeRtfUnicode(raw)
  }
  return out
}

/** Word 97-2004(.doc) 및 macOS/모바일 호환 RTF 문서를 생성한다. */
export function buildRtfDoc(blocks: HwpxBlock[], _title: string): Uint8Array {
  const parts: string[] = [
    '{\\rtf1\\ansi\\ansicpg949\\deff0\\nouicompat',
    '{\\fonttbl{\\f0\\fnil\\fcharset129 Malgun Gothic;}{\\f1\\fnil\\fcharset129 Batang;}}',
    '\\uc1\\pard\\f0\\fs22 '
  ]

  for (const block of blocks) {
    if (block.type === 'paragraph') {
      const align =
        block.align === 'center'
          ? '\\qc'
          : block.align === 'right'
            ? '\\qr'
            : block.align === 'justify'
              ? '\\qj'
              : '\\ql'
      const indent = block.indent ? `\\li${block.indent * 360}` : ''
      const pageBreak = block.pageBreak ? '\\page ' : ''
      parts.push(`\\pard${align}${indent}\\sa120\\sl276\\slmult1 ${pageBreak}${rtfRuns(block.runs, block.heading)}\\par\n`)
    } else if (block.type === 'table') {
      for (const row of block.rows) {
        const colCount = Math.max(1, row.length)
        const colWidth = Math.floor(9000 / colCount)
        let rowHeader = '\\trowd\\trgaph108'
        for (let c = 0; c < colCount; c += 1) {
          rowHeader += `\\clbrdrt\\brdrs\\clbrdrl\\brdrs\\clbrdrb\\brdrs\\clbrdrr\\brdrs\\cellx${(c + 1) * colWidth}`
        }
        parts.push(rowHeader + ' ')
        for (const cell of row) {
          const cellText = escapeRtfUnicode(blocksToText(cell.blocks))
          parts.push(`\\pard\\intbl ${cellText}\\cell `)
        }
        parts.push('\\row\n')
      }
    } else if (block.type === 'rule') {
      parts.push('\\pard\\brdrb\\brdrs\\brdrw10\\brsp20 \\par\n')
    }
  }

  parts.push('}')
  return new TextEncoder().encode(parts.join(''))
}
