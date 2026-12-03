import { mergeAttributes, Node } from '@tiptap/core'
import type { ColumnRuleStyle } from '../../../shared/pageSetup'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    columnBreak: {
      insertColumnBreak: () => ReturnType
    }
    columnSection: {
      insertColumnSection: (attrs?: {
        cols?: number
        gapMm?: number
        rule?: ColumnRuleStyle
        ruleColor?: string
      }) => ReturnType
      updateColumnSection: (attrs: {
        cols?: number
        gapMm?: number
        rule?: ColumnRuleStyle
        ruleColor?: string
      }) => ReturnType
      unwrapColumnSection: () => ReturnType
    }
  }
}

/** 단 나누기 (Column Break — 다단 편집 시 다음 단으로 강제 이동) */
export const ColumnBreak = Node.create({
  name: 'columnBreak',
  group: 'block',
  atom: true,
  selectable: true,

  parseHTML() {
    return [{ tag: 'div[data-column-break]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-column-break': 'true',
        class: 'tooword-column-break',
        contenteditable: 'false'
      }),
      ['span', { class: 'tooword-column-break-label' }, '단 나누기 (다음 단으로)']
    ]
  },

  addCommands() {
    return {
      insertColumnBreak:
        () =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name }, { type: 'paragraph' }])
    }
  }
})

/** 다단 구역 (Apple Pages 레이아웃 나누기 + 2·3·4단 구역) */
export const ColumnSection = Node.create({
  name: 'columnSection',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      cols: {
        default: 2,
        parseHTML: (el) => {
          const n = Number.parseInt(el.getAttribute('data-cols') || '2', 10)
          return n >= 2 && n <= 4 ? n : 2
        },
        renderHTML: (attrs) => ({ 'data-cols': String(attrs.cols || 2) })
      },
      gapMm: {
        default: 8,
        parseHTML: (el) => {
          const n = Number.parseFloat(el.getAttribute('data-gap-mm') || '8')
          return Number.isFinite(n) && n >= 2 && n <= 30 ? n : 8
        },
        renderHTML: (attrs) => ({ 'data-gap-mm': String(attrs.gapMm ?? 8) })
      },
      rule: {
        default: 'solid' as ColumnRuleStyle,
        parseHTML: (el) => (el.getAttribute('data-rule') as ColumnRuleStyle) || 'none',
        renderHTML: (attrs) => ({ 'data-rule': attrs.rule || 'none' })
      },
      ruleColor: {
        default: '#d5cebf',
        parseHTML: (el) => el.getAttribute('data-rule-color') || '#d5cebf',
        renderHTML: (attrs) => ({ 'data-rule-color': attrs.ruleColor || '#d5cebf' })
      }
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-columns-section]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const cols = Number(node.attrs.cols) || 2
    const gapMm = Number(node.attrs.gapMm) || 8
    const rule = (node.attrs.rule as ColumnRuleStyle) || 'none'
    const ruleColor = (node.attrs.ruleColor as string) || '#d5cebf'
    const ruleCss = rule === 'none' ? 'none' : `1px ${rule} ${ruleColor}`
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-columns-section': 'true',
        class: 'tooword-columns-section',
        style: `column-count: ${cols}; column-gap: ${gapMm}mm; column-rule: ${ruleCss};`
      }),
      0
    ]
  },

  addCommands() {
    return {
      insertColumnSection:
        (attrs = {}) =>
        ({ state, chain }) => {
          const cols = attrs.cols ?? 2
          const gapMm = attrs.gapMm ?? 8
          const rule = attrs.rule ?? 'solid'
          const ruleColor = attrs.ruleColor ?? '#d5cebf'
          const { empty } = state.selection
          if (!empty) {
            return chain()
              .focus()
              .wrapIn(this.name, { cols, gapMm, rule, ruleColor })
              .run()
          }
          return chain()
            .focus()
            .insertContent({
              type: this.name,
              attrs: { cols, gapMm, rule, ruleColor },
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: '첫 번째 단 내용을 입력하세요.' }]
                },
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: '두 번째 단으로 자연스럽게 이어집니다.' }]
                }
              ]
            })
            .run()
        },
      updateColumnSection:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs),
      unwrapColumnSection:
        () =>
        ({ commands }) =>
          commands.lift(this.name)
    }
  }
})
