import { Extension } from '@tiptap/core'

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

/** 문단 상세 서식 확장 — 행간, 문단 앞/뒤 간격, 첫 줄 들여쓰기, 좌/우 여백 */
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
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {})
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
      resetParagraphStyle: () =>
        updateAttr({
          lineHeight: null,
          spaceBefore: null,
          spaceAfter: null,
          firstLineIndent: null,
          leftIndent: null,
          rightIndent: null
        })
    }
  }
})
