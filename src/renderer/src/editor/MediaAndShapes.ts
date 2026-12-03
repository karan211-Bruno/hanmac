import { mergeAttributes, Node } from '@tiptap/core'

export type ImageAlignMode = 'left' | 'center' | 'right' | 'float-left' | 'float-right'
export type ShapeKind = 'rect' | 'rounded' | 'circle' | 'arrow' | 'star' | 'callout' | 'banner'
export type ChartKind = 'bar' | 'pie' | 'line'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    imagePro: {
      insertImagePro: (attrs: {
        src: string
        alt?: string
        widthPct?: number
        align?: ImageAlignMode
        radius?: number
        shadow?: boolean
        caption?: string
      }) => ReturnType
      updateImagePro: (attrs: {
        widthPct?: number
        align?: ImageAlignMode
        radius?: number
        shadow?: boolean
        caption?: string
      }) => ReturnType
    }
    shapeBlock: {
      insertShapeBlock: (attrs?: {
        kind?: ShapeKind
        label?: string
        fill?: string
        stroke?: string
        textColor?: string
        widthPx?: number
        heightPx?: number
        align?: 'left' | 'center' | 'right'
      }) => ReturnType
      updateShapeBlock: (attrs: {
        kind?: ShapeKind
        label?: string
        fill?: string
        stroke?: string
        textColor?: string
        widthPx?: number
        heightPx?: number
        align?: 'left' | 'center' | 'right'
      }) => ReturnType
    }
    chartBlock: {
      insertChartBlock: (attrs?: {
        chartType?: ChartKind
        title?: string
        labels?: string
        values?: string
        accent?: string
        widthPct?: number
      }) => ReturnType
      updateChartBlock: (attrs: {
        chartType?: ChartKind
        title?: string
        labels?: string
        values?: string
        accent?: string
        widthPct?: number
      }) => ReturnType
    }
    equationBlock: {
      insertEquationBlock: (formula: string) => ReturnType
    }
    footnoteInline: {
      insertFootnote: (note: string) => ReturnType
    }
  }
}

