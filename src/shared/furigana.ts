import { escapeHtml } from './hwpxHtml'

export interface FuriganaToken {
  surface: string
  reading?: string | null
}

export interface FuriganaSegment {
  text: string
  ruby?: string
}

const KANJI_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF々〆ヵヶ]/
const HIRAGANA_ONLY_RE = /^[\u3041-\u3096ー]+$/

/** 문자열에 한자(Kanji)가 포함되어 있는지 확인한다. */
export function hasKanji(text: string): boolean {
  return KANJI_RE.test(text)
}

/** 가타카나를 히라가나로 정규화한다. */
export function katakanaToHiragana(input: string): string {
  return input.replace(/[\u30A1-\u30F6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  )
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 한자+히라가나(오쿠리가나)가 섞인 단일 토큰(예: "受け入れ", reading: "うけいれ" 또는 "互い", reading: "たがい")을
 * 한자 부분에만 정확히 요미카타(ruby)가 달리도록 분리한다.
 */
export function splitTokenOkurigana(surface: string, rawReading?: string | null): FuriganaSegment[] {
  if (!surface) return []
  if (!rawReading || !hasKanji(surface)) {
    return [{ text: surface }]
  }

  const reading = katakanaToHiragana(rawReading.trim())
  if (!reading || reading === surface) {
    return [{ text: surface }]
  }

  // 표면형을 [한자 덩어리]와 [히라가나/기타 덩어리]의 교차 조각으로 분리
  interface Part {
    isKanji: boolean
    text: string
  }
  const parts: Part[] = []
  for (const ch of surface) {
    const isK = KANJI_RE.test(ch)
    const last = parts[parts.length - 1]
    if (last && last.isKanji === isK) {
      last.text += ch
    } else {
      parts.push({ isKanji: isK, text: ch })
    }
  }

  // 전부 한자인 경우
  if (parts.length === 1 && parts[0].isKanji) {
    return [{ text: surface, ruby: reading }]
  }

  // 정규식 패턴을 만들어 오쿠리가나와 매칭
  let pattern = '^'
  for (const part of parts) {
    if (part.isKanji) {
      pattern += '([\\u3041-\\u3096ー]+?)'
    } else {
      pattern += escapeRegExp(katakanaToHiragana(part.text))
    }
  }
  pattern += '$'

  try {
    const regex = new RegExp(pattern)
    const match = reading.match(regex)
    if (match) {
      const out: FuriganaSegment[] = []
      let groupIdx = 1
      for (const part of parts) {
        if (part.isKanji) {
          const ruby = match[groupIdx++]
          out.push(ruby && ruby !== part.text ? { text: part.text, ruby } : { text: part.text })
        } else {
          out.push({ text: part.text })
        }
      }
      return out
    }
  } catch {
    // fallback below
  }

  // 전체 토큰에 루비 부여
  return [{ text: surface, ruby: reading }]
}

/** 형태소 분석기 토큰 배열을 한자별 FuriganaSegment 배열로 정렬한다. */
export function alignFuriganaTokens(tokens: FuriganaToken[]): FuriganaSegment[] {
  const out: FuriganaSegment[] = []
  for (const token of tokens) {
    const aligned = splitTokenOkurigana(token.surface, token.reading)
    for (const seg of aligned) {
      const prev = out[out.length - 1]
      if (prev && !prev.ruby && !seg.ruby) {
        prev.text += seg.text
      } else {
        out.push({ ...seg })
      }
    }
  }
  return out
}

// MARK: - Built-in Offline Dictionary (Android / Web / Fallback)

const OFFLINE_COMPOUND_DICT: Array<[string, string]> = [
  // 일상 · 설교 · 문서 핵심 어휘 (긴 단어 우선 매칭)
  ['受け入れ', 'うけいれ'],
  ['受け入れる', 'うけいれる'],
  ['イエス・キリスト', 'いえす・きりすと'],
  ['主イエス', 'しゅいえす'],
  ['御言葉', 'みことば'],
  ['みことば', 'みことば'],
  ['十字架', 'じゅうじか'],
  ['聖霊', 'せいれい'],
  ['聖書', 'せいしょ'],
  ['福音', 'ふくいん'],
  ['教会', 'きょうかい'],
  ['礼拝', 'れいはい'],
  ['説教', 'せっきょう'],
  ['祈祷', 'きとう'],
  ['祈り', 'いのり'],
  ['祈る', 'いのる'],
  ['賛美', 'さんび'],
  ['賛美歌', 'さんびか'],
  ['感謝', 'かんしゃ'],
  ['祝福', 'しゅくふく'],
  ['恵み', 'めぐみ'],
  ['救い', 'すくい'],
  ['救원', 'きゅうえん'],
  ['信仰', 'しんこう'],
  ['希望', 'きぼう'],
  ['平和', 'へいわ'],
  ['平安', 'へいあん'],
  ['永遠', 'えいえん'],
  ['神様', 'かみさま'],
  ['主よ', 'しゅよ'],
  ['天国', 'てんごく'],
  ['御国', 'みくに'],
  ['悔い改め', 'くいあらため'],
  ['赦し', 'ゆるし'],
  ['赦す', 'ゆるす'],
  ['隣人', 'りんじん'],
  ['兄弟', 'きょうだい'],
  ['姉妹', 'しまい'],
  ['家族', 'かぞく'],
  ['家庭', 'かてい'],
  ['世界', 'せかい'],
  ['時代', 'じだい'],
  ['社会', 'しゃかい'],
  ['生活', 'せいかつ'],
  ['人生', 'じんせい'],
  ['人間', 'にんげん'],
  ['人々', 'ひとびと'],
  ['自分', 'じぶん'],
  ['自身', 'じしん'],
  ['互い', 'たがい'],
  ['一緒', 'いっしょ'],
  ['言葉', 'ことば'],
  [' 마음', 'こころ'],
  ['今日', 'きょう'],
  ['明日', 'あした'],
  ['昨日', 'きのう'],
  ['今年', 'ことし'],
  ['去年', 'きょねん'],
  ['来年', 'らいねん'],
  ['毎日', 'まいにち'],
  ['毎週', 'まいしゅう'],
  ['毎月', 'まいつき'],
  ['毎年', 'まいとし'],
  ['時間', 'じかん'],
  ['場所', 'ばしょ'],
  ['理由', 'りゆう'],
  ['意味', 'いみ'],
  [' 필요', 'ひつよう'],
  ['必要', 'ひつよう'],
  ['大切', 'たいせつ'],
  ['重要', 'じゅうよう'],
  ['問題', 'もんだい'],
  ['関係', 'かんけい'],
  ['経験', 'けいけん'],
  ['約束', 'やくそく'],
  ['準備', 'じゅんび'],
  ['確認', 'かくにん'],
  ['説明', 'せつめい'],
  ['案内', 'あんない'],
  ['連絡', 'れんらく'],
  ['報告', 'ほうこく'],
  ['相談', 'そうだん'],
  ['挨拶', 'あいさつ'],
  ['警戒', 'けいかい'],
  ['印刷', 'いんさつ'],
  ['文書', 'ぶんしょ'],
  ['資料', 'しりょう'],
  ['会議', 'かいぎ'],
  ['予定', 'よてい'],
  ['開始', 'かいし'],
  ['終了', 'しゅうりょう'],
  ['参加', 'さんか'],
  ['皆様', 'みなさま'],
  ['皆さん', 'みなさん'],
  ['先生', 'せんせい'],
  ['牧師', 'ぼくし'],
  ['長老', 'ちょうろう'],
  ['執事', 'しつじ'],
  ['奉仕', 'ほうし'],
  ['献金', 'けんきん'],
  ['聖餐', 'せいさん'],
  ['洗礼', 'せんれい'],
  ['伝道', 'でんどう'],
  ['宣教', 'せんきょう'],
  ['使徒', 'しと'],
  ['預言者', 'よげんしゃ'],
  ['弟子', 'でし'],
  ['復活', 'ふっかつ'],
  ['創造', 'そうぞう'],
  ['正義', 'せいぎ'],
  ['真理', 'しんり'],
  ['生命', 'せいめい'],
  ['いのち', 'いのち'],
  ['喜び', 'よろこび'],
  ['悲しみ', 'かなしみ'],
  ['苦しみ', 'くるしみ'],
  ['悩み', 'なやみ'],
  ['弱さ', 'よわさ'],
  ['強さ', 'つよさ'],
  ['優しい', 'やさしい'],
  ['正しい', 'ただしい'],
  ['新しい', 'あたらしい'],
  ['古い', 'ふるい'],
  ['多い', 'おおい'],
  ['少ない', 'すくない'],
  ['大きい', 'おおきい'],
  ['小さい', 'ちいさい'],
  ['高い', 'たかい'],
  ['低い', 'ひくい'],
  ['深い', 'ふかい'],
  ['広い', 'ひろい'],
  ['近い', 'ちかい'],
  ['遠い', 'とおい'],
  ['強い', 'つよい'],
  ['弱い', 'よわい'],
  ['担う', 'になう'],
  ['担い', 'にない'],
  ['交わす', 'かわす'],
  ['交わし', 'かわし'],
  ['生きる', 'いきる'],
  ['生き', 'いき'],
  ['歩む', 'あゆむ'],
  ['歩み', 'あゆみ'],
  ['信じる', 'しんじる'],
  ['信じ', 'しんじ'],
  ['愛する', 'あいする'],
  ['愛し', 'あいし'],
  ['学ぶ', 'まなぶ'],
  ['学び', 'まなび'],
  ['働く', 'はたらく'],
  ['働き', 'はたらき'],
  ['助ける', 'たすける'],
  ['助け', 'たすけ'],
  ['守る', 'まもる'],
  ['守り', 'まもり'],
  ['導く', 'みちびく'],
  ['導き', 'みちびき'],
  ['聞く', 'きく'],
  ['聞き', 'きき'],
  ['見る', 'みる'],
  [' 말하는', 'はなす'],
  ['話す', 'はなす'],
  ['話し', 'はなし'],
  ['書く', 'かく'],
  ['書き', 'かき'],
  ['読む', 'よむ'],
  ['読み', 'よみ'],
  ['思う', 'おもう'],
  ['思い', 'おもい'],
  ['考える', 'かんがえる'],
  ['考え', 'かんがえ'],
  ['知る', 'しる'],
  ['知り', 'しり'],
  ['分かる', 'わかる'],
  ['分かり', 'わかり'],
  ['行く', 'いく'],
  ['行き', 'いき'],
  ['来る', 'くる'],
  ['帰る', 'かえる'],
  ['帰り', 'かえり'],
  ['入る', 'はいる'],
  ['入り', 'はいり'],
  ['出る', 'でる'],
  ['出す', 'だす'],
  ['立つ', 'たつ'],
  ['立ち', 'たち'],
  ['待つ', 'まつ'],
  ['待ち', 'まち'],
  ['持つ', 'もつ'],
  ['持ち', 'もち'],
  ['使う', 'つかう'],
  ['使い', 'つかい'],
  ['作る', 'つくる'],
  ['作り', 'つくり'],
  ['合う', 'あう'],
  ['合い', 'あい'],
  ['合っ', 'あっ']
]

const SINGLE_KANJI_READINGS: Record<string, string> = {
  一: 'いち',
  二: 'に',
  三: 'さん',
  四: 'よん',
  五: 'ご',
  六: 'ろく',
  七: 'なな',
  八: 'はち',
  九: 'きゅう',
  十: 'じゅう',
  百: 'ひゃく',
  千: 'せん',
  万: 'まん',
  年: 'ねん',
  月: 'がつ',
  日: 'にち',
  時: 'じ',
  分: 'ふん',
  秒: 'びょう',
  週: 'しゅう',
  人: 'ひと',
  方: 'かた',
  者: 'もの',
  私: 'わたし',
  僕: 'ぼく',
  彼: 'かれ',
  女: 'おんな',
  男: 'おとこ',
  子: 'こ',
  親: 'おや',
  父: 'ちち',
  母: 'はは',
  友: 'とも',
  神: 'かみ',
  主: 'しゅ',
  王: 'おう',
  天: 'てん',
  地: 'ち',
  국: 'くに',
  国: 'くに',
  家: 'いえ',
  道: 'みち',
  門: 'もん',
  光: 'ひかり',
  闇: 'やみ',
  水: 'みず',
  火: 'ひ',
  風: 'かぜ',
  山: 'やま',
  川: 'かわ',
  海: 'うみ',
  空: 'そら',
  木: 'き',
  花: 'はな',
  実: 'み',
  種: 'たね',
  パン: 'ぱん',
  血: 'ち',
  体: 'からだ',
  身: 'み',
  心: 'こころ',
  魂: 'たましい',
  霊: 'れい',
  愛: 'あい',
  罪: 'つみ',
  義: 'ぎ',
  聖: 'せい',
  善: 'ぜん',
  悪: 'あく',
  生: 'せい',
  死: 'し',
  命: 'いのち',
  力: 'ちから',
  声: 'こえ',
  目: 'め',
  耳: 'みみ',
  口: 'くち',
  手: 'て',
  足: 'あし',
  頭: 'あたま',
  顔: 'かお',
  涙: 'なみだ',
  歌: 'うた',
  本: 'ほん',
  書: 'しょ',
  章: 'しょう',
  節: 'せつ',
  言: 'こと',
  語: 'ご',
  話: 'はなし',
  문: 'ぶん',
  文: 'ぶん',
  字: 'じ',
  名: 'な',
  前: 'まえ',
  後: 'あと',
  上: 'うえ',
  下: 'した',
  中: 'なか',
  外: 'そと',
  右: 'みぎ',
  左: 'ひだり',
  東: 'ひがし',
  西: 'にし',
  南: 'みなみ',
  北: 'きた',
  今: 'いま',
  先: 'さき',
  次: 'つぎ',
  初: 'はじ',
  終: 'お',
  全: 'ぜん',
  多: 'おお',
  少: 'すく',
  大: 'おお',
  小: 'ちい',
  高: 'たか',
  低: 'ひく',
  新: 'あたら',
  古: 'ふる',
  良: 'よ',
  強: 'つよ',
  弱: 'よわ',
  明: 'あか',
  暗: 'くら',
  深: 'ふか',
  広: 'ひろ',
  近: 'ちか',
  遠: 'とお',
  重: 'おも',
  軽: 'かる',
  早: 'はや',
  遅: 'おそ',
  受: 'う',
  入: 'い',
  出: 'で',
  합: 'あ',
  合: 'あ',
  互: 'たが',
  担: 'にな',
  交: 'か',
  聞: 'き',
  見: 'み',
  思: 'おも',
  考: 'かんが',
  知: 'し',
  行: 'い',
  来: 'く',
  帰: 'かえ',
  立: 'た',
  待: 'ま',
  持: 'も',
  使: 'つか',
  作: 'つく',
  교: 'きょう',
  회: 'かい',
  예: 'れい',
  배: 'はい',
  설: 'せつ'
}

const SORTED_DICT = [...OFFLINE_COMPOUND_DICT].sort((a, b) => b[0].length - a[0].length)

/** 오프라인 사전 기반으로 일본어 문자열을 분석해 FuriganaSegment[]를 반환한다. */
export function analyzeFuriganaOffline(text: string): FuriganaSegment[] {
  const tokens: FuriganaToken[] = []
  let i = 0
  while (i < text.length) {
    let matched = false
    if (KANJI_RE.test(text[i])) {
      for (const [word, reading] of SORTED_DICT) {
        if (text.startsWith(word, i)) {
          tokens.push({ surface: word, reading })
          i += word.length
          matched = true
          break
        }
      }
      if (!matched) {
        const ch = text[i]
        const single = SINGLE_KANJI_READINGS[ch]
        tokens.push({ surface: ch, reading: single ?? null })
        i += 1
      }
    } else {
      let end = i + 1
      while (end < text.length && !KANJI_RE.test(text[end])) {
        end += 1
      }
      tokens.push({ surface: text.slice(i, end), reading: null })
      i = end
    }
  }
  return alignFuriganaTokens(tokens)
}

/** FuriganaSegment[]를 TipTap 에디터에 삽입할 HTML로 변환한다. */
export function segmentsToRubyHtml(segments: FuriganaSegment[]): string {
  return segments
    .map((seg) => {
      const escapedText = escapeHtml(seg.text)
        .replace(/\n/g, '<br>')
        .replace(/\t/g, '&emsp;')
      if (seg.ruby && seg.ruby.trim() && seg.ruby.trim() !== seg.text) {
        return `<span class="hanmac-ruby" data-ruby="${escapeHtml(seg.ruby.trim())}">${escapedText}</span>`
      }
      return escapedText
    })
    .join('')
}

/** FuriganaSegment[]에서 전체 읽기(히라가나) 문자열만 추출한다. */
export function segmentsToReadingString(segments: FuriganaSegment[]): string {
  return segments
    .map((seg) => (seg.ruby && seg.ruby.trim() ? seg.ruby.trim() : seg.text))
    .join('')
}

/**
 * 외부 HTML에 포함된 <ruby>漢字<rt>かんじ</rt></ruby> 태그를
 * TipTap 에디터가 커서 깨짐 없이 편집할 수 있는 <span class="hanmac-ruby" data-ruby="かんじ">漢字</span>으로 정규화한다.
 */
export function normalizeIncomingRubyHtml(html: string): string {
  if (!html || !/<ruby[\s>]/i.test(html)) return html
  return html.replace(
    /<ruby[^>]*>([\s\S]*?)<rp[^>]*>[\s\S]*?<\/rp>\s*<rt[^>]*>([\s\S]*?)<\/rt>\s*<rp[^>]*>[\s\S]*?<\/rp><\/ruby>|<ruby[^>]*>([\s\S]*?)<rt[^>]*>([\s\S]*?)<\/rt><\/ruby>/gi,
    (_m, base1, rt1, base2, rt2) => {
      const base = (base1 ?? base2 ?? '').replace(/<[^>]+>/g, '').trim()
      const rt = (rt1 ?? rt2 ?? '').replace(/<[^>]+>/g, '').trim()
      if (!base) return ''
      if (!rt) return escapeHtml(base)
      return `<span class="hanmac-ruby" data-ruby="${escapeHtml(rt)}">${escapeHtml(base)}</span>`
    }
  )
}
