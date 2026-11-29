export interface GdocDescriptor {
  kind: 'gdoc' | 'ms-public' | 'direct-url'
  docId?: string
  resourceKey?: string
  email?: string
  title?: string
  docxExportUrl?: string
  htmlExportUrl?: string
  txtExportUrl?: string
  directDownloadUrl: string
  originalUrl: string
}

/**
 * Google Drive for Desktop의 .gdoc JSON 파일 내용을 파싱한다.
 * 예: {"doc_id":"1Pz5BEb9DygWQn69O8J98xZi1ZB3MGFx5pBo1JWCkpjY","resource_key":"","email":"..."}
 */
export function parseGdocFileContent(rawText: string, fileName?: string): GdocDescriptor {
  const trimmed = rawText.trim()
  let parsed: Record<string, unknown> = {}
  try {
    parsed = JSON.parse(trimmed) as Record<string, unknown>
  } catch {
    // JSON이 아닌 경우 URL 문자열인지 확인
    if (/^https?:\/\//i.test(trimmed)) {
      return resolveCloudDocumentInput(trimmed, fileName)
    }
    throw new Error('유효한 Google Docs(.gdoc) 바로가기 파일이 아닙니다.')
  }

  let docId =
    typeof parsed.doc_id === 'string' && parsed.doc_id.trim()
      ? parsed.doc_id.trim()
      : typeof parsed.resource_id === 'string' && parsed.resource_id.trim()
        ? parsed.resource_id.trim().replace(/^document:/, '')
        : undefined

  const rawUrl = typeof parsed.url === 'string' ? parsed.url.trim() : ''
  if (!docId && rawUrl) {
    const fromUrl = extractGoogleDocId(rawUrl)
    if (fromUrl) docId = fromUrl
  }

  if (!docId) {
    throw new Error('.gdoc 파일에서 Google Docs 문서 ID(doc_id)를 찾을 수 없습니다.')
  }

  const resourceKey =
    typeof parsed.resource_key === 'string' && parsed.resource_key.trim()
      ? parsed.resource_key.trim()
      : undefined
  const email =
    typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim() : undefined

  const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : ''
  const base = `https://docs.google.com/document/d/${encodeURIComponent(docId)}`
  const cleanTitle = fileName ? fileName.replace(/\.gdoc$/i, '') : undefined

  return {
    kind: 'gdoc',
    docId,
    resourceKey,
    email,
    title: cleanTitle,
    docxExportUrl: `${base}/export?format=docx${rkParam}`,
    htmlExportUrl: `${base}/export?format=html${rkParam}`,
    txtExportUrl: `${base}/export?format=txt${rkParam}`,
    directDownloadUrl: `${base}/export?format=docx${rkParam}`,
    originalUrl: rawUrl || `${base}/edit`
  }
}

export function extractGoogleDocId(input: string): string | null {
  const trimmed = input.trim()
  const docMatch = trimmed.match(/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{15,})/i)
  if (docMatch) return docMatch[1]

  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,})/i)
  if (fileMatch) return fileMatch[1]

  const openMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/i)
  if (openMatch && /google\.com/i.test(trimmed)) return openMatch[1]

  if (/^[a-zA-Z0-9_-]{25,60}$/.test(trimmed)) {
    return trimmed
  }
  return null
}

/**
 * Google Docs 링크, Microsoft OneDrive/SharePoint/Office Online 공개 문서 링크,
 * 또는 직접 다운로드 문서 URL을 분석해 다운로드 디스크립터로 변환한다.
 */
export function resolveCloudDocumentInput(input: string, titleHint?: string): GdocDescriptor {
  const trimmed = input.trim()
  if (!trimmed) {
    throw new Error('문서 URL 또는 Google Docs ID를 입력해 주세요.')
  }

  const gdocId = extractGoogleDocId(trimmed)
  if (gdocId) {
    const rkMatch = trimmed.match(/[?&]resourcekey=([^&#]+)/i)
    const resourceKey = rkMatch ? decodeURIComponent(rkMatch[1]) : undefined
    const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : ''
    const base = `https://docs.google.com/document/d/${encodeURIComponent(gdocId)}`
    return {
      kind: 'gdoc',
      docId: gdocId,
      resourceKey,
      title: titleHint,
      docxExportUrl: `${base}/export?format=docx${rkParam}`,
      htmlExportUrl: `${base}/export?format=html${rkParam}`,
      txtExportUrl: `${base}/export?format=txt${rkParam}`,
      directDownloadUrl: `${base}/export?format=docx${rkParam}`,
      originalUrl: /^https?:\/\//i.test(trimmed) ? trimmed : `${base}/edit`
    }
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('올바른 https:// 문서 URL 또는 Google Docs 문서 ID를 입력해 주세요.')
  }

  // Microsoft OneDrive / SharePoint / Office Live Public URL
  if (/(1drv\.ms|onedrive\.live\.com|sharepoint\.com|office\.com)/i.test(trimmed)) {
    let downloadUrl = trimmed
    try {
      const u = new URL(trimmed)
      // If it's an Office Online viewer URL with src=...
      const embeddedSrc = u.searchParams.get('src') || u.searchParams.get('SourceUrl')
      if (embeddedSrc && /^https?:\/\//i.test(embeddedSrc)) {
        downloadUrl = embeddedSrc
      } else if (u.hostname.includes('onedrive.live.com') && u.pathname.includes('/embed')) {
        u.pathname = u.pathname.replace('/embed', '/download')
        downloadUrl = u.toString()
      } else {
        u.searchParams.set('download', '1')
        downloadUrl = u.toString()
      }
    } catch {
      // fallback
    }
    return {
      kind: 'ms-public',
      title: titleHint || 'Microsoft 온라인 문서',
      directDownloadUrl: downloadUrl,
      originalUrl: trimmed
    }
  }

  return {
    kind: 'direct-url',
    title: titleHint,
    directDownloadUrl: trimmed,
    originalUrl: trimmed
  }
}
