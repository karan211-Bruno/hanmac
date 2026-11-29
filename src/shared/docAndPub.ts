import { blocksToText } from './hwpxHtml'
import type { HwpxBlock, HwpxParagraph, HwpxRun, HwpxTableCell } from './types'

const CFB_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const MAX_REGULAR_SECTOR = 0xfffffffa

function readUInt16LE(bytes: Uint8Array, offset: number): number {
  if (offset + 2 > bytes.length) return 0
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) return 0
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  )
}

function readInt16LE(bytes: Uint8Array, offset: number): number {
  const val = readUInt16LE(bytes, offset)
  return val & 0x8000 ? val - 0x10000 : val
}

function concatUint8(chunks: Uint8Array[], maxLen?: number): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return maxLen !== undefined && out.length > maxLen ? out.subarray(0, maxLen) : out
}

export interface CfbEntry {
  name: string
  type: number
  startSector: number
  size: number
}

export interface CfbArchive {
  entries: CfbEntry[]
  streamOf(entry: CfbEntry): Uint8Array
  findStream(name: string): Uint8Array | null
}

export function isCfbBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false
  for (let i = 0; i < 8; i += 1) {
    if (bytes[i] !== CFB_SIGNATURE[i]) return false
  }
  return true
}

export function openCfb(bytes: Uint8Array): CfbArchive {
  if (!isCfbBytes(bytes)) {
    throw new Error('유효한 OLE2 복합 문서(CFB)가 아닙니다.')
  }

  const sectorShift = readUInt16LE(bytes, 30)
  const miniShift = readUInt16LE(bytes, 32)
  const sectorSize = 1 << sectorShift
  const miniSectorSize = 1 << miniShift
  const miniCutoff = readUInt32LE(bytes, 56)
  const fatSectorCount = readUInt32LE(bytes, 44)
  const firstDirSector = readUInt32LE(bytes, 48)
  const firstMiniFatSector = readUInt32LE(bytes, 60)
  const miniFatSectorCount = readUInt32LE(bytes, 64)
  const firstDifatSector = readUInt32LE(bytes, 68)
  const difatSectorCount = readUInt32LE(bytes, 72)

  const sectorOffset = (sec: number): number | null => {
    if (sec < 0) return null
    const off = (sec + 1) * sectorSize
    return off < bytes.length ? off : null
  }

  const fatSectorIds: number[] = []
  for (let i = 0; i < 109; i += 1) {
    const id = readUInt32LE(bytes, 76 + i * 4)
    if (id < MAX_REGULAR_SECTOR) fatSectorIds.push(id)
  }
  let difat = firstDifatSector
  for (let e = 0; e < difatSectorCount && difat < MAX_REGULAR_SECTOR; e += 1) {
    const off = sectorOffset(difat)
    if (off === null) break
    const per = sectorSize / 4
    for (let i = 0; i < per - 1; i += 1) {
      const id = readUInt32LE(bytes, off + i * 4)
      if (id < MAX_REGULAR_SECTOR) fatSectorIds.push(id)
    }
    difat = readUInt32LE(bytes, off + (per - 1) * 4)
  }
  if (fatSectorCount > 0 && fatSectorIds.length > fatSectorCount) {
    fatSectorIds.length = fatSectorCount
  }

  const fat: number[] = []
  for (const id of fatSectorIds) {
    const off = sectorOffset(id)
    if (off === null) continue
    const count = Math.min(sectorSize / 4, Math.floor((bytes.length - off) / 4))
    for (let i = 0; i < count; i += 1) {
      fat.push(readUInt32LE(bytes, off + i * 4))
    }
  }

  const readChain = (start: number, limit: number): Uint8Array => {
    const chunks: Uint8Array[] = []
    const visited = new Set<number>()
    let sec = start
    let total = 0
    while (sec < MAX_REGULAR_SECTOR && total < limit && !visited.has(sec)) {
      visited.add(sec)
      const off = sectorOffset(sec)
      if (off === null) break
      const end = Math.min(off + sectorSize, bytes.length)
      chunks.push(bytes.subarray(off, end))
      total += end - off
      if (sec >= fat.length) break
      sec = fat[sec]
    }
    return concatUint8(chunks, limit)
  }

  const dirBytes = readChain(firstDirSector, bytes.length)
  const utf16Decoder = new TextDecoder('utf-16le')
  const entries: CfbEntry[] = []

  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const nameLen = readUInt16LE(dirBytes, off + 64)
    const type = dirBytes[off + 66]
    if ((type !== 1 && type !== 2 && type !== 5) || nameLen < 2 || nameLen > 64) continue
    const name = utf16Decoder
      .decode(dirBytes.subarray(off, off + nameLen - 2))
      .replace(/\u0000/g, '')
    entries.push({
      name,
      type,
      startSector: readUInt32LE(dirBytes, off + 116),
      size: readUInt32LE(dirBytes, off + 120)
    })
  }

  const miniFat: number[] = []
  if (miniFatSectorCount > 0 && firstMiniFatSector < MAX_REGULAR_SECTOR) {
    const mfBytes = readChain(
      firstMiniFatSector,
      Math.max(miniFatSectorCount * sectorSize, sectorSize)
    )
    for (let i = 0; i + 4 <= mfBytes.length; i += 4) {
      miniFat.push(readUInt32LE(mfBytes, i))
    }
  }

  const root = entries.find((e) => e.type === 5)
  const miniStream = root
    ? readChain(root.startSector, root.size > 0 ? root.size : bytes.length)
    : new Uint8Array(0)

  const readMiniChain = (start: number, size: number): Uint8Array => {
    const chunks: Uint8Array[] = []
    const visited = new Set<number>()
    let sec = start
    let total = 0
    while (sec < MAX_REGULAR_SECTOR && total < size && !visited.has(sec)) {
      visited.add(sec)
      const off = sec * miniSectorSize
      if (off < 0 || off >= miniStream.length) break
      const end = Math.min(off + miniSectorSize, miniStream.length)
      chunks.push(miniStream.subarray(off, end))
      total += end - off
      if (sec >= miniFat.length) break
      sec = miniFat[sec]
    }
    return concatUint8(chunks, size)
  }

  const streamOf = (entry: CfbEntry): Uint8Array => {
    if (entry.size <= 0) return new Uint8Array(0)
    if (entry.size < miniCutoff) {
      const mini = readMiniChain(entry.startSector, entry.size)
      if (mini.length > 0) return mini
    }
    return readChain(entry.startSector, entry.size)
  }

  const findStream = (name: string): Uint8Array | null => {
    const entry = entries.find((e) => e.type === 2 && e.name === name)
    return entry ? streamOf(entry) : null
  }

  return { entries, streamOf, findStream }
}

