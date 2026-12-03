import { Extension } from '@tiptap/core'

export type ParaBorderPosition = 'none' | 'top' | 'bottom' | 'left' | 'all'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    letterSpacing: {
      setLetterSpacing: (value: string) => ReturnType
      unsetLetterSpacing: () => ReturnType
    }
    paragraphStyle: {
      setLineHeight: (value: string | null) => ReturnType
      setSpaceBefore: (pt: number | null) => ReturnType
      setSpaceAfter: (pt: number | null) => ReturnType
      setFirstLineIndent: (pt: number | null) => ReturnType
      setLeftIndent: (pt: number | null) => ReturnType
      setRightIndent: (pt: number | null) => ReturnType
      setParagraphBg: (color: string | null) => ReturnType
      setParagraphBorder: (
        pos: ParaBorderPosition,
        color?: string | null,
        width?: number | null
      ) => ReturnType
      setDropCap: (enabled: boolean) => ReturnType
      setPageBreakBefore: (enabled: boolean) => ReturnType
      setKeepLinesTogether: (enabled: boolean) => ReturnType
      resetParagraphStyle: () => ReturnType
    }
  }
}

/** 자간 (문자 간격 / Letter Spacing) 확장 — Apple Pages 서체 자간 호환 */
export const LetterSpacing = Extension.create({
  name: 'letterSpacing',

  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          letterSpacing: {
            default: null,
            parseHTML: (element) => element.style.letterSpacing || null,
            renderHTML: (attributes) => {
              if (!attributes.letterSpacing) return {}
              return { style: `letter-spacing: ${attributes.letterSpacing}` }
            }
          }
        }
      }
    ]
  },

  addCommands() {
    return {
      setLetterSpacing:
        (value: string) =>
        ({ chain }) =>
          chain().setMark('textStyle', { letterSpacing: value }).run(),
      unsetLetterSpacing:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { letterSpacing: null }).removeEmptyTextStyle().run()
    }
  }
})

