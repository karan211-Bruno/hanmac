import Table from '@tiptap/extension-table'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'

export type TableThemeKey = 'default' | 'classic' | 'sepia' | 'navy' | 'forest' | 'minimal'
export type TableBorderPreset = 'all' | 'horizontal' | 'outer' | 'none'
export type TableWidthPreset = '100%' | '85%' | '70%' | 'auto'
export type TableAlignPreset = 'left' | 'center' | 'right'
export type CellVAlign = 'top' | 'middle' | 'bottom'
export type CellBorderStyle = 'solid' | 'dashed' | 'dotted' | 'double' | 'none'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tablePro: {
      setTableStyleAttr: (patch: {
        tableTheme?: TableThemeKey
        zebra?: boolean
        borderPreset?: TableBorderPreset
        tableWidth?: TableWidthPreset
        tableAlign?: TableAlignPreset
        cellPadding?: number
      }) => ReturnType
      distributeTableColumns: () => ReturnType
      setActiveColumnWidth: (px: number | null) => ReturnType
    }
  }
}

/** Apple Pages 스타일 고급 표 확장 (스타일 프리셋 · 교차 행 색상 · 격자선 · 너비/정렬 · 열 균등 배분) */
export const TablePro = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      tableTheme: {
        default: 'default' as TableThemeKey,
        parseHTML: (el) => (el.getAttribute('data-table-theme') as TableThemeKey) || 'default',
        renderHTML: (attrs) => ({ 'data-table-theme': attrs.tableTheme || 'default' })
      },
      zebra: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-zebra') === 'true',
        renderHTML: (attrs) => (attrs.zebra ? { 'data-zebra': 'true' } : {})
      },
      borderPreset: {
        default: 'all' as TableBorderPreset,
        parseHTML: (el) => (el.getAttribute('data-border-preset') as TableBorderPreset) || 'all',
        renderHTML: (attrs) => ({ 'data-border-preset': attrs.borderPreset || 'all' })
      },
      tableWidth: {
        default: '100%' as TableWidthPreset,
        parseHTML: (el) => (el.getAttribute('data-table-width') as TableWidthPreset) || '100%',
        renderHTML: (attrs) => {
          const w = (attrs.tableWidth as TableWidthPreset) || '100%'
          return {
            'data-table-width': w,
            style: w === 'auto' ? 'width: auto' : `width: ${w}`
          }
        }
      },
      tableAlign: {
        default: 'center' as TableAlignPreset,
        parseHTML: (el) => (el.getAttribute('data-table-align') as TableAlignPreset) || 'center',
        renderHTML: (attrs) => {
          const a = (attrs.tableAlign as TableAlignPreset) || 'center'
          const marginCss =
            a === 'left'
              ? 'margin-left: 0; margin-right: auto'
              : a === 'right'
                ? 'margin-left: auto; margin-right: 0'
                : 'margin-left: auto; margin-right: auto'
          return {
            'data-table-align': a,
            style: marginCss
          }
        }
      },
      cellPadding: {
        default: 8,
        parseHTML: (el) => {
          const raw = el.getAttribute('data-cell-padding')
          const n = raw ? Number.parseInt(raw, 10) : 8
          return Number.isFinite(n) && n >= 2 && n <= 24 ? n : 8
        },
        renderHTML: (attrs) => {
          const p = typeof attrs.cellPadding === 'number' ? attrs.cellPadding : 8
          return {
            'data-cell-padding': String(p),
            style: `--cell-pad: ${p}px`
          }
        }
      }
    }
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setTableStyleAttr:
        (patch) =>
        ({ state, tr, dispatch }) => {
          const { $from } = state.selection
          for (let d = $from.depth; d > 0; d -= 1) {
            const node = $from.node(d)
            if (node.type.name === 'table') {
              const pos = $from.before(d)
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch })
              if (dispatch) dispatch(tr)
              return true
            }
          }
          return false
        },
      distributeTableColumns:
        () =>
        ({ state, tr, dispatch }) => {
          const { $from } = state.selection
          for (let d = $from.depth; d > 0; d -= 1) {
            const tableNode = $from.node(d)
            if (tableNode.type.name === 'table') {
              const tablePos = $from.before(d)
              // 모든 셀의 개별 colwidth를 초기화하여 균등 분배
              tableNode.descendants((child, relPos) => {
                if (child.type.name === 'tableCell' || child.type.name === 'tableHeader') {
                  if (child.attrs.colwidth) {
                    tr.setNodeMarkup(tablePos + 1 + relPos, undefined, {
                      ...child.attrs,
                      colwidth: null
                    })
                  }
                }
              })
              if (dispatch) dispatch(tr)
              return true
            }
          }
          return false
        },
      setActiveColumnWidth:
        (px) =>
        ({ state, tr, dispatch }) => {
          const { $from } = state.selection
          let tableDepth = -1
          let cellDepth = -1
          for (let d = $from.depth; d > 0; d -= 1) {
            const name = $from.node(d).type.name
            if (cellDepth === -1 && (name === 'tableCell' || name === 'tableHeader')) {
              cellDepth = d
            }
            if (name === 'table') {
              tableDepth = d
              break
            }
          }
          if (tableDepth === -1 || cellDepth === -1) return false

          const rowNode = $from.node(cellDepth - 1)
          const cellIndex = $from.index(cellDepth - 1)
          let targetCol = 0
          for (let i = 0; i < cellIndex; i += 1) {
            targetCol += Number(rowNode.child(i).attrs.colspan) || 1
          }

          const tableNode = $from.node(tableDepth)
          const tablePos = $from.before(tableDepth)
          let rowOffset = tablePos + 1
          for (let r = 0; r < tableNode.childCount; r += 1) {
            const row = tableNode.child(r)
            let colCursor = 0
            let cellOffset = rowOffset + 1
            for (let c = 0; c < row.childCount; c += 1) {
              const cell = row.child(c)
              const colspan = Number(cell.attrs.colspan) || 1
              if (targetCol >= colCursor && targetCol < colCursor + colspan) {
                const nextWidth =
                  px === null
                    ? null
                    : Array.from({ length: colspan }, () => Math.max(40, Math.round(px)))
                tr.setNodeMarkup(cellOffset, undefined, {
                  ...cell.attrs,
                  colwidth: nextWidth
                })
              }
              colCursor += colspan
              cellOffset += cell.nodeSize
            }
            rowOffset += row.nodeSize
          }
          if (dispatch) dispatch(tr)
          return true
        }
    }
  }
})

