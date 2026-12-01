import { blocksToHtml, blocksToText } from './hwpxHtml'
import type { HwpxBlock } from './types'

export interface TooDocument {
  format: 'Tooword'
  version: string
  title: string
  savedAt: string
  html: string
  blocks: HwpxBlock[]
  text: string
}

export interface ParsedTooDocument {
  title: string
  html: string
  blocks: HwpxBlock[]
  text: string
  version: string
}

export function isTooBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false
  // Skip UTF-8 BOM or leading whitespace
  let i = 0
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    i = 3
  }
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) {
    i += 1
  }
  if (i >= bytes.length || bytes[i] !== 0x7b /* '{' */) return false
  const head = new TextDecoder('utf-8').decode(bytes.subarray(i, Math.min(bytes.length, i + 256)))
  return /"format"\s*:\s*"Tooword"/.test(head)
}

export function buildToo(blocks: HwpxBlock[], html: string, title: string): Uint8Array {
  const safeBlocks: HwpxBlock[] =
    blocks.length > 0 ? blocks : [{ type: 'paragraph', runs: [] }]
  const safeHtml = html && html.trim().length > 0 ? html : blocksToHtml(safeBlocks)
  const doc: TooDocument = {
    format: 'Tooword',
    version: '1.0',
    title: title || '제목 없음',
    savedAt: new Date().toISOString(),
    html: safeHtml,
    blocks: safeBlocks,
    text: blocksToText(safeBlocks)
  }
  return new TextEncoder().encode(JSON.stringify(doc, null, 2))
}

export function parseToo(bytes: Uint8Array, fallbackName = '제목 없음'): ParsedTooDocument {
  let raw = new TextDecoder('utf-8').decode(bytes)
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1)

  let parsed: Partial<TooDocument>
  try {
    parsed = JSON.parse(raw) as Partial<TooDocument>
  } catch {
    throw new Error('유효한 Tooword(.Too) 문서 형식이 아닙니다.')
  }

  if (parsed.format !== 'Tooword') {
    throw new Error('Tooword(.Too) 문서 서명이 일치하지 않습니다.')
  }

  const blocks = Array.isArray(parsed.blocks) ? parsed.blocks : []
  const html =
    typeof parsed.html === 'string' && parsed.html.trim().length > 0
      ? parsed.html
      : blocksToHtml(blocks)
  const text =
    typeof parsed.text === 'string' && parsed.text.length > 0
      ? parsed.text
      : blocksToText(blocks)
  const title =
    typeof parsed.title === 'string' && parsed.title.trim().length > 0
      ? parsed.title.trim()
      : fallbackName.replace(/\.too$/i, '')

  return {
    title,
    html,
    blocks,
    text,
    version: typeof parsed.version === 'string' ? parsed.version : '1.0'
  }
}
