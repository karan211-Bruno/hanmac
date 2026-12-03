export type PaperSizeKey = 'A4' | 'Letter' | 'B5' | 'A5' | 'Legal'
export type PaperOrientation = 'portrait' | 'landscape'
export type EditViewMode = 'paged' | 'continuous'
export type ColumnRuleStyle = 'none' | 'solid' | 'dashed' | 'dotted'

export interface PageSetupConfig {
  paperSize: PaperSizeKey
  orientation: PaperOrientation
  /** mm 단위 */
  marginTop: number
  marginBottom: number
  marginLeft: number
  marginRight: number
  headerText: string
  footerText: string
  showPageNumbers: boolean
  viewMode: EditViewMode
  showRuler: boolean
  showThumbnails: boolean
  /** 문서 전체 다단 설정 (Apple Pages 레이아웃 > 단) */
  columns: 1 | 2 | 3 | 4
  columnGapMm: number
  columnRule: ColumnRuleStyle
  columnRuleColor: string
  /** Apple Pages 문서 > 섹션 배경색 */
  pageBgColor: string
}

export const DEFAULT_PAGE_SETUP: PageSetupConfig = {
  paperSize: 'A4',
  orientation: 'portrait',
  marginTop: 22,
  marginBottom: 22,
  marginLeft: 24,
  marginRight: 24,
  headerText: '',
  footerText: '',
  showPageNumbers: true,
  viewMode: 'paged',
  showRuler: true,
  showThumbnails: false,
  columns: 1,
  columnGapMm: 8,
  columnRule: 'none',
  columnRuleColor: '#d5cebf',
  pageBgColor: '#fffdf8'
}

export const PAPER_MM: Record<PaperSizeKey, { label: string; widthMm: number; heightMm: number }> = {
  A4: { label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  Letter: { label: 'US Letter (216 × 279 mm)', widthMm: 215.9, heightMm: 279.4 },
  B5: { label: 'B5 (176 × 250 mm)', widthMm: 176, heightMm: 250 },
  A5: { label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210 },
  Legal: { label: 'US Legal (216 × 356 mm)', widthMm: 215.9, heightMm: 355.6 }
}

const MM_TO_PX = 96 / 25.4 // 3.779527559 px per mm

export function mmToPx(mm: number): number {
  return Math.round(mm * MM_TO_PX)
}

export function getPaperDimensionsPx(setup: PageSetupConfig): {
  widthPx: number
  heightPx: number
  widthMm: number
  heightMm: number
} {
  const base = PAPER_MM[setup.paperSize] ?? PAPER_MM.A4
  const widthMm = setup.orientation === 'landscape' ? base.heightMm : base.widthMm
  const heightMm = setup.orientation === 'landscape' ? base.widthMm : base.heightMm
  return {
    widthMm,
    heightMm,
    widthPx: mmToPx(widthMm),
    heightPx: mmToPx(heightMm)
  }
}