export function detectCfbKind(bytes: Uint8Array): 'hwp' | 'doc' | 'pub' | 'unknown' {
  if (!isCfbBytes(bytes)) return 'unknown'
  try {
    const cfb = openCfb(bytes)
    const names = new Set(cfb.entries.map((e) => e.name))
    if (names.has('FileHeader') && (names.has('DocInfo') || names.has('BodyText'))) {
      return 'hwp'
    }
    if (names.has('WordDocument')) {
      return 'doc'
    }
    if (
      names.has('Quill') ||
      names.has('QuillSub') ||
      names.has('CONTENTS') ||
      names.has('EscherStm') ||
      names.has('Contents')
    ) {
      return 'pub'
    }
  } catch {
    // ignore
  }
  return 'unknown'
}

// MARK: - Microsoft Publisher (.pub) Parser

function publisherLinesToBlocks(rawText: string): HwpxBlock[] {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u000b/g, '\n')
    .replace(/\u000c/g, '\n')
    .replace(/[\u0000-\u0008\u000e-\u001f]+/g, '')

  const rawLines = normalized.split('\n')
  const blocks: HwpxBlock[] = []

  let pendingTableRows: HwpxTableCell[][] = []
  const flushTable = (): void => {
    if (pendingTableRows.length === 0) return
    if (pendingTableRows.length >= 2) {
      blocks.push({
        type: 'table',
        rows: pendingTableRows,
        border: true
      })
    } else {
      for (const row of pendingTableRows) {
        const text = row.map((cell) => blocksToText(cell.blocks)).join('\t')
        blocks.push({ type: 'paragraph', runs: [{ text }] })
      }
    }
    pendingTableRows = []
  }

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushTable()
      continue
    }

    // If line has tab-delimited columns, collect as table row
    if (rawLine.includes('\t')) {
      const cols = rawLine
        .split('\t')
        .map((c) => c.trim())
        .filter((c, idx, arr) => c.length > 0 || idx < arr.length - 1)
      if (cols.length >= 2) {
        pendingTableRows.push(
          cols.map((colText) => ({
            blocks: [{ type: 'paragraph', runs: colText ? [{ text: colText }] : [] }]
          }))
        )
        continue
      }
    }

    flushTable()

    // Identify section titles / markers common in Publisher layouts (e.g. ※ 제목, [제목], 【제목】)
    if (/^[※■◆●▶▷【\[]/.test(trimmed) && trimmed.length <= 42) {
      blocks.push({
        type: 'paragraph',
        heading: 3,
        runs: [{ text: trimmed, bold: true }]
      })
    } else {
      blocks.push({
        type: 'paragraph',
        runs: [{ text: trimmed }]
      })
    }
  }

  flushTable()

  return blocks.length > 0 ? blocks : [{ type: 'paragraph', runs: [] }]
}