/** Apple Pages 스타일 이미지 블록 (크기 % · 정렬 · 텍스트 감싸기 · 모서리 둥글기 · 그림자 · 캡션) */
export const ImagePro = Node.create({
  name: 'imagePro',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
      widthPct: {
        default: 72,
        parseHTML: (el) => {
          const n = Number.parseInt(el.getAttribute('data-width-pct') || '72', 10)
          return Number.isFinite(n) ? Math.max(15, Math.min(100, n)) : 72
        }
      },
      align: {
        default: 'center' as ImageAlignMode,
        parseHTML: (el) => (el.getAttribute('data-align') as ImageAlignMode) || 'center'
      },
      radius: {
        default: 6,
        parseHTML: (el) => {
          const n = Number.parseInt(el.getAttribute('data-radius') || '6', 10)
          return Number.isFinite(n) ? n : 6
        }
      },
      shadow: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-shadow') !== 'false'
      },
      caption: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-caption') || ''
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-tooword-image]',
        getAttrs: (el) => {
          const dom = el as HTMLElement
          const img = dom.querySelector('img')
          return {
            src: img?.getAttribute('src') || dom.getAttribute('data-src') || '',
            alt: img?.getAttribute('alt') || '',
            widthPct: Number.parseInt(dom.getAttribute('data-width-pct') || '72', 10) || 72,
            align: (dom.getAttribute('data-align') as ImageAlignMode) || 'center',
            radius: Number.parseInt(dom.getAttribute('data-radius') || '6', 10) || 0,
            shadow: dom.getAttribute('data-shadow') !== 'false',
            caption: dom.getAttribute('data-caption') || dom.querySelector('figcaption')?.textContent || ''
          }
        }
      },
      {
        tag: 'img[src]',
        getAttrs: (el) => {
          const img = el as HTMLImageElement
          return {
            src: img.getAttribute('src') || '',
            alt: img.getAttribute('alt') || '',
            widthPct: 72,
            align: 'center' as ImageAlignMode,
            radius: 4,
            shadow: false,
            caption: ''
          }
        }
      }
    ]
  },

  renderHTML({ node, HTMLAttributes }) {
    const widthPct = Number(node.attrs.widthPct) || 72
    const align = (node.attrs.align as ImageAlignMode) || 'center'
    const radius = Number(node.attrs.radius) || 0
    const shadow = Boolean(node.attrs.shadow)
    const caption = String(node.attrs.caption || '').trim()

    let figureStyle = `width: ${widthPct}%;`
    if (align === 'center') figureStyle += ' margin: 14px auto;'
    else if (align === 'left') figureStyle += ' margin: 14px auto 14px 0;'
    else if (align === 'right') figureStyle += ' margin: 14px 0 14px auto;'
    else if (align === 'float-left') figureStyle += ' float: left; margin: 6px 18px 12px 0;'
    else if (align === 'float-right') figureStyle += ' float: right; margin: 6px 0 12px 18px;'

    const imgStyle = `width: 100%; height: auto; display: block; border-radius: ${radius}px; ${
      shadow ? 'box-shadow: 0 6px 18px rgba(31, 29, 26, 0.14);' : ''
    }`

    const children: unknown[] = [
      ['img', { src: node.attrs.src, alt: node.attrs.alt || '', style: imgStyle }]
    ]
    if (caption) {
      children.push(['figcaption', { class: 'tooword-img-caption' }, caption])
    }

    return [
      'figure',
      mergeAttributes(HTMLAttributes, {
        'data-tooword-image': 'true',
        'data-width-pct': String(widthPct),
        'data-align': align,
        'data-radius': String(radius),
        'data-shadow': shadow ? 'true' : 'false',
        'data-caption': caption,
        class: `tooword-image-block align-${align}`,
        style: figureStyle
      }),
      ...children
    ]
  },

  addCommands() {
    return {
      insertImagePro:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name, attrs }, { type: 'paragraph' }]),
      updateImagePro:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs)
    }
  }
})

function buildShapeSvg(
  kind: ShapeKind,
  w: number,
  h: number,
  fill: string,
  stroke: string,
  label: string,
  textColor: string
): string {
  const esc = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  let body = ''
  if (kind === 'rect') {
    body = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" fill="${fill}" stroke="${stroke}" stroke-width="2" />`
  } else if (kind === 'rounded') {
    body = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="16" ry="16" fill="${fill}" stroke="${stroke}" stroke-width="2" />`
  } else if (kind === 'circle') {
    body = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 2}" ry="${h / 2 - 2}" fill="${fill}" stroke="${stroke}" stroke-width="2" />`
  } else if (kind === 'arrow') {
    const shaftH = h * 0.44
    const topY = (h - shaftH) / 2
    const headX = w * 0.68
    body = `<polygon points="2,${topY} ${headX},${topY} ${headX},2 ${w - 2},${h / 2} ${headX},${h - 2} ${headX},${topY + shaftH} 2,${topY + shaftH}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" />`
  } else if (kind === 'star') {
    const cx = w / 2
    const cy = h / 2
    const outer = Math.min(w, h) / 2 - 3
    const inner = outer * 0.44
    const pts: string[] = []
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? outer : inner
      const ang = (Math.PI / 5) * i - Math.PI / 2
      pts.push(`${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`)
    }
    body = `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" />`
  } else if (kind === 'callout') {
    const bh = h - 18
    body = `<path d="M 14 2 H ${w - 14} Q ${w - 2} 2 ${w - 2} 14 V ${bh - 12} Q ${w - 2} ${bh} ${w - 14} ${bh} H 48 L 24 ${h - 2} L 30 ${bh} H 14 Q 2 ${bh} 2 ${bh - 12} V 14 Q 2 2 14 2 Z" fill="${fill}" stroke="${stroke}" stroke-width="2" />`
  } else {
    body = `<polygon points="2,2 ${w - 14},2 ${w - 2},${h / 2} ${w - 14},${h - 2} 2,${h - 2} 14,${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" />`
  }

  const textY = kind === 'callout' ? (h - 18) / 2 + 5 : h / 2 + 5
  const textEl = label
    ? `<text x="${w / 2}" y="${textY}" text-anchor="middle" fill="${textColor}" font-size="14" font-weight="600" font-family="Apple SD Gothic Neo, sans-serif">${esc(label)}</text>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="max-width:100%;height:auto;display:block;">${body}${textEl}</svg>`
}

