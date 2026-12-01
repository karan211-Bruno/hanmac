export interface FontOption {
  family: string
  label: string
  group: 'korean' | 'cjk-latin' | 'system'
}

export const CURATED_FONTS: FontOption[] = [
  // 한국어 · 본문 추천 서체
  { family: 'Apple SD Gothic Neo', label: 'Apple SD 산돌고딕 Neo', group: 'korean' },
  { family: 'AppleMyungjo', label: '애플명조 (AppleMyungjo)', group: 'korean' },
  { family: '함초롬바탕', label: '함초롬바탕', group: 'korean' },
  { family: '함초롬돋움', label: '함초롬돋움', group: 'korean' },
  { family: 'Nanum Myeongjo', label: '나눔명조 (Nanum Myeongjo)', group: 'korean' },
  { family: 'Nanum Gothic', label: '나눔고딕 (Nanum Gothic)', group: 'korean' },
  { family: 'Nanum Brush Script', label: '나눔손글씨 붓', group: 'korean' },
  { family: 'Nanum Pen Script', label: '나눔손글씨 펜', group: 'korean' },
  { family: 'GungSeo', label: '궁서체 (GungSeo)', group: 'korean' },
  { family: 'PCMyungjo', label: 'PC명조 (PCMyungjo)', group: 'korean' },
  { family: 'PilGi', label: '필기체 (PilGi)', group: 'korean' },
  { family: 'Pretendard', label: 'Pretendard', group: 'korean' },
  { family: 'Noto Sans KR', label: 'Noto Sans KR (본고딕)', group: 'korean' },
  { family: 'Noto Serif KR', label: 'Noto Serif KR (본명조)', group: 'korean' },
  { family: 'Malgun Gothic', label: '맑은 고딕 (Windows)', group: 'korean' },
  { family: 'Batang', label: '바탕 (Batang)', group: 'korean' },
  { family: 'Dotum', label: '돋움 (Dotum)', group: 'korean' },
  { family: 'BM Dohyeon', label: '배달의민족 도현', group: 'korean' },
  { family: 'BM Jua', label: '배달의민족 주아', group: 'korean' },
  { family: 'BM Hanna Pro', label: '배달의민족 한나 Pro', group: 'korean' },
  { family: 'BM Yeonsung', label: '배달의민족 연성', group: 'korean' },
  // 일본어 · 영문 에디토리얼 추천 서체
  { family: 'Hiragino Mincho ProN', label: '히라기노 명조 (Hiragino Mincho)', group: 'cjk-latin' },
  { family: 'Hiragino Sans', label: '히라기노 고딕 (Hiragino Sans)', group: 'cjk-latin' },
  { family: 'Hiragino Maru Gothic ProN', label: '히라기노 둥근고딕', group: 'cjk-latin' },
  { family: 'YuMincho', label: '유명조 (YuMincho)', group: 'cjk-latin' },
  { family: 'YuGothic', label: '유고딕 (YuGothic)', group: 'cjk-latin' },
  { family: 'Georgia', label: 'Georgia', group: 'cjk-latin' },
  { family: 'Baskerville', label: 'Baskerville', group: 'cjk-latin' },
  { family: 'Palatino', label: 'Palatino', group: 'cjk-latin' },
  { family: 'Iowan Old Style', label: 'Iowan Old Style', group: 'cjk-latin' },
  { family: 'Charter', label: 'Charter', group: 'cjk-latin' },
  { family: 'Times New Roman', label: 'Times New Roman', group: 'cjk-latin' },
  { family: 'Avenir Next', label: 'Avenir Next', group: 'cjk-latin' },
  { family: 'Helvetica Neue', label: 'Helvetica Neue', group: 'cjk-latin' },
  { family: 'Futura', label: 'Futura', group: 'cjk-latin' },
  { family: 'Optima', label: 'Optima', group: 'cjk-latin' },
  { family: 'Gill Sans', label: 'Gill Sans', group: 'cjk-latin' },
  { family: 'Menlo', label: 'Menlo (고정폭)', group: 'cjk-latin' },
  { family: 'Courier New', label: 'Courier New (고정폭)', group: 'cjk-latin' }
]

export function mergeSystemFonts(systemFamilies: string[]): FontOption[] {
  const seen = new Set<string>()
  const merged: FontOption[] = []

  for (const item of CURATED_FONTS) {
    const key = item.family.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(item)
    }
  }

  for (const raw of systemFamilies) {
    const name = raw.trim()
    if (!name || name.startsWith('.')) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    merged.push({
      family: name,
      label: name,
      group: 'system'
    })
  }

  return merged
}