export function parsePub(bytes: Uint8Array): {
  blocks: HwpxBlock[]
  text: string
  sections: number
} {
  const cfb = openCfb(bytes)
  const utf16Decoder = new TextDecoder('utf-16le')
  const extractedChunks: string[] = []

  // 1. Check QuillSub / CONTENTS stream (CHNKINK format used by Publisher 2000~2021+)
  const quillContents =
    cfb.findStream('CONTENTS') ??
    cfb.entries
      .filter((e) => e.type === 2 && e.name.toUpperCase() === 'CONTENTS')
      .map((e) => cfb.streamOf(e))
      .find((s) => s.length >= 32)

  if (quillContents && quillContents.length >= 32) {
    const magic = new TextDecoder('ascii').decode(quillContents.subarray(0, 8))
    if (magic === 'CHNKINK ') {
      const chunkCount = readUInt16LE(quillContents, 26)
      for (let i = 0; i < chunkCount; i += 1) {
        const base = 32 + i * 24
        if (base + 24 > quillContents.length) break
        const tag1 = new TextDecoder('ascii').decode(quillContents.subarray(base + 2, base + 6))
        const tag2 = new TextDecoder('ascii').decode(quillContents.subarray(base + 12, base + 16))
        const off = readUInt32LE(quillContents, base + 16)
        const len = readUInt32LE(quillContents, base + 20)
        if (
          (tag1 === 'TEXT' || tag2 === 'TEXT') &&
          len > 0 &&
          off + len <= quillContents.length
        ) {
          const text = utf16Decoder.decode(quillContents.subarray(off, off + len)).trim()
          if (text) extractedChunks.push(text)
        }
      }
    }
  }

  // 2. Fallback: scan Contents / CONTENTS streams for readable UTF-16LE text runs
  if (extractedChunks.length === 0) {
    const candidateStreams = cfb.entries.filter(
      (e) =>
        e.type === 2 &&
        e.size > 0 &&
        /^(Contents|CONTENTS|Text|QuillSub)$/i.test(e.name)
    )
    for (const entry of candidateStreams) {
      const stream = cfb.streamOf(entry)
      const decoded = utf16Decoder.decode(stream)
      const matches =
        decoded.match(
          /[\uAC00-\uD7A3\u3040-\u30FF\u4E00-\u9FFFA-Za-z0-9 .,!?:;'"()[\]\-\r\n\t※]{6,}/g
        ) ?? []
      for (const m of matches) {
        const cleaned = m.trim()
        if (
          cleaned.length >= 6 &&
          !/^(마스터 페이지|웹 사이트 폼 응답|정보가 입력되었습니다\.)/.test(cleaned)
        ) {
          extractedChunks.push(cleaned)
        }
      }
    }
  }

  const combinedText = extractedChunks.join('\n\n').trim()
  if (!combinedText) {
    throw new Error('Microsoft Publisher(.pub) 파일에서 텍스트 본문을 찾지 못했습니다.')
  }

  const blocks = publisherLinesToBlocks(combinedText)
  return {
    blocks,
    text: blocksToText(blocks),
    sections: Math.max(1, extractedChunks.length)
  }
}

// MARK: - Microsoft Word 97-2004 (.doc) & RTF Parser

function wordTextToBlocks(rawText: string): HwpxBlock[] {
  const blocks: HwpxBlock[] = []
  let currentRowCells: HwpxTableCell[] = []
  let pendingTableRows: HwpxTableCell[][] = []

  const flushTable = (): void => {
    if (currentRowCells.length > 0) {
      pendingTableRows.push(currentRowCells)
      currentRowCells = []
    }
    if (pendingTableRows.length > 0) {
      blocks.push({
        type: 'table',
        rows: pendingTableRows,
        border: true
      })
      pendingTableRows = []
    }
  }

  // In Word binary (.doc), paragraphs end with \r (0x0D).
  // Inside tables, cell boundaries are marked with \x07 (0x07), and row end is an empty cell \x07.
  const segments = rawText.split(/\r\n|\r|\n/)

  for (const seg of segments) {
    if (seg.includes('\u0007')) {
      const parts = seg.split('\u0007')
      for (let i = 0; i < parts.length - 1; i += 1) {
        const cellText = parts[i]
          .replace(/[\u0000-\u0008\u000e-\u001f]+/g, '')
          .trim()
        if (cellText === '' && i === parts.length - 2 && currentRowCells.length > 0) {
          // Row terminator in Word table
          pendingTableRows.push(currentRowCells)
          currentRowCells = []
        } else {
          currentRowCells.push({
            blocks: [{ type: 'paragraph', runs: cellText ? [{ text: cellText }] : [] }]
          })
        }
      }
      continue
    }

    if (currentRowCells.length > 0 || pendingTableRows.length > 0) {
      flushTable()
    }

    const hasPageBreak = seg.includes('\u000c')
    const cleaned = seg
      .replace(/\u000b/g, '\n')
      .replace(/[\u0000-\u0008\u000c\u000e-\u001f]+/g, '')
      .trimEnd()

    if (hasPageBreak && !cleaned.trim()) {
      blocks.push({ type: 'paragraph', runs: [], pageBreak: true })
      continue
    }

    blocks.push({
      type: 'paragraph',
      runs: cleaned ? [{ text: cleaned }] : [],
      pageBreak: hasPageBreak ? true : undefined
    })
  }

  flushTable()

  // Trim trailing empty paragraphs
  while (
    blocks.length > 1 &&
    blocks[blocks.length - 1].type === 'paragraph' &&
    (blocks[blocks.length - 1] as HwpxParagraph).runs.length === 0 &&
    !(blocks[blocks.length - 1] as HwpxParagraph).pageBreak
  ) {
    blocks.pop()
  }

  return blocks.length > 0 ? blocks : [{ type: 'paragraph', runs: [] }]
}

/** RTF({\rtf1 ...}) 문서를 파싱해 HwpxBlock[]으로 변환한다. */
export function parseRtf(rawRtf: string): { blocks: HwpxBlock[]; text: string } {
  const cp949Decoder = (() => {
    try {
      return new TextDecoder('euc-kr')
    } catch {
      return new TextDecoder('utf-8')
    }
  })()

  const paragraphs: HwpxParagraph[] = []
  let currentRuns: HwpxRun[] = []
  let bold = false
  let italic = false
  let underline = false
  let strike = false
  let ucSkip = 1

  const pushText = (txt: string): void => {
    if (!txt) return
    const prev = currentRuns[currentRuns.length - 1]
    if (
      prev &&
      !!prev.bold === bold &&
      !!prev.italic === italic &&
      !!prev.underline === underline &&
      !!prev.strike === strike
    ) {
      prev.text += txt
    } else {
      currentRuns.push({
        text: txt,
        bold: bold || undefined,
        italic: italic || undefined,
        underline: underline || undefined,
        strike: strike || undefined
      })
    }
  }

  const flushParagraph = (): void => {
    paragraphs.push({
      type: 'paragraph',
      runs: currentRuns
    })
    currentRuns = []
  }

  const stack: Array<{
    bold: boolean
    italic: boolean
    underline: boolean
    strike: boolean
    ucSkip: number
    skipDest: boolean
  }> = []
  let skipDest = false

  let i = 0
  const len = rawRtf.length
  while (i < len) {
    const ch = rawRtf[i]
    if (ch === '{') {
      stack.push({ bold, italic, underline, strike, ucSkip, skipDest })
      if (rawRtf.slice(i + 1, i + 4) === '\\*\\') {
        skipDest = true
      }
      i += 1
      continue
    }
    if (ch === '}') {
      const popped = stack.pop()
      if (popped) {
        bold = popped.bold
        italic = popped.italic
        underline = popped.underline
        strike = popped.strike
        ucSkip = popped.ucSkip
        skipDest = popped.skipDest
      }
      i += 1
      continue
    }
    if (ch === '\r' || ch === '\n') {
      i += 1
      continue
    }
    if (ch === '\\') {
      i += 1
      if (i >= len) break
      const next = rawRtf[i]
      if (next === '\\' || next === '{' || next === '}') {
        if (!skipDest) pushText(next)
        i += 1
        continue
      }
      if (next === '~') {
        if (!skipDest) pushText(' ')
        i += 1
        continue
      }
      if (next === '-') {
        i += 1
        continue
      }
      if (next === '\n' || next === '\r') {
        if (!skipDest) flushParagraph()
        i += 1
        continue
      }
      if (next === "'") {
        // Collect consecutive \'xx hex escapes so multi-byte CP949/EUC-KR characters decode cleanly
        const hexBytes: number[] = []
        while (i < len && rawRtf[i] === "'" && i + 2 < len) {
          const hex = rawRtf.slice(i + 1, i + 3)
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            hexBytes.push(Number.parseInt(hex, 16))
            i += 3
            if (rawRtf[i] === '\\' && rawRtf[i + 1] === "'") {
              i += 1
            } else {
              break
            }
          } else {
            break
          }
        }
        if (!skipDest && hexBytes.length > 0) {
          pushText(cp949Decoder.decode(new Uint8Array(hexBytes)))
        }
        continue
      }

      // Parse control word
      const match = rawRtf.slice(i).match(/^([a-zA-Z]+)(-?\d+)? ?/)
      if (match) {
        const word = match[1]
        const param = match[2] !== undefined ? Number.parseInt(match[2], 10) : undefined
        i += match[0].length

        if (
          word === 'fonttbl' ||
          word === 'colortbl' ||
          word === 'stylesheet' ||
          word === 'info' ||
          word === 'pict' ||
          word === 'header' ||
          word === 'footer'
        ) {
          skipDest = true
          continue
        }
        if (skipDest) continue

        switch (word) {
          case 'par':
          case 'sect':
            flushParagraph()
            break
          case 'line':
            pushText('\n')
            break
          case 'tab':
            pushText('\t')
            break
          case 'b':
            bold = param !== 0
            break
          case 'i':
            italic = param !== 0
            break
          case 'ul':
            underline = param !== 0
            break
          case 'ulnone':
            underline = false
            break
          case 'strike':
            strike = param !== 0
            break
          case 'plain':
            bold = false
            italic = false
            underline = false
            strike = false
            break
          case 'uc':
            if (param !== undefined && param >= 0) ucSkip = param
            break
          case 'u':
            if (param !== undefined) {
              const code = param < 0 ? param + 65536 : param
              pushText(String.fromCharCode(code))
              // Skip replacement chars
              let skipped = 0
              while (skipped < ucSkip && i < len) {
                if (rawRtf[i] === '\\' && rawRtf[i + 1] === "'") {
                  i += 4
                } else if (rawRtf[i] !== '{' && rawRtf[i] !== '}') {
                  i += 1
                } else {
                  break
                }
                skipped += 1
              }
            }
            break
        }
        continue
      }
      i += 1
      continue
    }

    if (!skipDest) {
      pushText(ch)
    }
    i += 1
  }

  if (currentRuns.length > 0 || paragraphs.length === 0) {
    flushParagraph()
  }

  const blocks: HwpxBlock[] = paragraphs
  return {
    blocks,
    text: blocksToText(blocks)
  }
}

