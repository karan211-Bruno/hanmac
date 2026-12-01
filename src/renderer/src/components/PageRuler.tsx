import { getPaperDimensionsPx, mmToPx, type PageSetupConfig } from '../../../shared/pageSetup'

interface Props {
  setup: PageSetupConfig
  zoom: number
}

/** Apple Pages 스타일 상단 센티미터(cm) 눈금자 — 본문 용지 너비·여백과 정확히 정렬 */
export function PageRuler({ setup, zoom }: Props) {
  const { widthPx, widthMm } = getPaperDimensionsPx(setup)
  const leftPx = mmToPx(setup.marginLeft)
  const rightPx = mmToPx(setup.marginRight)
  const totalCm = Math.floor(widthMm / 10)
  const cmPx = mmToPx(10)

  const ticks: Array<{ x: number; cm?: number; major: boolean }> = []
  const totalHalfCm = Math.floor(widthMm / 5)
  for (let i = 0; i <= totalHalfCm; i += 1) {
    const mm = i * 5
    const x = mmToPx(mm)
    if (x > widthPx) break
    const isCm = mm % 10 === 0
    ticks.push({
      x,
      cm: isCm ? mm / 10 : undefined,
      major: isCm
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
        display: 'flex',
        justifyContent: 'center',
        backgroundColor: '#f3efe6',
        borderBottom: '1px solid #dfd8ca',
        userSelect: 'none'
      }}
    >
      <div
        style={{
          zoom,
          position: 'relative',
          width: `${widthPx}px`,
          height: '24px',
          backgroundColor: '#fcfaf4',
          borderLeft: '1px solid #d5cebf',
          borderRight: '1px solid #d5cebf',
          overflow: 'hidden',
          flexShrink: 0
        }}
      >
        {/* 왼쪽·오른쪽 문서 여백 음영 영역 */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: `${leftPx}px`,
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
            width: `${rightPx}px`,
            backgroundColor: 'rgba(130, 118, 98, 0.13)',
            borderLeft: '1.5px solid #a8432f'
          }}
        />

        {/* cm 숫자 + 5mm 눈금 */}
        {ticks.map((t, idx) => (
          <div key={idx}>
            {t.major && t.cm !== undefined && t.cm > 0 && t.cm < totalCm && cmPx >= 24 && (
              <span
                style={{
                  position: 'absolute',
                  top: '2px',
                  left: `${t.x - 9}px`,
                  width: '18px',
                  textAlign: 'center',
                  fontSize: '9px',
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
                height: t.major ? '7px' : '4px',
                width: '1px',
                backgroundColor: t.major ? '#8b8273' : '#b7afa1'
              }}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
