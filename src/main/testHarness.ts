// Explicit opt-in for integration tests, isolated to a newly marked TEMP profile.
// No test channel is exposed to renderer; only network/OS boundaries are replaced.
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import type { UpdaterPort } from './updates.js'
import type { UpdateMode } from '../shared/updates.js'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { isReleaseVersion } from '../shared/whatsNew.js'
import type { AppSettings } from '../shared/types.js'
import { TOUR_VERSION } from '../shared/tour.js'

/** macOS reports /var/folders/... while Electron resolves --user-data-dir to /private/var/.... */
function canonicalInsideTemp(profile: string): boolean {
  try {
    const rel = relative(realpathSync.native(tmpdir()), realpathSync.native(profile))
    return !rel.startsWith('..') && !isAbsolute(rel) && rel !== ''
  } catch {
    return false
  }
}

/**
 * Test-only containment for fixture-selected files. Compare canonical paths so
 * macOS /var/... aliases still match Electron's /private/var/... profile; a target
 * whose real parent escapes the profile stays outside. Fall back to the textual
 * check only when an alias cannot be resolved (for example a missing parent).
 */
export function insideTestProfile(profile: string, target: string): boolean {
  const inside = (root: string, path: string): boolean => {
    const rel = relative(root, path)
    return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
  }
  try {
    // The selected file may not exist yet; its parent must.
    return inside(realpathSync.native(profile), join(realpathSync.native(dirname(target)), basename(target)))
  } catch {
    return inside(profile, target)
  }
}