/** 문단 상세 서식 확장 — 행간, 문단 앞/뒤 간격, 들여쓰기, 문단 배경 및 테두리(규칙) */
export const ParagraphStyle = Extension.create({
  name: 'paragraphStyle',

  addOptions() {
    return {
      types: ['paragraph', 'heading']
    }
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (attrs) =>
              attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}
          },
          spaceBefore: {
            default: null,
            parseHTML: (el) => {
              const raw = el.style.marginTop
              if (!raw) return null
              const num = Number.parseFloat(raw)
              return Number.isFinite(num) ? Math.round(num * 10) / 10 : null
            },
            renderHTML: (attrs) =>
              typeof attrs.spaceBefore === 'number' && attrs.spaceBefore > 0
                ? { style: `margin-top: ${attrs.spaceBefore}pt` }
                : {}
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => {
              const raw = el.style.marginBottom
              if (!raw) return null
              const num = Number.parseFloat(raw)
              return Number.isFinite(num) ? Math.round(num * 10) / 10 : null
            },
            renderHTML: (attrs) =>
              typeof attrs.spaceAfter === 'number' && attrs.spaceAfter >= 0
                ? { style: `margin-bottom: ${attrs.spaceAfter}pt` }
                : {}
          },
          firstLineIndent: {
            default: null,
            parseHTML: (el) => {
              const raw = el.style.textIndent
              if (!raw) return null
              const num = Number.parseFloat(raw)
              return Number.isFinite(num) ? Math.round(num * 10) / 10 : null
            },
            renderHTML: (attrs) =>
              typeof attrs.firstLineIndent === 'number' && attrs.firstLineIndent !== 0
                ? { style: `text-indent: ${attrs.firstLineIndent}pt` }
                : {}
          },
          leftIndent: {
            default: null,
            parseHTML: (el) => {
              const raw = el.style.paddingLeft
              if (!raw) return null
              const num = Number.parseFloat(raw)
              return Number.isFinite(num) && num > 0 ? Math.round(num * 10) / 10 : null
            },
            renderHTML: (attrs) =>
              typeof attrs.leftIndent === 'number' && attrs.leftIndent > 0
                ? { style: `padding-left: ${attrs.leftIndent}pt` }
                : {}
          },
          rightIndent: {
            default: null,
            parseHTML: (el) => {
              const raw = el.style.paddingRight
              if (!raw) return null
              const num = Number.parseFloat(raw)
              return Number.isFinite(num) && num > 0 ? Math.round(num * 10) / 10 : null
            },
            renderHTML: (attrs) =>
              typeof attrs.rightIndent === 'number' && attrs.rightIndent > 0
                ? { style: `padding-right: ${attrs.rightIndent}pt` }
                : {}
          },
          paraBg: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-para-bg') || el.style.backgroundColor || null,
            renderHTML: (attrs) => {
              if (!attrs.paraBg) return {}
              return {
                'data-para-bg': attrs.paraBg,
                style: `background-color: ${attrs.paraBg}; padding: 5px 8px; border-radius: 4px`
              }
            }
          },
          paraBorderPos: {
            default: 'none',
            parseHTML: (el) => (el.getAttribute('data-para-border') as ParaBorderPosition) || 'none',
            renderHTML: (attrs) => {
              const pos = attrs.paraBorderPos as ParaBorderPosition
              if (!pos || pos === 'none') return {}
              const color = (attrs.paraBorderColor as string) || '#a8432f'
              const w = typeof attrs.paraBorderWidth === 'number' ? attrs.paraBorderWidth : 1.5
              const rule = `${w}px solid ${color}`
              let borderCss = ''
              if (pos === 'top') borderCss = `border-top: ${rule}; padding-top: 6px`
              else if (pos === 'bottom') borderCss = `border-bottom: ${rule}; padding-bottom: 6px`
              else if (pos === 'left') borderCss = `border-left: ${Math.max(2, w)}px solid ${color}; padding-left: 10px`
              else if (pos === 'all') borderCss = `border: ${rule}; padding: 7px 10px; border-radius: 4px`
              return {
                'data-para-border': pos,
                'data-para-border-color': color,
                'data-para-border-width': String(w),
                style: borderCss
              }
            }
          },
          paraBorderColor: {
            default: '#a8432f',
            parseHTML: (el) => el.getAttribute('data-para-border-color') || '#a8432f',
            renderHTML: () => ({})
          },
          paraBorderWidth: {
            default: 1.5,
            parseHTML: (el) => {
              const raw = el.getAttribute('data-para-border-width')
              const n = raw ? Number.parseFloat(raw) : 1.5
              return Number.isFinite(n) ? n : 1.5
            },
            renderHTML: () => ({})
          },
          dropCap: {
            default: false,
            parseHTML: (el) => el.getAttribute('data-drop-cap') === 'true',
            renderHTML: (attrs) => (attrs.dropCap ? { 'data-drop-cap': 'true' } : {})
          },
          pageBreakBefore: {
            default: false,
            parseHTML: (el) => el.getAttribute('data-break-before') === 'page',
            renderHTML: (attrs) =>
              attrs.pageBreakBefore
                ? { 'data-break-before': 'page', style: 'break-before: page; page-break-before: always' }
                : {}
          },
          keepLinesTogether: {
            default: false,
            parseHTML: (el) => el.getAttribute('data-keep-together') === 'true',
            renderHTML: (attrs) =>
              attrs.keepLinesTogether
                ? { 'data-keep-together': 'true', style: 'break-inside: avoid; page-break-inside: avoid' }
                : {}
          }
        }
      }
    ]
  },

  addCommands() {
    const updateAttr =
      (patch: Record<string, unknown>) =>
      ({ tr, state, dispatch }: { tr: any; state: any; dispatch?: any }) => {
        const { from, to } = state.selection
        let changed = false
        state.doc.nodesBetween(from, to, (node: any, pos: number) => {
          if (!this.options.types.includes(node.type.name)) return
          tr = tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            ...patch
          })
          changed = true
        })
        if (changed && dispatch) dispatch(tr)
        return changed
      }

    return {
      setLineHeight: (value) => updateAttr({ lineHeight: value }),
      setSpaceBefore: (pt) => updateAttr({ spaceBefore: pt }),
      setSpaceAfter: (pt) => updateAttr({ spaceAfter: pt }),
      setFirstLineIndent: (pt) => updateAttr({ firstLineIndent: pt }),
      setLeftIndent: (pt) => updateAttr({ leftIndent: pt }),
      setRightIndent: (pt) => updateAttr({ rightIndent: pt }),
      setParagraphBg: (color) => updateAttr({ paraBg: color }),
      setParagraphBorder: (pos, color, width) => {
        const patch: Record<string, unknown> = { paraBorderPos: pos }
        if (color !== undefined && color !== null) patch.paraBorderColor = color
        if (width !== undefined && width !== null) patch.paraBorderWidth = width
        return updateAttr(patch)
      },
      setDropCap: (enabled) => updateAttr({ dropCap: enabled }),
      setPageBreakBefore: (enabled) => updateAttr({ pageBreakBefore: enabled }),
      setKeepLinesTogether: (enabled) => updateAttr({ keepLinesTogether: enabled }),
      resetParagraphStyle: () =>
        updateAttr({
          lineHeight: null,
          spaceBefore: null,
          spaceAfter: null,
          firstLineIndent: null,
          leftIndent: null,
          rightIndent: null,
          paraBg: null,
          paraBorderPos: 'none',
          dropCap: false,
          pageBreakBefore: false,
          keepLinesTogether: false
        })
    }
  }
})