/** Apple Pages 도형(Shapes) 블록 */
export const ShapeBlock = Node.create({
  name: 'shapeBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      kind: { default: 'rounded' as ShapeKind, parseHTML: (el) => (el.getAttribute('data-kind') as ShapeKind) || 'rounded' },
      label: { default: '강조 도형', parseHTML: (el) => el.getAttribute('data-label') ?? '' },
      fill: { default: '#f4e4dc', parseHTML: (el) => el.getAttribute('data-fill') || '#f4e4dc' },
      stroke: { default: '#a8432f', parseHTML: (el) => el.getAttribute('data-stroke') || '#a8432f' },
      textColor: { default: '#2b241d', parseHTML: (el) => el.getAttribute('data-text-color') || '#2b241d' },
      widthPx: { default: 260, parseHTML: (el) => Number.parseInt(el.getAttribute('data-width') || '260', 10) || 260 },
      heightPx: { default: 84, parseHTML: (el) => Number.parseInt(el.getAttribute('data-height') || '84', 10) || 84 },
      align: { default: 'center', parseHTML: (el) => el.getAttribute('data-align') || 'center' }
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-tooword-shape]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const kind = (node.attrs.kind as ShapeKind) || 'rounded'
    const w = Number(node.attrs.widthPx) || 260
    const h = Number(node.attrs.heightPx) || 84
    const fill = String(node.attrs.fill || '#f4e4dc')
    const stroke = String(node.attrs.stroke || '#a8432f')
    const textColor = String(node.attrs.textColor || '#2b241d')
    const label = String(node.attrs.label ?? '')
    const align = String(node.attrs.align || 'center')
    const svg = buildShapeSvg(kind, w, h, fill, stroke, label, textColor)
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

    const alignStyle =
      align === 'left'
        ? 'justify-content: flex-start;'
        : align === 'right'
          ? 'justify-content: flex-end;'
          : 'justify-content: center;'

    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-tooword-shape': 'true',
        'data-kind': kind,
        'data-label': label,
        'data-fill': fill,
        'data-stroke': stroke,
        'data-text-color': textColor,
        'data-width': String(w),
        'data-height': String(h),
        'data-align': align,
        class: 'tooword-shape-block',
        style: `display: flex; ${alignStyle} margin: 12px 0;`
      }),
      ['img', { src: dataUri, alt: label || kind, style: `width: ${w}px; max-width: 100%; height: auto; display: block;` }]
    ]
  },

  addCommands() {
    return {
      insertShapeBlock:
        (attrs = {}) =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name, attrs }, { type: 'paragraph' }]),
      updateShapeBlock:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs)
    }
  }
})

const CHART_PALETTE = ['#a8432f', '#1e3a5f', '#2f6b57', '#d97706', '#7a4c7e', '#0ea5e9', '#64748b']