export function isolatedTestHarness(profile: string, argv: string[]): null | {
  fetchImpl: typeof fetch
  aiFetchImpl: typeof fetch
  record: (kind: string, data: unknown) => void
  appVersion?: string
  suppressWhatsNew: boolean
  initializeSettings: (settings: AppSettings, currentVersion: string, save: (settings: AppSettings) => void) => void
} {
  const rel = relative(resolve(tmpdir()), resolve(profile))
  const insideTemp = !rel.startsWith('..') && !isAbsolute(rel) && rel !== ''
  if (!argv.includes('--rased-test') || (!insideTemp && !canonicalInsideTemp(profile)) || !basename(profile).startsWith('rased-test-')) return null
  const marker = join(profile, '.rased-test-profile')
  if (!existsSync(marker) || readFileSync(marker, 'utf8') !== 'RASED isolated integration test') return null
  const searchPerformance = existsSync(join(profile, 'search-performance.json'))
  const record = (kind: string, data: unknown): void => {
    appendFileSync(join(profile, 'test-trace.jsonl'), JSON.stringify({ kind, data, ...(searchPerformance ? { at: performance.now() } : {}) }) + '\n')
  }
  const fetchImpl = (async (url, options) => {
    record('fetch', String(url))
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const watchPagesPath = join(profile, 'watch-pages.json')
    if (existsSync(watchPagesPath)) {
      const watchPages = JSON.parse(readFileSync(watchPagesPath, 'utf8')) as Record<string, { status: number; file?: string; location?: string; retryAfter?: string; delayMs?: number }>
      const entry = watchPages[String(url)]
      if (entry) {
        if (entry.delayMs) await new Promise<void>((resolve, reject) => {
          const abort = (): void => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }
          const timer = setTimeout(() => { options?.signal?.removeEventListener('abort', abort); resolve() }, entry.delayMs)
          options?.signal?.addEventListener('abort', abort, { once: true })
        })
        if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        const headers: Record<string, string> = {}
        if (entry.retryAfter) headers['retry-after'] = entry.retryAfter
        if (entry.location) {
          headers['location'] = entry.location
          return new Response(null, { status: entry.status, headers })
        }
        headers['content-type'] = 'text/html'
        const body = entry.file ? readFileSync(resolve(profile, entry.file), 'utf8') : ''
        return new Response(body, { status: entry.status, headers })
      }
    }
    const factsSource = /^https:\/\/mostaql\.com\/(go|project)\//.test(String(url)) ? 'mostaql' : /^https:\/\/nafezly\.com\/project\//.test(String(url)) ? 'nafezly' : null
    const factsPath = join(profile, 'facts-config.json')
    const factsConfig = factsSource && existsSync(factsPath) ? (JSON.parse(readFileSync(factsPath, 'utf8')) as Record<string, { status?: number; delay?: number; retryAfter?: string }>)[factsSource] : undefined
    if (factsConfig?.delay) await new Promise<void>((resolve, reject) => {
      const abort = (): void => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }
      const timer = setTimeout(() => { options?.signal?.removeEventListener('abort', abort); resolve() }, factsConfig.delay)
      options?.signal?.addEventListener('abort', abort, { once: true })
    })
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (factsConfig?.status) return new Response('Synthetic metadata error', { status: factsConfig.status, headers: { 'retry-after': factsConfig.retryAfter ?? '0' } })
    const source = String(url) === 'https://mostaql.com/rss' ? 'mostaql' : String(url) === 'https://khamsat.com/requests' ? 'khamsat' : String(url) === 'https://nafezly.com/feed' ? 'nafezly' : null
    const monitoringPath = join(profile, 'monitoring-config.json')
    const config = source && existsSync(monitoringPath) ? (JSON.parse(readFileSync(monitoringPath, 'utf8')) as Record<string, { status?: number; delay?: number; retryAfter?: string; networkError?: boolean }>)[source] : undefined
    if (config?.delay) await new Promise<void>((resolve, reject) => {
      const abort = (): void => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }
      const timer = setTimeout(() => { options?.signal?.removeEventListener('abort', abort); resolve() }, config.delay)
      options?.signal?.addEventListener('abort', abort, { once: true })
    })
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (config?.networkError) throw new TypeError('fetch failed')
    if (config?.status) return new Response('Synthetic monitoring response', { status: config.status, headers: { 'retry-after': config.retryAfter ?? '0' } })
    if (String(url) === 'https://khamsat.com/requests') return new Response(readFileSync(join(profile, 'khamsat-fixture.html'), 'utf8'), { status: 200, headers: { 'content-type': 'text/html' } })
    if (String(url) === 'https://nafezly.com/feed') return new Response(readFileSync(join(profile, 'nafezly-fixture.xml'), 'utf8'), { status: 200, headers: { 'content-type': 'text/xml' } })
    if (/^https:\/\/nafezly\.com\/project\//.test(String(url))) {
      const file = join(profile, 'nafezly-detail-fixture.html')
      return new Response(readFileSync(existsSync(file) ? file : join(profile, 'detail-fixture.html'), 'utf8'), { status: 200, headers: { 'content-type': 'text/html' } })
    }
    if (String(url).startsWith('https://kafiil.com/')) {
      const address = new URL(String(url))
      const configPath = join(profile, 'kaf-config.json')
      const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) as { status?: number; delay?: number; retryAfter?: string } : {}
      if (config.delay) await new Promise<void>((resolve, reject) => {
        const abort = (): void => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }
        const timer = setTimeout(() => { options?.signal?.removeEventListener('abort', abort); resolve() }, config.delay)
        options?.signal?.addEventListener('abort', abort, { once: true })
      })
      if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const name = address.pathname === '/projects' ? 'kaf-list-' + (address.searchParams.get('page') ?? '1') + '.html' : 'kaf-detail.html'
      const file = join(profile, name)
      return new Response(existsSync(file) ? readFileSync(file, 'utf8') : '<html>fixture not supplied</html>', { status: config.status ?? 200, headers: { 'content-type': 'text/html', ...(config.retryAfter ? { 'retry-after': config.retryAfter } : {}) } })
    }
    const rss = String(url).endsWith('/rss')
    const response = new Response(readFileSync(join(profile, rss ? 'rss-fixture.xml' : 'detail-fixture.html'), 'utf8'), { status: 200, headers: { 'content-type': rss ? 'application/rss+xml' : 'text/html' } })
    if (searchPerformance && rss) record('fetch-response', String(url))
    return response
  }) as typeof fetch
  const aiFetchImpl = (async (input, options) => {
    const url = new URL(String(input))
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const provider = url.hostname === 'generativelanguage.googleapis.com' ? 'gemini' : url.hostname === 'api.openai.com' ? 'openai' : url.hostname === 'api.anthropic.com' ? 'anthropic' : null
    if (!provider) throw Error('Unexpected test destination')
    const configPath = join(profile, 'ai-fixture.json')
    const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) as { delay?: number; status?: number } : {}
    if (config.delay) await new Promise<void>((resolve, reject) => {
      const abort = (): void => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }
      const timer = setTimeout(() => { options?.signal?.removeEventListener('abort', abort); resolve() }, config.delay)
      options?.signal?.addEventListener('abort', abort, { once: true })
    })
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const body = options?.body ? JSON.parse(String(options.body)) as Record<string, unknown> : null
    record('ai-request', { provider, method: options?.method, model: body?.model ?? url.pathname.split('/').at(-1)?.split(':')[0], synthetic: JSON.stringify(body).includes('Synthetic test profile only') })
    if (config.status) return new Response(JSON.stringify({ error: { type: 'rate_limit_error' } }), { status: config.status })
    if (options?.method === 'GET') {
      const data = provider === 'gemini' ? { models: [{ name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] }] } : provider === 'openai' ? { data: [{ id: 'gpt-4.1-mini' }] } : { data: [{ id: 'claude-sonnet-4-5', display_name: 'Claude Sonnet 4.5', capabilities: { structured_outputs: { supported: true } } }], has_more: false }
      return new Response(JSON.stringify(data))
    }
    if (provider === 'gemini') record('gemini-generate', String(input))
    const text = JSON.stringify({ proposal: 'A focused proposal for the review project.', assumptions: ['Confirm scope'], questions: ['What is the deadline?'] })
    const data = provider === 'gemini' ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] } : provider === 'openai' ? { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] } : { stop_reason: 'end_turn', content: [{ type: 'text', text }] }
    return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  const whatsNewFixture = join(profile, 'whats-new-fixture.json')
  // Unrelated integration suites seed legacy settings; only explicit fixtures exercise upgrade dialogs.
  const suppressWhatsNew = !existsSync(whatsNewFixture)
  let appVersion: string | undefined
  if (!suppressWhatsNew) {
    const fixture = JSON.parse(readFileSync(whatsNewFixture, 'utf8')) as { version?: unknown }
    if (isReleaseVersion(fixture.version)) appVersion = fixture.version
  }
  const initializeSettings = (settings: AppSettings, currentVersion: string, save: (settings: AppSettings) => void): void => {
    // Persist before renderer startup so later database reads/merges cannot restore an unseen marker.
    if (suppressWhatsNew && (settings.whatsNewSeen !== currentVersion || !settings.ui.communityInviteSeen || settings.ui.tourSeen === null)) {
      save({ ...settings, whatsNewSeen: currentVersion, ui: { ...settings.ui, communityInviteSeen: true, tourSeen: settings.ui.tourSeen ?? TOUR_VERSION } })
    }
  }
  return { fetchImpl, aiFetchImpl, record, appVersion, suppressWhatsNew, initializeSettings }
}

