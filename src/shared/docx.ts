import JSZip from 'jszip'
import { XMLParser } from 'fast-xml-parser'
import type {
  Align,
  HwpxBlock,
  HwpxParagraph,
  HwpxRun,
  HwpxTable,
  HwpxTableCell
} from './types'

export class DocxError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DocxError'
  }
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  allowBooleanAttributes: true,
  processEntities: true,
  htmlEntities: true,
  preserveOrder: true
})

const flatXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  allowBooleanAttributes: true,
  processEntities: true,
  htmlEntities: true
})

function toArray<T>(value: T | T[] | null | undefined): T[] {
  if (value == null) return []
  return Array.isArray(value) ? value : [value]
}

interface DocxStyleDef {
  id: string
  name: string
  basedOn?: string
  heading?: number
  quote?: boolean
  align?: Align
  run?: Partial<HwpxRun>
}

const HIGHLIGHT_MAP: Record<string, string> = {
  yellow: '#fff176',
  green: '#a5d6a7',
  cyan: '#80deea',
  magenta: '#f48fb1',
  blue: '#90caf9',
  red: '#ef9a9a',
  darkBlue: '#5c6bc0',
  darkCyan: '#26a69a',
  darkGreen: '#66bb6a',
  darkMagenta: '#ab47bc',
  darkRed: '#e57373',
  darkYellow: '#fbc02d',
  lightGray: '#e0e0e0',
  darkGray: '#9e9e9e'
}