function cellCustomAttributes() {
  return {
    backgroundColor: {
      default: null,
      parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
      renderHTML: (attrs: Record<string, unknown>) =>
        attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {}
    },
    verticalAlign: {
      default: null,
      parseHTML: (el: HTMLElement) => el.style.verticalAlign || null,
      renderHTML: (attrs: Record<string, unknown>) =>
        attrs.verticalAlign ? { style: `vertical-align: ${attrs.verticalAlign}` } : {}
    },
    borderColor: {
      default: null,
      parseHTML: (el: HTMLElement) => el.getAttribute('data-border-color') || null,
      renderHTML: (attrs: Record<string, unknown>) => {
        const bStyle = attrs.borderStyle as CellBorderStyle | null
        const bColor = attrs.borderColor as string | null
        const bWidth = typeof attrs.borderWidth === 'number' ? attrs.borderWidth : null
        if (!bStyle && !bColor && bWidth === null) return {}
        if (bStyle === 'none') {
          return {
            'data-border-style': 'none',
            style: 'border: none'
          }
        }
        const styleVal = bStyle || 'solid'
        const widthVal = bWidth ?? 1
        const colorVal = bColor || '#b7afa1'
        return {
          'data-border-style': styleVal,
          'data-border-width': String(widthVal),
          'data-border-color': colorVal,
          style: `border: ${widthVal}px ${styleVal} ${colorVal}`
        }
      }
    },
    borderWidth: {
      default: null,
      parseHTML: (el: HTMLElement) => {
        const raw = el.getAttribute('data-border-width')
        const n = raw ? Number.parseFloat(raw) : NaN
        return Number.isFinite(n) ? n : null
      },
      renderHTML: () => ({})
    },
    borderStyle: {
      default: null,
      parseHTML: (el: HTMLElement) => el.getAttribute('data-border-style') || null,
      renderHTML: () => ({})
    },
    cellPadding: {
      default: null,
      parseHTML: (el: HTMLElement) => {
        const raw = el.getAttribute('data-cell-pad')
        const n = raw ? Number.parseInt(raw, 10) : NaN
        return Number.isFinite(n) ? n : null
      },
      renderHTML: (attrs: Record<string, unknown>) =>
        typeof attrs.cellPadding === 'number'
          ? {
              'data-cell-pad': String(attrs.cellPadding),
              style: `padding: ${attrs.cellPadding}px`
            }
          : {}
    }
  }
}

export const TableCellPro = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...cellCustomAttributes()
    }
  }
})

export const TableHeaderPro = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...cellCustomAttributes()
    }
  }
})
