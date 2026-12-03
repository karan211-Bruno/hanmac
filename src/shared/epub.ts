import JSZip from 'jszip'

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** HTML 본문을 XHTML 호환으로 정리하고 H1~H3 목차 항목을 추출한다. */
function prepareXhtmlBody(rawHtml: string): {
  xhtml: string
  headings: Array<{ id: string; level: number; text: string }>
} {
  const headings: Array<{ id: string; level: number; text: string }> = []
  let idx = 0

  // 제목 태그에 목차 앵커 id 부여
  let out = rawHtml.replace(/<(h[1-3])([^>]*)>([\s\S]*?)<\/\1>/gi, (_m, tag: string, attrs: string, inner: string) => {
    idx += 1
    const id = `sec-${idx}`
    const plain = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || `섹션 ${idx}`
    headings.push({
      id,
      level: Number(tag.slice(1)) || 1,
      text: plain
    })
    const cleanAttrs = attrs.replace(/\s+id\s*=\s*["'][^"']*["']/gi, '')
    return `<${tag}${cleanAttrs} id="${id}">${inner}</${tag}>`
  })

  // 자기 닫힘 HTML 태그를 XHTML 규격으로 보정
  out = out
    .replace(/<br\s*>/gi, '<br />')
    .replace(/<hr([^>]*?)(?<!\/)>/gi, '<hr$1 />')
    .replace(/<img([^>]*?)(?<!\/)>/gi, '<img$1 />')
    .replace(/<col([^>]*?)(?<!\/)>/gi, '<col$1 />')
    .replace(/&nbsp;/g, '&#160;')
    .replace(/contenteditable="false"/gi, '')

  return { xhtml: out || '<p></p>', headings }
}

/** Apple Books 및 모든 EPUB 3.0 리더와 호환되는 .epub 전자책 생성 */
export async function buildEpub(title: string, html: string, author = 'Tooword'): Promise<Uint8Array> {
  const safeTitle = (title || '제목 없는 책').trim()
  const safeAuthor = (author || 'Tooword').trim()
  const uuid = `urn:uuid:tooword-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')

  const { xhtml, headings } = prepareXhtmlBody(html)

  const navItems =
    headings.length > 0
      ? headings
          .map(
            (h) =>
              `      <li><a href="chapter1.xhtml#${h.id}">${xmlEscape(h.text)}</a></li>`
          )
          .join('\n')
      : `      <li><a href="chapter1.xhtml">${xmlEscape(safeTitle)}</a></li>`

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="ko">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${xmlEscape(uuid)}</dc:identifier>
    <dc:title>${xmlEscape(safeTitle)}</dc:title>
    <dc:creator>${xmlEscape(safeAuthor)}</dc:creator>
    <dc:language>ko</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />
    <item id="css" href="style.css" media-type="text/css" />
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml" />
  </manifest>
  <spine>
    <itemref idref="ch1" />
  </spine>
</package>`

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="ko" lang="ko">
<head>
  <meta charset="UTF-8" />
  <title>목차 — ${xmlEscape(safeTitle)}</title>
  <link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>목차</h1>
    <ol>
${navItems}
    </ol>
  </nav>
</body>
</html>`

  const styleCss = `body {
  font-family: "AppleMyungjo", "Nanum Myeongjo", "Georgia", serif;
  line-height: 1.85;
  color: #1f1d1a;
  margin: 0;
  padding: 1.2em 1.4em;
  word-break: keep-all;
}
h1 { font-size: 1.75em; line-height: 1.35; margin: 1.2em 0 0.6em; }
h2 { font-size: 1.38em; line-height: 1.4; margin: 1.1em 0 0.5em; }
h3 { font-size: 1.15em; line-height: 1.45; margin: 1em 0 0.4em; }
p { margin: 0 0 0.7em; }
p[data-drop-cap="true"]::first-letter {
  float: left;
  font-size: 3.1em;
  line-height: 0.9;
  padding-right: 0.14em;
  font-weight: 700;
  color: #a8432f;
}
table { border-collapse: collapse; width: 100%; margin: 1em 0; }
td, th { border: 1px solid #c5bdb0; padding: 6px 8px; vertical-align: top; }
th { background: #f2eee5; font-weight: 700; }
blockquote { border-left: 3px solid #a8432f; margin: 1em 0; padding: 0.2em 0 0.2em 1em; color: #5b5346; }
img { max-width: 100%; height: auto; }
figure { margin: 1em auto; text-align: center; }
figcaption { font-size: 0.85em; color: #756d5d; margin-top: 0.4em; }
`

  const chapterXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="ko" lang="ko">
<head>
  <meta charset="UTF-8" />
  <title>${xmlEscape(safeTitle)}</title>
  <link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
${xhtml}
</body>
</html>`

  const zip = new JSZip()
  // EPUB 3.0 규격: mimetype 파일은 압축 없이(STORE) 첫 엔트리로 기록
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file('META-INF/container.xml', containerXml)
  zip.file('OEBPS/content.opf', contentOpf)
  zip.file('OEBPS/nav.xhtml', navXhtml)
  zip.file('OEBPS/style.css', styleCss)
  zip.file('OEBPS/chapter1.xhtml', chapterXhtml)

  return zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE'
  })
}