function buildChartSvg(
  chartType: ChartKind,
  title: string,
  labelsRaw: string,
  valuesRaw: string,
  accent: string
): string {
  const esc = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const labels = labelsRaw.split(',').map((s) => s.trim()).filter(Boolean)
  const values = valuesRaw
    .split(',')
    .map((s) => Number.parseFloat(s.trim()))
    .map((n) => (Number.isFinite(n) && n >= 0 ? n : 0))
  const n = Math.max(1, Math.min(labels.length || values.length, 10))
  const safeLabels = Array.from({ length: n }, (_, i) => labels[i] ?? `항목 ${i + 1}`)
  const safeValues = Array.from({ length: n }, (_, i) => values[i] ?? 0)
  const maxVal = Math.max(1, ...safeValues)

  const W = 560
  const H = 260
  let body = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="#fcfaf4" stroke="#dfd8ca" />`
  if (title) {
    body += `<text x="20" y="28" fill="#2c2822" font-size="14" font-weight="700" font-family="Apple SD Gothic Neo, sans-serif">${esc(title)}</text>`
  }

  if (chartType === 'bar') {
    const plotL = 44
    const plotR = W - 24
    const plotT = 46
    const plotB = H - 36
    const plotW = plotR - plotL
    const plotH = plotB - plotT
    for (let g = 0; g <= 4; g += 1) {
      const y = plotB - (plotH * g) / 4
      body += `<line x1="${plotL}" y1="${y}" x2="${plotR}" y2="${y}" stroke="#e8e2d5" stroke-width="1" />`
      body += `<text x="${plotL - 6}" y="${y + 3}" text-anchor="end" fill="#8b8273" font-size="9">${Math.round((maxVal * g) / 4)}</text>`
    }
    const slot = plotW / n
    const barW = Math.min(48, slot * 0.56)
    safeValues.forEach((v, i) => {
      const h = (v / maxVal) * plotH
      const x = plotL + slot * i + (slot - barW) / 2
      const y = plotB - h
      const color = i === 0 ? accent : CHART_PALETTE[i % CHART_PALETTE.length]
      body += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${color}" />`
      body += `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="#4a4439" font-size="10" font-weight="600">${v}</text>`
      body += `<text x="${(x + barW / 2).toFixed(1)}" y="${plotB + 16}" text-anchor="middle" fill="#5e5648" font-size="10">${esc(safeLabels[i])}</text>`
    })
  } else if (chartType === 'line') {
    const plotL = 44
    const plotR = W - 28
    const plotT = 46
    const plotB = H - 36
    const plotW = plotR - plotL
    const plotH = plotB - plotT
    for (let g = 0; g <= 4; g += 1) {
      const y = plotB - (plotH * g) / 4
      body += `<line x1="${plotL}" y1="${y}" x2="${plotR}" y2="${y}" stroke="#e8e2d5" stroke-width="1" />`
      body += `<text x="${plotL - 6}" y="${y + 3}" text-anchor="end" fill="#8b8273" font-size="9">${Math.round((maxVal * g) / 4)}</text>`
    }
    const pts = safeValues.map((v, i) => {
      const x = n === 1 ? plotL + plotW / 2 : plotL + (plotW * i) / (n - 1)
      const y = plotB - (v / maxVal) * plotH
      return { x, y, v, label: safeLabels[i] }
    })
    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    body += `<polyline fill="none" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round" points="${polyline}" />`
    pts.forEach((p) => {
      body += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#fffdf8" stroke="${accent}" stroke-width="2.5" />`
      body += `<text x="${p.x.toFixed(1)}" y="${(p.y - 9).toFixed(1)}" text-anchor="middle" fill="#4a4439" font-size="10" font-weight="600">${p.v}</text>`
      body += `<text x="${p.x.toFixed(1)}" y="${plotB + 16}" text-anchor="middle" fill="#5e5648" font-size="10">${esc(p.label)}</text>`
    })
  } else {
    // Pie chart
    const total = safeValues.reduce((a, b) => a + b, 0) || 1
    const cx = 170
    const cy = 148
    const r = 82
    let startAngle = -Math.PI / 2
    safeValues.forEach((v, i) => {
      const frac = v / total
      const angle = frac * Math.PI * 2
      const endAngle = startAngle + angle
      const x1 = cx + r * Math.cos(startAngle)
      const y1 = cy + r * Math.sin(startAngle)
      const x2 = cx + r * Math.cos(endAngle)
      const y2 = cy + r * Math.sin(endAngle)
      const largeArc = angle > Math.PI ? 1 : 0
      const color = i === 0 ? accent : CHART_PALETTE[i % CHART_PALETTE.length]
      if (frac >= 0.999) {
        body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" />`
      } else if (frac > 0) {
        body += `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${color}" stroke="#fcfaf4" stroke-width="1.5" />`
      }
      const ly = 66 + i * 24
      body += `<rect x="300" y="${ly - 9}" width="11" height="11" rx="2" fill="${color}" />`
      body += `<text x="318" y="${ly}" fill="#3b352c" font-size="11.5" font-family="Apple SD Gothic Neo, sans-serif">${esc(safeLabels[i])} — ${v} (${Math.round(frac * 100)}%)</text>`
      startAngle = endAngle
    })
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">${body}</svg>`
}

