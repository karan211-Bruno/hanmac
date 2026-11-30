import { Mark, mergeAttributes } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    furigana: {
      setFurigana: (ruby: string) => ReturnType
      unsetFurigana: () => ReturnType
    }
  }
}

export const Furigana = Mark.create({
  name: 'furigana',
  inclusive: false,

  addAttributes() {
    return {
      ruby: {
        default: null,
        parseHTML: (element) =>
          (element as HTMLElement).getAttribute('data-ruby') ||
          (element as HTMLElement).getAttribute('data-reading') ||
          null,
        renderHTML: (attributes) => {
          if (!attributes.ruby) return {}
          return { 'data-ruby': String(attributes.ruby) }
        }
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-ruby]'
      },
      {
        tag: 'ruby[data-ruby]'
      }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'hanmac-ruby' }), 0]
  },

  addCommands() {
    return {
      setFurigana:
        (ruby: string) =>
        ({ commands }) => {
          const trimmed = ruby.trim()
          if (!trimmed) return commands.unsetMark(this.name)
          return commands.setMark(this.name, { ruby: trimmed })
        },
      unsetFurigana:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name)
    }
  }
})
