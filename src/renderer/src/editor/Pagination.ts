import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import {
  DEFAULT_PAGE_SETUP,
  getPaperDimensionsPx,
  mmToPx,
  type PageSetupConfig
} from '../../../shared/pageSetup'

export interface PaginationOptions {
  getPageSetup: () => PageSetupConfig
  onPageCountChange?: (pages: number, pageTopOffsets: number[]) => void
}

interface PageBreakSpec {
  pos: number
  remainingBodyPx: number
  pageNumber: number
}

interface PaginationState {
  signature: string
  setupTick: number
  decorations: DecorationSet
}

export const paginationPluginKey = new PluginKey<PaginationState>('toowordPagination')
export const PAGE_GAP_PX = 28

function createBreakWidget(
  spec: PageBreakSpec,
  totalPages: number,
  setup: PageSetupConfig
): HTMLElement {
  const marginTopPx = mmToPx(setup.marginTop)
  const marginBottomPx = mmToPx(setup.marginBottom)

  const root = document.createElement('div')
  root.className = 'pm-page-break-widget'
  root.contentEditable = 'false'
  root.setAttribute('data-page-break-widget', String(spec.pageNumber))

  // 1. Remaining blank body space on current page
  if (spec.remainingBodyPx > 0) {
    const filler = document.createElement('div')
    filler.className = 'pm-pb-filler'
    filler.style.height = `${Math.round(spec.remainingBodyPx)}px`
    root.appendChild(filler)
  }

  // 2. Bottom margin of current page (footer + page number)
  const footerArea = document.createElement('div')
  footerArea.className = 'pm-pb-footer-margin'
  footerArea.style.height = `${marginBottomPx}px`
  if (setup.footerText.trim() || setup.showPageNumbers) {
    const footerRow = document.createElement('div')
    footerRow.className = 'pm-pb-footer-row'

    const leftSpan = document.createElement('span')
    leftSpan.className = 'pm-pb-footer-text'
    leftSpan.textContent = setup.footerText.trim()
    footerRow.appendChild(leftSpan)

    if (setup.showPageNumbers) {
      const numSpan = document.createElement('span')
      numSpan.className = 'pm-pb-page-num'
      numSpan.textContent = `${spec.pageNumber} / ${totalPages}`
      footerRow.appendChild(numSpan)
    }
    footerArea.appendChild(footerRow)
  }
  root.appendChild(footerArea)

  // 3. Desk gap physically separating Page N and Page N+1
  const gap = document.createElement('div')
  gap.className = 'pm-pb-desk-gap'
  gap.style.height = `${PAGE_GAP_PX}px`
  root.appendChild(gap)

  // 4. Top margin of next page (optional running header)
  const headerArea = document.createElement('div')
  headerArea.className = 'pm-pb-header-margin'
  headerArea.style.height = `${marginTopPx}px`
  if (setup.headerText.trim()) {
    const headerRow = document.createElement('div')
    headerRow.className = 'pm-pb-header-row'
    headerRow.textContent = setup.headerText.trim()
    headerArea.appendChild(headerRow)
  }
  root.appendChild(headerArea)

  return root
}

function createTrailingSpacerWidget(remainingBodyPx: number, totalPages: number): HTMLElement {
  const root = document.createElement('div')
  root.className = 'pm-page-tail-widget'
  root.contentEditable = 'false'
  root.setAttribute('data-page-tail-widget', String(totalPages))
  if (remainingBodyPx > 0) {
    root.style.height = `${Math.round(remainingBodyPx)}px`
  }
  return root
}