function normalizeColor(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const cleaned = raw.trim().replace(/^#/, '')
  if (!cleaned || cleaned.toLowerCase() === 'auto' || cleaned.toLowerCase() === 'none') {
    return undefined
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`
  }
  if (HIGHLIGHT_MAP[raw]) return HIGHLIGHT_MAP[raw]
  return undefined
}

function parseAlign(val: string | undefined): Align | undefined {
  if (!val) return undefined
  const lower = val.toLowerCase()
  if (lower === 'center') return 'center'
  if (lower === 'right' || lower === 'end') return 'right'
  if (lower === 'both' || lower === 'distribute' || lower === 'justify') return 'justify'
  if (lower === 'left' || lower === 'start') return 'left'
  return undefined
}

/** ZIP 데이터가 DOCX 문서인지 확인한다. */
export async function isDocxArchive(data: Uint8Array | ArrayBuffer): Promise<boolean> {
  try {
    const zip = await JSZip.loadAsync(data)
    return Boolean(zip.file('word/document.xml'))
  } catch {
    return false
  }
}

function getAttrs(OrderedNode: Record<string, unknown>): Record<string, string> {
  return (OrderedNode[':@'] as Record<string, string> | undefined) ?? {}
}

function findChildren(nodeList: unknown[], tagName: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = []
  for (const item of nodeList) {
    if (item && typeof item === 'object' && tagName in (item as Record<string, unknown>)) {
      out.push(item as Record<string, unknown>)
    }
  }
  return out
}

function findFirstChild(
  nodeList: unknown[],
  tagName: string
): Record<string, unknown> | undefined {
  for (const item of nodeList) {
    if (item && typeof item === 'object' && tagName in (item as Record<string, unknown>)) {
      return item as Record<string, unknown>
    }
  }
  return undefined
}

function childrenOf(node: Record<string, unknown>, tagName: string): unknown[] {
  const raw = node[tagName]
  return Array.isArray(raw) ? raw : []
}

function boolVal(node: Record<string, unknown> | undefined): boolean {
  if (!node) return false
  const attrs = getAttrs(node)
  const val = (attrs['@_val'] ?? 'true').toLowerCase()
  return val !== 'false' && val !== '0' && val !== 'none'
}

function parseRunPrFromOrdered(rPrChildren: unknown[]): Partial<HwpxRun> {
  const run: Partial<HwpxRun> = {}
  const bNode = findFirstChild(rPrChildren, 'b') ?? findFirstChild(rPrChildren, 'bCs')
  if (bNode && boolVal(bNode)) run.bold = true

  const iNode = findFirstChild(rPrChildren, 'i') ?? findFirstChild(rPrChildren, 'iCs')
  if (iNode && boolVal(iNode)) run.italic = true

  const uNode = findFirstChild(rPrChildren, 'u')
  if (uNode) {
    const uVal = (getAttrs(uNode)['@_val'] ?? 'single').toLowerCase()
    if (uVal !== 'none' && uVal !== 'false' && uVal !== '0') run.underline = true
  }

  const sNode =
    findFirstChild(rPrChildren, 'strike') ?? findFirstChild(rPrChildren, 'dstrike')
  if (sNode && boolVal(sNode)) run.strike = true

  const colorNode = findFirstChild(rPrChildren, 'color')
  if (colorNode) {
    const hex = normalizeColor(getAttrs(colorNode)['@_val'])
    if (hex && hex !== '#000000') run.color = hex
  }

  const highlightNode = findFirstChild(rPrChildren, 'highlight')
  if (highlightNode) {
    const hex = normalizeColor(getAttrs(highlightNode)['@_val'])
    if (hex && hex !== '#ffffff') run.highlight = hex
  }

  const shdNode = findFirstChild(rPrChildren, 'shd')
  if (shdNode && !run.highlight) {
    const hex = normalizeColor(getAttrs(shdNode)['@_fill'])
    if (hex && hex !== '#ffffff') run.highlight = hex
  }

  const rFontsNode = findFirstChild(rPrChildren, 'rFonts')
  if (rFontsNode) {
    const attrs = getAttrs(rFontsNode)
    const font =
      attrs['@_eastAsia'] || attrs['@_ascii'] || attrs['@_hAnsi'] || attrs['@_cs']
    if (font) run.fontFamily = font
  }

  const szNode = findFirstChild(rPrChildren, 'sz') ?? findFirstChild(rPrChildren, 'szCs')
  if (szNode) {
    const halfPts = Number(getAttrs(szNode)['@_val'] ?? 0)
    if (Number.isFinite(halfPts) && halfPts > 0) {
      const pt = halfPts / 2
      const px = Math.round(((pt * 4) / 3) * 100) / 100
      if (Math.abs(px - 13.33) > 0.6) run.fontSize = px
    }
  }

  return run
}

export async function parseDocx(data: Uint8Array | ArrayBuffer): Promise<{
  title: string
  blocks: HwpxBlock[]
  sections: number
}> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(data)
  } catch {
    throw new DocxError('손상되었거나 유효하지 않은 DOCX(ZIP) 파일입니다.')
  }

  const docFile = zip.file('word/document.xml')
  if (!docFile) {
    throw new DocxError('DOCX 본문(word/document.xml)을 찾을 수 없습니다.')
  }

  // 1. Parse relationships (hyperlinks)
  const relsMap = new Map<string, string>()
  const relsFile = zip.file('word/_rels/document.xml.rels')
  if (relsFile) {
    try {
      const parsed = flatXmlParser.parse(await relsFile.async('string'))
      const rels = toArray(parsed?.Relationships?.Relationship)
      for (const rel of rels) {
        const id = String(rel?.['@_Id'] ?? '')
        const target = String(rel?.['@_Target'] ?? '')
        if (id && target) relsMap.set(id, target)
      }
    } catch {
      // ignore rels error
    }
  }

  // 2. Parse numbering.xml (bullet vs ordered lists)
  const numIdToKind = new Map<string, 'bullet' | 'ordered'>()
  const numberingFile = zip.file('word/numbering.xml')
  if (numberingFile) {
    try {
      const parsed = flatXmlParser.parse(await numberingFile.async('string'))
      const root = parsed?.numbering ?? parsed
      const abstractMap = new Map<string, 'bullet' | 'ordered'>()
      for (const abs of toArray(root?.abstractNum)) {
        const absId = String(abs?.['@_abstractNumId'] ?? '')
        const lvls = toArray(abs?.lvl)
        const firstFmt = String(lvls[0]?.numFmt?.['@_val'] ?? 'bullet').toLowerCase()
        const kind: 'bullet' | 'ordered' =
          firstFmt === 'bullet' || firstFmt === 'none' ? 'bullet' : 'ordered'
        if (absId) abstractMap.set(absId, kind)
      }
      for (const num of toArray(root?.num)) {
        const numId = String(num?.['@_numId'] ?? '')
        const absId = String(num?.abstractNumId?.['@_val'] ?? '')
        if (numId && absId && abstractMap.has(absId)) {
          numIdToKind.set(numId, abstractMap.get(absId)!)
        }
      }
    } catch {
      // ignore numbering error
    }
  }

  // 3. Parse styles.xml
  const stylesMap = new Map<string, DocxStyleDef>()
  const stylesFile = zip.file('word/styles.xml')
  if (stylesFile) {
    try {
      const parsed = flatXmlParser.parse(await stylesFile.async('string'))
      const root = parsed?.styles ?? parsed
      for (const st of toArray(root?.style)) {
        const id = String(st?.['@_styleId'] ?? '')
        if (!id) continue
        const name = String(st?.name?.['@_val'] ?? id)
        const basedOn = st?.basedOn?.['@_val'] ? String(st.basedOn['@_val']) : undefined
        let heading: number | undefined
        const headingMatch =
          name.match(/^heading\s*([1-6])$/i) ||
          id.match(/^Heading([1-6])$/i) ||
          name.match(/^제목\s*([1-6])$/)
        if (headingMatch) {
          heading = Number(headingMatch[1])
        } else if (/^(title|제목)$/i.test(name) || /^(Title)$/.test(id)) {
          heading = 1
        } else if (/^(subtitle|부제)$/i.test(name) || /^(Subtitle)$/.test(id)) {
          heading = 2
        }
        const outlineVal = st?.pPr?.outlineLvl?.['@_val']
        if (!heading && outlineVal !== undefined) {
          const lvl = Number(outlineVal)
          if (Number.isFinite(lvl) && lvl >= 0 && lvl <= 5) heading = lvl + 1
        }
        const quote = /quote|인용/i.test(name) || /Quote/i.test(id)
        const align = parseAlign(st?.pPr?.jc?.['@_val'])

        const run: Partial<HwpxRun> = {}
        const rPr = st?.rPr
        if (rPr) {
          if (rPr.b && String(rPr.b['@_val'] ?? 'true') !== 'false' && String(rPr.b['@_val'] ?? '1') !== '0') {
            run.bold = true
          }
          if (rPr.i && String(rPr.i['@_val'] ?? 'true') !== 'false' && String(rPr.i['@_val'] ?? '1') !== '0') {
            run.italic = true
          }
          const hex = normalizeColor(rPr.color?.['@_val'])
          if (hex && hex !== '#000000') run.color = hex
          const sz = Number(rPr.sz?.['@_val'] ?? 0)
          if (sz > 0) run.fontSize = Math.round((((sz / 2) * 4) / 3) * 100) / 100
        }

        stylesMap.set(id, { id, name, basedOn, heading, quote, align, run })
      }
    } catch {
      // ignore styles error
    }
  }

  let title = '한맥워드 문서'
  const coreFile = zip.file('docProps/core.xml')
  if (coreFile) {
    try {
      const parsed = flatXmlParser.parse(await coreFile.async('string'))
      const coreTitle = parsed?.coreProperties?.title
      if (typeof coreTitle === 'string' && coreTitle.trim()) title = coreTitle.trim()
    } catch {
      // ignore
    }
  }

  // 4. Parse word/document.xml preserving element order
  const xmlText = await docFile.async('string')
  const ordered = xmlParser.parse(xmlText) as unknown[]
  const docNode = findFirstChild(ordered, 'document')
  const bodyNode = docNode ? findFirstChild(childrenOf(docNode, 'document'), 'body') : undefined
  const bodyChildren = bodyNode ? childrenOf(bodyNode, 'body') : []

  const listCounters = new Map<string, number>()

  const extractRunsFromNodes = (
    nodes: unknown[],
    inherited: Partial<HwpxRun>,
    outRuns: HwpxRun[],
    state: { pageBreak?: boolean }
  ): void => {
    for (const item of nodes) {
      if (!item || typeof item !== 'object') continue
      const obj = item as Record<string, unknown>

      if ('r' in obj) {
        const rChildren = childrenOf(obj, 'r')
        const rPrNode = findFirstChild(rChildren, 'rPr')
        const rStyle = rPrNode
          ? { ...inherited, ...parseRunPrFromOrdered(childrenOf(rPrNode, 'rPr')) }
          : { ...inherited }

        for (const rChild of rChildren) {
          if (!rChild || typeof rChild !== 'object') continue
          const rc = rChild as Record<string, unknown>
          if ('t' in rc || 'delText' in rc) {
            if ('delText' in rc) continue
            const tChildren = childrenOf(rc, 't')
            let txt = ''
            for (const tc of tChildren) {
              if (tc && typeof tc === 'object' && '#text' in (tc as Record<string, unknown>)) {
                txt += String((tc as Record<string, unknown>)['#text'] ?? '')
              }
            }
            if (txt) outRuns.push({ ...rStyle, text: txt })
          } else if ('tab' in rc) {
            outRuns.push({ ...rStyle, text: '\t' })
          } else if ('br' in rc || 'cr' in rc) {
            const brType = getAttrs(rc)['@_type']
            if (brType === 'page') {
              state.pageBreak = true
            } else {
              outRuns.push({ ...rStyle, text: '\n' })
            }
          } else if ('ruby' in rc) {
            // Word OpenXML <w:ruby> (요미카타 / 후리가나)
            const rubyChildren = childrenOf(rc, 'ruby')
            const rtNode = findFirstChild(rubyChildren, 'rt')
            const baseNode = findFirstChild(rubyChildren, 'rubyBase')
            const rtRuns: HwpxRun[] = []
            const baseRuns: HwpxRun[] = []
            if (rtNode) extractRunsFromNodes(childrenOf(rtNode, 'rt'), {}, rtRuns, state)
            if (baseNode) {
              extractRunsFromNodes(childrenOf(baseNode, 'rubyBase'), rStyle, baseRuns, state)
            }
            const rubyText = rtRuns.map((r) => r.text).join('').trim()
            const baseText = baseRuns.map((r) => r.text).join('')
            if (baseText) {
              outRuns.push({
                ...rStyle,
                text: baseText,
                ruby: rubyText || undefined
              })
            }
          }
        }
      } else if ('hyperlink' in obj) {
        const rId = getAttrs(obj)['@_id']
        const href = rId ? relsMap.get(rId) : undefined
        const linkStyle: Partial<HwpxRun> = href
          ? { ...inherited, link: href, underline: true, color: inherited.color ?? '#2f6b57' }
          : inherited
        extractRunsFromNodes(childrenOf(obj, 'hyperlink'), linkStyle, outRuns, state)
      } else if ('ins' in obj) {
        extractRunsFromNodes(childrenOf(obj, 'ins'), inherited, outRuns, state)
      } else if ('smartTag' in obj) {
        extractRunsFromNodes(childrenOf(obj, 'smartTag'), inherited, outRuns, state)
      } else if ('sdt' in obj) {
        const sdtContent = findFirstChild(childrenOf(obj, 'sdt'), 'sdtContent')
        if (sdtContent) {
          extractRunsFromNodes(childrenOf(sdtContent, 'sdtContent'), inherited, outRuns, state)
        }
      }
    }
  }

  const mergeAdjacentRuns = (runs: HwpxRun[]): HwpxRun[] => {
    const out: HwpxRun[] = []
    for (const run of runs) {
      if (!run.text) continue
      const prev = out[out.length - 1]
      if (
        prev &&
        !!prev.bold === !!run.bold &&
        !!prev.italic === !!run.italic &&
        !!prev.underline === !!run.underline &&
        !!prev.strike === !!run.strike &&
        (prev.color ?? '') === (run.color ?? '') &&
        (prev.highlight ?? '') === (run.highlight ?? '') &&
        (prev.fontFamily ?? '') === (run.fontFamily ?? '') &&
        (prev.fontSize ?? 0) === (run.fontSize ?? 0) &&
        (prev.link ?? '') === (run.link ?? '') &&
        !prev.ruby &&
        !run.ruby
      ) {
        prev.text += run.text
      } else {
        out.push({ ...run })
      }
    }
    return out
  }

  const parseParagraphNode = (pObj: Record<string, unknown>): HwpxBlock[] => {
    const pChildren = childrenOf(pObj, 'p')
    const pPrNode = findFirstChild(pChildren, 'pPr')
    const pPrChildren = pPrNode ? childrenOf(pPrNode, 'pPr') : []

    const pStyleNode = findFirstChild(pPrChildren, 'pStyle')
    const styleId = pStyleNode ? getAttrs(pStyleNode)['@_val'] : undefined
    const styleDef = styleId ? stylesMap.get(styleId) : undefined

    let heading = styleDef?.heading
    const outlineNode = findFirstChild(pPrChildren, 'outlineLvl')
    if (!heading && outlineNode) {
      const lvl = Number(getAttrs(outlineNode)['@_val'])
      if (Number.isFinite(lvl) && lvl >= 0 && lvl <= 5) heading = lvl + 1
    }

    const jcNode = findFirstChild(pPrChildren, 'jc')
    const align = parseAlign(jcNode ? getAttrs(jcNode)['@_val'] : undefined) ?? styleDef?.align

    const indNode = findFirstChild(pPrChildren, 'ind')
    let indent: number | undefined
    if (indNode) {
      const leftTwips = Number(getAttrs(indNode)['@_left'] ?? getAttrs(indNode)['@_start'] ?? 0)
      if (Number.isFinite(leftTwips) && leftTwips >= 360) {
        indent = Math.min(5, Math.max(1, Math.round(leftTwips / 720)))
      }
    }

    const pageBreakBeforeNode = findFirstChild(pPrChildren, 'pageBreakBefore')
    const state = {
      pageBreak: pageBreakBeforeNode ? boolVal(pageBreakBeforeNode) : false
    }

    // Check paragraph border bottom for horizontal rule
    const pBdrNode = findFirstChild(pPrChildren, 'pBdr')
    const hasBottomRule = pBdrNode
      ? Boolean(findFirstChild(childrenOf(pBdrNode, 'pBdr'), 'bottom'))
      : false

    // Check numbering (lists)
    let list: HwpxParagraph['list']
    const numPrNode = findFirstChild(pPrChildren, 'numPr')
    if (numPrNode) {
      const numPrChildren = childrenOf(numPrNode, 'numPr')
      const ilvlNode = findFirstChild(numPrChildren, 'ilvl')
      const numIdNode = findFirstChild(numPrChildren, 'numId')
      const numId = numIdNode ? getAttrs(numIdNode)['@_val'] : undefined
      const level = Math.max(0, Math.min(4, Number(ilvlNode ? getAttrs(ilvlNode)['@_val'] : 0) || 0))
      if (numId && numId !== '0') {
        const kind = numIdToKind.get(numId) ?? 'bullet'
        const counterKey = `${numId}:${level}`
        const nextIndex = (listCounters.get(counterKey) ?? 0) + 1
        listCounters.set(counterKey, nextIndex)
        list = {
          kind,
          level,
          index: kind === 'ordered' ? nextIndex : undefined
        }
      }
    }

    const rawRuns: HwpxRun[] = []
    extractRunsFromNodes(pChildren, styleDef?.run ?? {}, rawRuns, state)
    const runs = mergeAdjacentRuns(rawRuns)

    if (hasBottomRule && runs.length === 0) {
      return [{ type: 'rule' }]
    }

    const paragraph: HwpxParagraph = {
      type: 'paragraph',
      runs,
      align,
      heading,
      indent,
      quote: styleDef?.quote ? true : undefined,
      pageBreak: state.pageBreak ? true : undefined,
      list
    }
    return [paragraph]
  }

  const parseTableNode = (tblObj: Record<string, unknown>): HwpxTable => {
    const tblChildren = childrenOf(tblObj, 'tbl')
    const trNodes = findChildren(tblChildren, 'tr')

    interface RawCell {
      blocks: HwpxBlock[]
      colspan: number
      vMerge?: 'restart' | 'continue'
      background?: string
      align?: Align
    }

    const rawRows: RawCell[][] = trNodes.map((trObj) => {
      const trChildren = childrenOf(trObj, 'tr')
      const tcNodes = findChildren(trChildren, 'tc')
      return tcNodes.map((tcObj) => {
        const tcChildren = childrenOf(tcObj, 'tc')
        const tcPrNode = findFirstChild(tcChildren, 'tcPr')
        const tcPrChildren = tcPrNode ? childrenOf(tcPrNode, 'tcPr') : []

        const gridSpanNode = findFirstChild(tcPrChildren, 'gridSpan')
        const colspan = Math.max(
          1,
          Number(gridSpanNode ? getAttrs(gridSpanNode)['@_val'] : 1) || 1
        )

        const vMergeNode = findFirstChild(tcPrChildren, 'vMerge')
        let vMerge: 'restart' | 'continue' | undefined
        if (vMergeNode) {
          const val = (getAttrs(vMergeNode)['@_val'] ?? 'continue').toLowerCase()
          vMerge = val === 'restart' ? 'restart' : 'continue'
        }

        const shdNode = findFirstChild(tcPrChildren, 'shd')
        const background = shdNode ? normalizeColor(getAttrs(shdNode)['@_fill']) : undefined

        const cellBlocks = parseContainerChildren(tcChildren)
        const firstPara = cellBlocks.find(
          (b): b is HwpxParagraph => b.type === 'paragraph' && Boolean(b.align)
        )

        return {
          blocks: cellBlocks.length > 0 ? cellBlocks : [{ type: 'paragraph', runs: [] }],
          colspan,
          vMerge,
          background: background !== '#ffffff' ? background : undefined,
          align: firstPara?.align
        }
      })
    })

    // Resolve vMerge into rowspan and filter out 'continue' cells
    const rows: HwpxTableCell[][] = []
    for (let r = 0; r < rawRows.length; r += 1) {
      const outRow: HwpxTableCell[] = []
      let colCursor = 0
      for (let c = 0; c < rawRows[r].length; c += 1) {
        const cell = rawRows[r][c]
        if (cell.vMerge === 'continue') {
          colCursor += cell.colspan
          continue
        }
        let rowspan = 1
        if (cell.vMerge === 'restart') {
          for (let nr = r + 1; nr < rawRows.length; nr += 1) {
            let nCol = 0
            let matched = false
            for (const nCell of rawRows[nr]) {
              if (nCol === colCursor && nCell.vMerge === 'continue') {
                matched = true
                break
              }
              nCol += nCell.colspan
            }
            if (matched) rowspan += 1
            else break
          }
        }
        outRow.push({
          blocks: cell.blocks,
          colspan: cell.colspan > 1 ? cell.colspan : undefined,
          rowspan: rowspan > 1 ? rowspan : undefined,
          background: cell.background,
          align: cell.align
        })
        colCursor += cell.colspan
      }
      if (outRow.length > 0) rows.push(outRow)
    }

    return {
      type: 'table',
      rows: rows.length > 0 ? rows : [[{ blocks: [{ type: 'paragraph', runs: [] }] }]],
      border: true
    }
  }

  function parseContainerChildren(nodes: unknown[]): HwpxBlock[] {
    const out: HwpxBlock[] = []
    for (const item of nodes) {
      if (!item || typeof item !== 'object') continue
      const obj = item as Record<string, unknown>
      if ('p' in obj) {
        out.push(...parseParagraphNode(obj))
      } else if ('tbl' in obj) {
        out.push(parseTableNode(obj))
      } else if ('sdt' in obj) {
        const sdtContent = findFirstChild(childrenOf(obj, 'sdt'), 'sdtContent')
        if (sdtContent) {
          out.push(...parseContainerChildren(childrenOf(sdtContent, 'sdtContent')))
        }
      }
    }
    return out
  }

  const blocks = parseContainerChildren(bodyChildren)
  return {
    title,
    blocks: blocks.length > 0 ? blocks : [{ type: 'paragraph', runs: [] }],
    sections: 1
  }
}

// MARK: - DOCX Builder

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** HwpxBlock[] 문서 모델을 표준 Microsoft Word (.docx) 바이너리로 직렬화한다. */
export async function buildDocx(
  blocks: HwpxBlock[],
  title = '한맥워드 문서'
): Promise<Uint8Array> {
  const zip = new JSZip()

  const rels: Array<{ id: string; target: string }> = []
  const registerLink = (url: string): string => {
    const existing = rels.find((r) => r.target === url)
    if (existing) return existing.id
    const id = `rIdLink${rels.length + 1}`
    rels.push({ id, target: url })
    return id
  }

  const buildRunXml = (run: HwpxRun): string => {
    const rPr: string[] = []
    const font = run.fontFamily || '맑은 고딕'
    rPr.push(
      `<w:rFonts w:ascii="${escapeXml(font)}" w:hAnsi="${escapeXml(font)}" w:eastAsia="${escapeXml(font)}" w:cs="${escapeXml(font)}"/>`
    )
    if (run.bold) rPr.push('<w:b/>')
    if (run.italic) rPr.push('<w:i/>')
    if (run.underline) rPr.push('<w:u w:val="single"/>')
    if (run.strike) rPr.push('<w:strike/>')
    if (run.color) {
      const hex = run.color.replace(/^#/, '').toUpperCase()
      if (/^[0-9A-F]{6}$/.test(hex)) rPr.push(`<w:color w:val="${hex}"/>`)
    }
    if (run.highlight) {
      const hex = run.highlight.replace(/^#/, '').toUpperCase()
      if (/^[0-9A-F]{6}$/.test(hex)) {
        rPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hex}"/>`)
      }
    }
    if (run.fontSize && Number.isFinite(run.fontSize) && run.fontSize > 0) {
      const halfPts = Math.max(12, Math.min(240, Math.round(((run.fontSize * 3) / 4) * 2)))
      rPr.push(`<w:sz w:val="${halfPts}"/><w:szCs w:val="${halfPts}"/>`)
    }

    const parts = run.text.split(/(\n|\t)/)
    const inner = parts
      .filter((p) => p.length > 0)
      .map((part) => {
        if (part === '\n') return '<w:br/>'
        if (part === '\t') return '<w:tab/>'
        return `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`
      })
      .join('')

    let rXml: string
    if (run.ruby && run.ruby.trim()) {
      rXml = `<w:r><w:rPr>${rPr.join('')}</w:rPr><w:ruby><w:rubyPr><w:rubyAlign w:val="center"/><w:hps w:val="12"/><w:hpsRaise w:val="22"/><w:hpsBaseText w:val="22"/><w:lid w:val="ja-JP"/></w:rubyPr><w:rt><w:r><w:rPr>${rPr.join('')}</w:rPr><w:t>${escapeXml(run.ruby.trim())}</w:t></w:r></w:rt><w:rubyBase><w:r><w:rPr>${rPr.join('')}</w:rPr>${inner || '<w:t/>'}</w:r></w:rubyBase></w:ruby></w:r>`
    } else {
      rXml = `<w:r><w:rPr>${rPr.join('')}</w:rPr>${inner || '<w:t/>'}</w:r>`
    }
    if (run.link) {
      const rId = registerLink(run.link)
      return `<w:hyperlink r:id="${rId}" w:history="1">${rXml}</w:hyperlink>`
    }
    return rXml
  }

  const buildParagraphXml = (p: HwpxParagraph): string => {
    const pPr: string[] = []
    if (p.heading && p.heading >= 1 && p.heading <= 6) {
      pPr.push(`<w:pStyle w:val="Heading${p.heading}"/>`)
    } else if (p.quote) {
      pPr.push('<w:pStyle w:val="Quote"/>')
    }
    if (p.pageBreak) {
      pPr.push('<w:pageBreakBefore/>')
    }
    if (p.list) {
      const numId = p.list.kind === 'ordered' ? '2' : '1'
      const ilvl = Math.max(0, Math.min(4, p.list.level))
      pPr.push(`<w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr>`)
    }
    if (p.indent && p.indent > 0) {
      pPr.push(`<w:ind w:left="${p.indent * 720}"/>`)
    }
    if (p.align) {
      const jc = p.align === 'justify' ? 'both' : p.align
      pPr.push(`<w:jc w:val="${jc}"/>`)
    }

    const runsXml = p.runs.map(buildRunXml).join('')
    return `<w:p>${pPr.length > 0 ? `<w:pPr>${pPr.join('')}</w:pPr>` : ''}${runsXml}</w:p>`
  }

  const buildTableXml = (tbl: HwpxTable): string => {
    const rowsXml = tbl.rows
      .map((row) => {
        const cellsXml = row
          .map((cell) => {
            const tcPr: string[] = []
            if (cell.colspan && cell.colspan > 1) {
              tcPr.push(`<w:gridSpan w:val="${cell.colspan}"/>`)
            }
            if (cell.background) {
              const hex = cell.background.replace(/^#/, '').toUpperCase()
              if (/^[0-9A-F]{6}$/.test(hex)) {
                tcPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hex}"/>`)
              }
            }
            const cellBody = cell.blocks
              .map((b) => {
                if (b.type === 'paragraph') return buildParagraphXml(b)
                if (b.type === 'table') return buildTableXml(b)
                return buildParagraphXml({
                  type: 'paragraph',
                  runs: [{ text: '────────────────' }]
                })
              })
              .join('')
            return `<w:tc><w:tcPr>${tcPr.join('')}</w:tcPr>${cellBody || '<w:p/>'}</w:tc>`
          })
          .join('')
        return `<w:tr>${cellsXml}</w:tr>`
      })
      .join('')

    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="8D877C"/><w:left w:val="single" w:sz="4" w:space="0" w:color="8D877C"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="8D877C"/><w:right w:val="single" w:sz="4" w:space="0" w:color="8D877C"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="8D877C"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="8D877C"/></w:tblBorders></w:tblPr>${rowsXml}</w:tbl>`
  }

  const bodyXml = blocks
    .map((block) => {
      if (block.type === 'paragraph') return buildParagraphXml(block)
      if (block.type === 'table') return buildTableXml(block)
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CFC8BA"/></w:pBdr></w:pPr></w:p>'
    })
    .join('')

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`
  )

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`
  )

  const linkRelsXml = rels
    .map(
      (r) =>
        `  <Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(r.target)}" TargetMode="External"/>`
    )
    .join('\n')

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
${linkRelsXml}
</Relationships>`
  )

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr><w:rFonts w:ascii="맑은 고딕" w:hAnsi="맑은 고딕" w:eastAsia="맑은 고딕"/><w:sz w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:pPr><w:outlineLvl w:val="3"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="4B463E"/></w:rPr></w:style>
</w:styles>`
  )

  zip.file(
    'word/numbering.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="◦"/></w:lvl>
    <w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="▪"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%2."/></w:lvl>
    <w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%3."/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>
</w:numbering>`
  )

  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${escapeXml(title)}</dc:title>
  <dc:creator>한맥워드</dc:creator>
</cp:coreProperties>`
  )

  zip.file(
    'docProps/app.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>한맥워드 (HanMac Word)</Application>
</Properties>`
  )

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>${bodyXml || '<w:p/>'}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body>
</w:document>`
  )

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  })
}