/** Microsoft Word 97-2004 (.doc) 바이너리(또는 RTF 위장 .doc)를 파싱한다. */
export function parseDocBinary(bytes: Uint8Array): {
  blocks: HwpxBlock[]
  text: string
  format: string
} {
  // 1. Check if the .doc file is actually RTF
  const headAscii = new TextDecoder('ascii').decode(bytes.subarray(0, Math.min(64, bytes.length)))
  if (headAscii.trimStart().startsWith('{\\rtf')) {
    const rtfText = new TextDecoder('ascii').decode(bytes)
    const parsed = parseRtf(rtfText)
    return {
      blocks: parsed.blocks,
      text: parsed.text,
      format: 'DOC (RTF)'
    }
  }

  if (!isCfbBytes(bytes)) {
    throw new Error('유효한 Microsoft Word(.doc) 복합 문서 형식이 아닙니다.')
  }

  const cfb = openCfb(bytes)
  const wordDoc = cfb.findStream('WordDocument')
  if (!wordDoc || wordDoc.length < 68) {
    throw new Error('WordDocument 스트림을 찾을 수 없습니다.')
  }

  const utf16Decoder = new TextDecoder('utf-16le')
  const ansiDecoder = (() => {
    try {
      return new TextDecoder('euc-kr')
    } catch {
      return new TextDecoder('windows-1252')
    }
  })()

  // Word 97-2004 FIB header fields
  const flags = readUInt16LE(wordDoc, 0x000a)
  const isEncrypted = (flags & 0x0100) !== 0
  if (isEncrypted) {
    throw new Error('암호가 설정된 DOC 문서는 열 수 없습니다.')
  }
  const use1Table = (flags & 0x0200) !== 0
  const tableStreamName = use1Table ? '1Table' : '0Table'
  const tableStream =
    cfb.findStream(tableStreamName) ?? cfb.findStream(use1Table ? '0Table' : '1Table')

  const ccpText = readUInt32LE(wordDoc, 0x004c)
  const fcClx = readUInt32LE(wordDoc, 0x01a2)
  const lcbClx = readUInt32LE(wordDoc, 0x01a6)

  let extractedText = ''

  if (tableStream && lcbClx > 0 && fcClx + lcbClx <= tableStream.length) {
    const clx = tableStream.subarray(fcClx, fcClx + lcbClx)
    let pos = 0
    while (pos < clx.length && clx[pos] === 0x01) {
      const cbGrpprl = readInt16LE(clx, pos + 1)
      if (cbGrpprl < 0) break
      pos += 3 + cbGrpprl
    }
    if (pos < clx.length && clx[pos] === 0x02) {
      const lcb = readUInt32LE(clx, pos + 1)
      const plcPcd = clx.subarray(pos + 5, Math.min(clx.length, pos + 5 + lcb))
      // PlcPcd has (n + 1) 4-byte CPs followed by n 8-byte PCDs: 4*(n+1) + 8*n = lcb => 12*n = lcb - 4
      const n = Math.floor((plcPcd.length - 4) / 12)
      if (n > 0) {
        const pieces: string[] = []
        let totalChars = 0
        for (let i = 0; i < n; i += 1) {
          const cpStart = readUInt32LE(plcPcd, i * 4)
          const cpEnd = readUInt32LE(plcPcd, (i + 1) * 4)
          const charCount = cpEnd - cpStart
          if (charCount <= 0) continue

          const pcdOffset = (n + 1) * 4 + i * 8
          const fcCompressed = readUInt32LE(plcPcd, pcdOffset + 2)
          const isCompressed = (fcCompressed & 0x40000000) !== 0
          const fc = fcCompressed & 0x3fffffff

          if (isCompressed) {
            const byteOffset = Math.floor(fc / 2)
            const byteLength = charCount
            if (byteOffset + byteLength <= wordDoc.length) {
              pieces.push(
                ansiDecoder.decode(wordDoc.subarray(byteOffset, byteOffset + byteLength))
              )
            }
          } else {
            const byteOffset = fc
            const byteLength = charCount * 2
            if (byteOffset + byteLength <= wordDoc.length) {
              pieces.push(
                utf16Decoder.decode(wordDoc.subarray(byteOffset, byteOffset + byteLength))
              )
            }
          }
          totalChars += charCount
          if (ccpText > 0 && totalChars >= ccpText) break
        }
        extractedText = ccpText > 0 ? pieces.join('').slice(0, ccpText) : pieces.join('')
      }
    }
  }

  // Fallback for Word 6.0/95 or non-standard FIB
  if (!extractedText.trim()) {
    const fcMin = readUInt32LE(wordDoc, 0x0018)
    const fcMac = readUInt32LE(wordDoc, 0x001c)
    if (fcMin > 0 && fcMac > fcMin && fcMac <= wordDoc.length) {
      const slice = wordDoc.subarray(fcMin, fcMac)
      // Check if UTF-16LE or CP949
      let zeroBytes = 0
      for (let i = 1; i < Math.min(slice.length, 512); i += 2) {
        if (slice[i] === 0) zeroBytes += 1
      }
      extractedText =
        zeroBytes > 40 ? utf16Decoder.decode(slice) : ansiDecoder.decode(slice)
    }
  }

  if (!extractedText.trim()) {
    throw new Error('DOC 문서에서 본문 텍스트를 추출하지 못했습니다.')
  }

  const blocks = wordTextToBlocks(extractedText)
  return {
    blocks,
    text: blocksToText(blocks),
    format: 'DOC (Word 97-2004)'
  }
}