/** Apple Pages 차트(막대 · 원형 · 꺾은선) 벡터 SVG 블록 */
export const ChartBlock = Node.create({
  name: 'chartBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      chartType: { default: 'bar' as ChartKind, parseHTML: (el) => (el.getAttribute('data-chart-type') as ChartKind) || 'bar' },
      title: { default: '데이터 차트', parseHTML: (el) => el.getAttribute('data-title') || '데이터 차트' },
      labels: { default: '1분기,2분기,3분기,4분기', parseHTML: (el) => el.getAttribute('data-labels') || '1분기,2분기,3분기,4분기' },
      values: { default: '45,68,82,96', parseHTML: (el) => el.getAttribute('data-values') || '45,68,82,96' },
      accent: { default: '#a8432f', parseHTML: (el) => el.getAttribute('data-accent') || '#a8432f' },
      widthPct: { default: 92, parseHTML: (el) => Number.parseInt(el.getAttribute('data-width') || '92', 10) || 92 }
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-tooword-chart]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const chartType = (node.attrs.chartType as ChartKind) || 'bar'
    const title = String(node.attrs.title || '')
    const labels = String(node.attrs.labels || '')
    const values = String(node.attrs.values || '')
    const accent = String(node.attrs.accent || '#a8432f')
    const widthPct = Number(node.attrs.widthPct) || 92
    const svg = buildChartSvg(chartType, title, labels, values, accent)
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-tooword-chart': 'true',
        'data-chart-type': chartType,
        'data-title': title,
        'data-labels': labels,
        'data-values': values,
        'data-accent': accent,
        'data-width': String(widthPct),
        class: 'tooword-chart-block',
        style: `width: ${widthPct}%; margin: 14px auto;`
      }),
      ['img', { src: dataUri, alt: title || '차트', style: 'width: 100%; height: auto; display: block;' }]
    ]
  },

  addCommands() {
    return {
      insertChartBlock:
        (attrs = {}) =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name, attrs }, { type: 'paragraph' }]),
      updateChartBlock:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs)
    }
  }
})

/** Apple Pages 수식 (Equation) 블록 */
export const EquationBlock = Node.create({
  name: 'equationBlock',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      formula: {
        default: 'E = mc²',
        parseHTML: (el) => el.getAttribute('data-formula') || el.textContent || 'E = mc²'
      }
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-tooword-equation]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const formula = String(node.attrs.formula || '')
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-tooword-equation': 'true',
        'data-formula': formula,
        class: 'tooword-equation-block'
      }),
      formula
    ]
  },

  addCommands() {
    return {
      insertEquationBlock:
        (formula: string) =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name, attrs: { formula } }, { type: 'paragraph' }])
    }
  }
})

/** Apple Pages 각주 (Footnote) 인라인 노드 */
export const FootnoteInline = Node.create({
  name: 'footnoteInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      note: {
        default: '각주 내용',
        parseHTML: (el) => el.getAttribute('data-note') || ''
      }
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-tooword-footnote]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const note = String(node.attrs.note || '')
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-tooword-footnote': 'true',
        'data-note': note,
        title: `각주: ${note}`,
        class: 'tooword-footnote-badge'
      }),
      `[각주: ${note.length > 18 ? `${note.slice(0, 18)}…` : note}]`
    ]
  },

  addCommands() {
    return {
      insertFootnote:
        (note: string) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { note } })
    }
  }
})