export function testUpdaterMode(profile: string): UpdateMode {
  const file = join(profile, 'update-fixture.json')
  if (!existsSync(file)) return 'install'
  const mode = (JSON.parse(readFileSync(file, 'utf8')) as { mode?: unknown }).mode
  return mode === 'notify' || mode === 'open-installer' ? mode : 'install'
}

/** Only constructed after isolatedTestHarness validated the opt-in TEMP marker. */
export function testUpdater(profile: string, record: (kind: string, data: unknown) => void): UpdaterPort {
  class FixtureUpdater extends EventEmitter implements UpdaterPort {
    autoDownload = false
    autoInstallOnAppQuit = false
    allowPrerelease = false
    allowDowngrade = false
    private info(): { version: string; releaseNotes: string; error?: string } | null {
      const file = join(profile, 'update-fixture.json')
      return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as { version: string; releaseNotes: string; error?: string } : null
    }
    async checkForUpdates(): Promise<void> {
      record('update-check', true); this.emit('checking-for-update')
      await new Promise(resolve => setTimeout(resolve, 100))
      const info = this.info()
      if (info?.error === 'check') throw Error('Fixture network unavailable')
      this.emit(info ? 'update-available' : 'update-not-available', info)
    }
    async downloadUpdate(): Promise<void> {
      record('update-download', true)
      await new Promise(resolve => setTimeout(resolve, 100))
      this.emit('download-progress', { percent: 42, transferred: 42, total: 100 })
      await new Promise(resolve => setTimeout(resolve, 400))
      const info = this.info()
      if (info?.error === 'download') throw Error('Fixture download failed')
      this.emit('update-downloaded', info)
    }
    quitAndInstall(silent: boolean, relaunch: boolean): void { record('update-install', { silent, relaunch }) }
  }
  return new FixtureUpdater()
}

/** A loopback list page for the real-browser test; only read after isolatedTestHarness validated the profile. */
export function testKhamsatBrowser(profile: string): { listUrl: string } | null {
  const file = join(profile, 'khamsat-browser-fixture.json')
  if (!existsSync(file)) return null
  const { listUrl } = JSON.parse(readFileSync(file, 'utf8')) as { listUrl?: unknown }
  return typeof listUrl === 'string' && /^http:\/\/127\.0\.0\.1:\d+\/requests$/.test(listUrl) ? { listUrl } : null
}