export const Pagination = Extension.create<PaginationOptions>({
  name: 'toowordPagination',

  addOptions() {
    return {
      getPageSetup: () => DEFAULT_PAGE_SETUP,
      onPageCountChange: undefined
    }
  },

  addProseMirrorPlugins() {
    const getPageSetup = this.options.getPageSetup
    const onPageCountChange = this.options.onPageCountChange

    return [
      new Plugin<PaginationState>({
        key: paginationPluginKey,
        state: {
          init: () => ({ signature: '', setupTick: 0, decorations: DecorationSet.empty }),
          apply(tr, prev) {
            const meta = tr.getMeta(paginationPluginKey) as Partial<PaginationState> | undefined
            if (meta?.decorations !== undefined && meta.signature !== undefined) {
              return {
                signature: meta.signature,
                setupTick: prev.setupTick,
                decorations: meta.decorations
              }
            }
            const bump = tr.getMeta('toowordPageSetupChanged') ? 1 : 0
            if (tr.docChanged || bump) {
              return {
                signature: prev.signature,
                setupTick: prev.setupTick + bump,
                decorations: tr.docChanged
                  ? prev.decorations.map(tr.mapping, tr.doc)
                  : prev.decorations
              }
            }
            return prev
          }
        },
        props: {
          decorations(state) {
            return paginationPluginKey.getState(state)?.decorations ?? DecorationSet.empty
          }
        },
        view(editorView: EditorView) {
          let rafId = 0
          let destroyed = false
          let lastReportedKey = ''

          const recalc = (): void => {
            if (destroyed) return
            const setup = getPageSetup()

            if (setup.viewMode !== 'paged') {
              const prev = paginationPluginKey.getState(editorView.state)
              if (prev && prev.signature !== 'continuous') {
                const tr = editorView.state.tr.setMeta(paginationPluginKey, {
                  signature: 'continuous',
                  decorations: DecorationSet.empty
                })
                tr.setMeta('addToHistory', false)
                editorView.dispatch(tr)
              }
              if (lastReportedKey !== '1:0') {
                lastReportedKey = '1:0'
                onPageCountChange?.(1, [0])
              }
              return
            }

            const { heightPx } = getPaperDimensionsPx(setup)
            const marginTopPx = mmToPx(setup.marginTop)
            const marginBottomPx = mmToPx(setup.marginBottom)
            const contentHeightPx = Math.max(180, heightPx - marginTopPx - marginBottomPx)

            const cols = Math.max(1, Number(setup.columns) || 1)
            const effectiveContentHeight = contentHeightPx * cols
            const breaks: PageBreakSpec[] = []
            const pageTopOffsets: number[] = [0]
            let currentPage = 1
            let usedHeight = 0
            let prevMarginBottom = 0

            editorView.state.doc.forEach((node, offset) => {
              const dom = editorView.nodeDOM(offset)
              if (!(dom instanceof HTMLElement)) return

              const isManualBreak =
                node.type.name === 'horizontalRule' &&
                (dom.classList.contains('page-break') || dom.hasAttribute('data-page-break'))

              if (isManualBreak) {
                const remaining = Math.max(0, Math.round((effectiveContentHeight - usedHeight) / cols))
                breaks.push({
                  pos: offset + node.nodeSize,
                  remainingBodyPx: remaining,
                  pageNumber: currentPage
                })
                pageTopOffsets.push(currentPage * (heightPx + PAGE_GAP_PX))
                currentPage += 1
                usedHeight = 0
                prevMarginBottom = 0
                return
              }

              const style = window.getComputedStyle(dom)
              const mt = Number.parseFloat(style.marginTop) || 0
              const mb = Number.parseFloat(style.marginBottom) || 0
              const height = dom.offsetHeight
              if (height <= 0 && mt <= 0 && mb <= 0) return

              // CSS adjacent vertical margins collapse
              const effectiveTop = usedHeight === 0 ? mt : Math.max(0, mt - prevMarginBottom)
              const projectedHeight = usedHeight + effectiveTop + height

              if (usedHeight > 0 && projectedHeight > effectiveContentHeight) {
                const remaining = Math.max(0, Math.round((effectiveContentHeight - usedHeight) / cols))
                breaks.push({
                  pos: offset,
                  remainingBodyPx: remaining,
                  pageNumber: currentPage
                })
                pageTopOffsets.push(currentPage * (heightPx + PAGE_GAP_PX))
                currentPage += 1
                usedHeight = mt + height + mb
                prevMarginBottom = mb
              } else {
                usedHeight = projectedHeight + mb
                prevMarginBottom = mb
              }
            })

            const totalPages = Math.max(1, currentPage)
            const trailingRemaining = Math.max(
              0,
              Math.round((effectiveContentHeight - usedHeight) / cols)
            )

            const signature = [
              setup.paperSize,
              setup.orientation,
              setup.marginTop,
              setup.marginBottom,
              setup.marginLeft,
              setup.marginRight,
              setup.columns,
              setup.columnGapMm,
              setup.columnRule,
              setup.headerText,
              setup.footerText,
              setup.showPageNumbers ? '1' : '0',
              totalPages,
              Math.round(trailingRemaining),
              ...breaks.map((b) => `${b.pos}:${Math.round(b.remainingBodyPx)}:${b.pageNumber}`)
            ].join('|')

            const prev = paginationPluginKey.getState(editorView.state)
            if (!prev || prev.signature !== signature) {
              const decos: Decoration[] = breaks.map((spec) =>
                Decoration.widget(
                  spec.pos,
                  () => createBreakWidget(spec, totalPages, setup),
                  {
                    side: -1,
                    ignoreSelection: true,
                    key: `pb-${spec.pageNumber}-${spec.pos}-${Math.round(spec.remainingBodyPx)}`
                  }
                )
              )

              decos.push(
                Decoration.widget(
                  editorView.state.doc.content.size,
                  () => createTrailingSpacerWidget(trailingRemaining, totalPages),
                  {
                    side: 1,
                    ignoreSelection: true,
                    key: `tail-${totalPages}-${Math.round(trailingRemaining)}`
                  }
                )
              )

              const tr = editorView.state.tr.setMeta(paginationPluginKey, {
                signature,
                decorations: DecorationSet.create(editorView.state.doc, decos)
              })
              tr.setMeta('addToHistory', false)
              editorView.dispatch(tr)
            }

            const reportKey = `${totalPages}:${pageTopOffsets.join(',')}`
            if (lastReportedKey !== reportKey) {
              lastReportedKey = reportKey
              onPageCountChange?.(totalPages, pageTopOffsets)
            }
          }

          const scheduleRecalc = (): void => {
            if (destroyed) return
            if (rafId) cancelAnimationFrame(rafId)
            rafId = requestAnimationFrame(() => {
              rafId = 0
              recalc()
            })
          }

          const resizeObserver = new ResizeObserver(() => scheduleRecalc())
          resizeObserver.observe(editorView.dom)

          scheduleRecalc()
          const timer = window.setTimeout(scheduleRecalc, 240)

          return {
            update(view, prevState) {
              const prevTick = paginationPluginKey.getState(prevState)?.setupTick ?? 0
              const currTick = paginationPluginKey.getState(view.state)?.setupTick ?? 0
              if (!view.state.doc.eq(prevState.doc) || prevTick !== currTick) {
                scheduleRecalc()
              }
            },
            destroy() {
              destroyed = true
              if (rafId) cancelAnimationFrame(rafId)
              window.clearTimeout(timer)
              resizeObserver.disconnect()
            }
          }
        }
      })
    ]
  }
})
