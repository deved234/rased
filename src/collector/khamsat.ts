// Public Khamsat community listing. Read-only: no account, cookies, scripts,
// comments, or automated interaction with a request.
import type { UpsertInput } from '../storage/repositories.js'
import { foldForSearch } from '../shared/filters.js'

export const KHAMSAT_SOURCE = 'khamsat'
export const KHAMSAT_REQUESTS_URL = 'https://khamsat.com/requests'
/** Requests lived under /community until December 2026; saved projects keep those links. */
export const KHAMSAT_REQUEST_PATH = /^\/(?:community\/)?requests\/(\d+)(?:-[^/]*)?\/?$/
const MAX_HTML_BYTES = 1024 * 1024

export interface KhamsatFetchResult {
  ok: boolean
  html?: string
  status: number | null
  durationMs: number
  retryAfterMs: number | null
  error?: string
}

export async function fetchKhamsatRequests(signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<KhamsatFetchResult> {
  const started = Date.now()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12_000)
  const cancel = (): void => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const response = await fetchImpl(KHAMSAT_REQUESTS_URL, { signal: controller.signal, redirect: 'follow' })
    const retryAfter = response.headers.get('retry-after')
    const retryAfterMs = retryAfter && /^\d+$/.test(retryAfter) ? Math.min(Number(retryAfter) * 1000, 86_400_000) : null
    if (!response.ok) return { ok: false, status: response.status, durationMs: Date.now() - started, retryAfterMs, error: `HTTP ${response.status}` }
    // Since late December 2026 visitors without an account are redirected to the sign-in page.
    if (/^https:\/\/(?:khamsat\.com\/login(?:[/?]|$)|accounts\.hsoub\.com\/)/.test(response.url)) {
      await response.body?.cancel().catch(() => undefined)
      return { ok: false, status: response.status, durationMs: Date.now() - started, retryAfterMs: null, error: 'signin-required' }
    }
    if (!response.headers.get('content-type')?.toLowerCase().includes('text/html')) return { ok: false, status: response.status, durationMs: Date.now() - started, retryAfterMs: null, error: 'unexpected content type' }
    const reader = response.body?.getReader()
    if (!reader) return { ok: false, status: response.status, durationMs: Date.now() - started, retryAfterMs: null, error: 'empty response' }
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        size += value.byteLength
        if (size > MAX_HTML_BYTES) {
          await reader.cancel().catch(() => undefined)
          return { ok: false, status: response.status, durationMs: Date.now() - started, retryAfterMs: null, error: 'response too large' }
        }
        chunks.push(value)
      }
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
    const html = new TextDecoder().decode(bytes)
    if (!html.trim()) return { ok: false, status: response.status, durationMs: Date.now() - started, retryAfterMs: null, error: 'empty response' }
    return { ok: true, html, status: response.status, durationMs: Date.now() - started, retryAfterMs: null }
  } catch (error) {
    return { ok: false, status: null, durationMs: Date.now() - started, retryAfterMs: null, error: error instanceof Error ? error.name : 'network' }
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', cancel)
  }
}

