import { getPaperDimensionsPx, mmToPx, type PageSetupConfig } from '../../../shared/pageSetup'

interface Props {
  setup: PageSetupConfig
  zoom: number
}

/**
 * Apple Pages 스타일 상단 센티미터(cm) 눈금자
 * - 확대/축소(zoom) 시 가로는 용지 너비·여백에 맞춰 정확히 스케일링되지만
 *   세로 높이(24px)와 글자 크기·눈금 높이는 항상 일정하게 유지됨.
 */
export function PageRuler({ setup, zoom }: Props) {
  const { widthPx, widthMm } = getPaperDimensionsPx(setup)
  const scaledWidth = widthPx * zoom
  const scaledLeft = mmToPx(setup.marginLeft) * zoom
  const scaledRight = mmToPx(setup.marginRight) * zoom
  const totalCm = Math.floor(widthMm / 10)
  const scaledCmPx = mmToPx(10) * zoom

  // 확대 비율에 따라 눈금 밀도와 숫자 간격을 Apple Pages처럼 자동 조정
  const stepMm = scaledCmPx >= 56 ? 2.5 : 5
  const labelEveryCm = scaledCmPx < 16 ? 5 : scaledCmPx < 24 ? 2 : 1

  const ticks: Array<{ x: number; cm?: number; kind: 'cm' | 'half' | 'quarter' }> = []
  const count = Math.floor(widthMm / stepMm)
  for (let i = 0; i <= count; i += 1) {
    const mm = i * stepMm
    const x = mmToPx(mm) * zoom
    if (x > scaledWidth + 0.5) break
    const mod10 = Math.abs(mm % 10)
    const mod5 = Math.abs(mm % 5)
    const isCm = mod10 < 0.01 || Math.abs(mod10 - 10) < 0.01
    const isHalf = !isCm && (mod5 < 0.01 || Math.abs(mod5 - 5) < 0.01)
    ticks.push({
      x,
      cm: isCm ? Math.round(mm / 10) : undefined,
      kind: isCm ? 'cm' : isHalf ? 'half' : 'quarter'
    })
  }

  return (
    <div
      className="pages-ruler-bar"
      aria-hidden="true"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 15,
        margin: '0 -32px',
        padding: '0 32px',
        minWidth: `calc(${scaledWidth}px + 64px)`,
        backgroundColor: '#f3efe6',
        borderBottom: '1px solid #dfd8ca',
        userSelect: 'none',
        boxSizing: 'border-box'
      }}
    >
      <div
        style={{
          position: 'relative',
          width: `${scaledWidth}px`,
          height: '24px',
          margin: '0 auto',
          backgroundColor: '#fcfaf4',
          borderLeft: '1px solid #d5cebf',
          borderRight: '1px solid #d5cebf',
          overflow: 'hidden',
          boxSizing: 'border-box'
        }}
      >
        {/* 왼쪽·오른쪽 문서 여백 음영 영역 */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: `${scaledLeft}px`,
            backgroundColor: 'rgba(130, 118, 98, 0.13)',
            borderRight: '1.5px solid #a8432f'
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            right: 0,
            width: `${scaledRight}px`,
            backgroundColor: 'rgba(130, 118, 98, 0.13)',
            borderLeft: '1.5px solid #a8432f'
          }}
        />

        {/* cm 숫자 + 눈금 (세로 크기 고정, 가로 위치만 zoom 연동) */}
        {ticks.map((t, idx) => (
          <div key={idx}>
            {t.kind === 'cm' &&
              t.cm !== undefined &&
              t.cm > 0 &&
              t.cm < totalCm &&
              t.cm % labelEveryCm === 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '2px',
                    left: `${t.x - 10}px`,
                    width: '20px',
                    textAlign: 'center',
                    fontSize: '9.5px',
                    lineHeight: '11px',
                    color: '#6b6356',
                    fontVariantNumeric: 'tabular-nums'
                  }}
                >
                  {t.cm}
                </span>
              )}
            <div
              style={{
                position: 'absolute',
                left: `${t.x}px`,
                bottom: 0,
                height: t.kind === 'cm' ? '7px' : t.kind === 'half' ? '4.5px' : '3px',
                width: '1px',
                backgroundColor:
                  t.kind === 'cm' ? '#8b8273' : t.kind === 'half' ? '#b7afa1' : '#cbc3b6'
              }}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