function decodeText(input: string): string {
  return input.replace(/<[^>]+>/g, ' ').replace(/&#(?:x([0-9a-f]+)|(\d+));|&(?:amp|lt|gt|quot|apos|nbsp);/gi, (match, hex: string | undefined, dec: string | undefined) => {
    if (hex || dec) {
      const code = Number.parseInt(hex ?? dec ?? '', hex ? 16 : 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ' } as Record<string, string>)[match.toLowerCase()] ?? match
  }).replace(/\s+/g, ' ').trim()
}

interface KhamsatRow { href: string; title: string; publishedMs: number; publishedRaw: string }

// Khamsat moved and renamed its list twice in December 2026, so rows are recognised by what a
// request must have rather than by element ids: a heading linking to /requests/ID, then its times.
// Activity never precedes publication, so the earliest time in a row is the publication time.
function readRequestRows(html: string): { rows: number; parsed: KhamsatRow[] } | null {
  const headings = [...html.matchAll(/<h([2-4])\b[^>]*>\s*<a\b[^>]*\bhref=["']([^"']*\/requests\/\d+[^"']*)["'][^>]*>([\s\S]*?)<\/a>\s*<\/h\1>/gi)]
  if (headings.length === 0) return /<ol\b[^>]*\bid=["'](?:requests|topics)["']/i.test(html) ? { rows: 0, parsed: [] } : null
  const parsed: KhamsatRow[] = []
  headings.forEach((heading, index) => {
    const row = html.slice(heading.index, headings[index + 1]?.index ?? html.length).split(/<\/(?:li|article|ol)>/i, 1)[0] ?? ''
    const times = [...row.matchAll(/<time\b[^>]*\bdatetime=["'](\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)["']/gi)]
      .map(match => ({ raw: match[1] ?? '', ms: Date.parse(match[1] ?? '') })).filter(time => Number.isFinite(time.ms))
    const published = times.sort((a, b) => a.ms - b.ms)[0]
    if (heading[2] && heading[3] && published) parsed.push({ href: heading[2], title: heading[3], publishedMs: published.ms, publishedRaw: published.raw })
  })
  return { rows: headings.length, parsed }
}

// Layout used until December 2026: table#forums_table rows with a GMT title attribute.
function readForumRows(html: string): { rows: number; parsed: KhamsatRow[] } | null {
  if (!html.includes('id="forums_table"') && !html.includes("id='forums_table'")) return null
  const rows = [...html.matchAll(/<tr\b[^>]*\bid=["']forum_post-(\d+)["'][^>]*>[\s\S]*?<\/tr>/gi)]
  const parsed: KhamsatRow[] = []
  for (const match of rows) {
    const row = match[0]
    const anchor = row.match(/<h3\b[^>]*class=["'][^"']*details-head[^"']*["'][^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
    const time = row.match(/<span\b[^>]*title=["'](\d{2}(?:&#x2F;|&#47;|\/)\d{2}(?:&#x2F;|&#47;|\/)\d{4} \d{2}:\d{2}:\d{2} GMT)["']/i)?.[1]
    if (!anchor?.[1] || !anchor[2] || !time) continue
    const raw = time.replace(/&#x2F;|&#47;/gi, '/')
    const date = raw.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/)
    if (!date) continue
    const publishedMs = Date.UTC(Number(date[3]), Number(date[2]) - 1, Number(date[1]), Number(date[4]), Number(date[5]), Number(date[6]))
    if (Number.isFinite(publishedMs)) parsed.push({ href: anchor[1], title: anchor[2], publishedMs, publishedRaw: raw })
  }
  return { rows: rows.length, parsed }
}

export function parseKhamsatRequests(html: string): UpsertInput[] {
  const list = readForumRows(html) ?? readRequestRows(html)
  if (!list) throw new Error('khamsat-list-structure-missing')
  if (list.rows === 0) throw new Error('khamsat-list-empty-or-challenged')
  const items: UpsertInput[] = []
  const unique = new Set<string>()
  for (const row of list.parsed) {
    const url = new URL(decodeText(row.href), KHAMSAT_REQUESTS_URL)
    const id = url.pathname.match(KHAMSAT_REQUEST_PATH)?.[1]
    if (!id || url.origin !== 'https://khamsat.com' || unique.has(id)) continue
    const title = decodeText(row.title).slice(0, 500)
    if (!title) continue
    unique.add(id)
    items.push({ source: KHAMSAT_SOURCE, externalId: id, url: url.origin + url.pathname, title, descriptionExcerpt: '', publishedAt: new Date(row.publishedMs).toISOString(), publishedRaw: row.publishedRaw })
  }
  if (items.length === 0 || items.length < Math.ceil(list.rows * 0.8)) throw new Error('khamsat-list-invalid-rows')
  return items
}

const CONTINUOUS_READING_MS = 5 * 60_000
const LATE_LISTING_MS = 2 * 60 * 60_000

/**
 * Old discussions can re-enter page one after comments; first-seen alone is not a new request.
 * Khamsat can also list a request 10-32 minutes after its publication time (seen on 31 December 2026).
 * While reading is continuous, a first-seen request from the last two hours is therefore new.
 * After an interruption the narrower window applies, so catching up does not send a burst of alerts.
 */
export function isFreshKhamsatRequest(publishedAt: string | null, lastSuccessAt: string | null, nowMs: number): boolean {
  if (!publishedAt || !lastSuccessAt) return false
  const published = Date.parse(publishedAt)
  const last = Date.parse(lastSuccessAt)
  if (!Number.isFinite(published) || !Number.isFinite(last)) return false
  const earliest = nowMs - last <= CONTINUOUS_READING_MS ? nowMs - LATE_LISTING_MS : Math.max(last - 30_000, nowMs - 30 * 60_000)
  return published >= earliest && published <= nowMs + 120_000
}

export function matchesKhamsatKeywords(title: string, any: string[], exclude: string[]): boolean {
  const text = foldForSearch(title)
  if (exclude.some(word => word.trim() && text.includes(foldForSearch(word.trim())))) return false
  return any.length === 0 || any.some(word => word.trim() && text.includes(foldForSearch(word.trim())))
}
