import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fetchKhamsatRequests } from '../src/collector/khamsat.js'
import { browserExecutable } from '../src/main/extension/browsers.js'
import { browserEnvironment, classifyPage, KhamsatBrowser } from '../src/main/khamsatBrowser.js'
import { KHAMSAT_LINK_CONSENT, sanitizeKhamsatLinkAction } from '../src/shared/khamsatLink.js'
import { monitoringIssue, monitoringState, transportIssueCode } from '../src/shared/monitoring.js'

const LIST = 'https://khamsat.com/requests'

describe('Khamsat link page classification', () => {
  it('reads only the exact list address', () => {
    expect(classifyPage({ url: LIST, status: 200 }, LIST)).toBe('list')
    expect(classifyPage({ url: 'https://khamsat.com/requests/612704-x', status: 200 }, LIST)).toBe('waiting')
    expect(classifyPage({ url: 'https://khamsat.com/messages', status: 200 }, LIST)).toBe('waiting')
    expect(classifyPage({ url: 'https://khamsat.com.evil.example/requests', status: 200 }, LIST)).toBe('waiting')
  })
  it('stops for sign-in pages and blocks instead of retrying', () => {
    expect(classifyPage({ url: 'https://khamsat.com/login', status: 200 }, LIST)).toBe('signin')
    expect(classifyPage({ url: 'https://accounts.hsoub.com/login', status: 200 }, LIST)).toBe('signin')
    for (const status of [401, 403, 429]) expect(classifyPage({ url: LIST, status }, LIST)).toBe('blocked')
    expect(classifyPage({ url: LIST, status: 503 }, LIST)).toBe('error')
    expect(classifyPage({ url: LIST, status: 202 }, LIST)).toBe('waiting')
  })
})

describe('Khamsat link requests from the interface', () => {
  it('accepts linking only with the current consent and a supported browser', () => {
    expect(sanitizeKhamsatLinkAction({ action: 'connect', browser: 'edge', consent: KHAMSAT_LINK_CONSENT })).toEqual({ action: 'connect', browser: 'edge', consent: KHAMSAT_LINK_CONSENT })
    expect(sanitizeKhamsatLinkAction({ action: 'connect', browser: 'edge' })).toBeNull()
    expect(sanitizeKhamsatLinkAction({ action: 'connect', browser: 'firefox', consent: KHAMSAT_LINK_CONSENT })).toBeNull()
    expect(sanitizeKhamsatLinkAction({ action: 'erase' })).toBeNull()
    expect(sanitizeKhamsatLinkAction(null)).toBeNull()
  })
})

describe('sign-in as a monitoring issue', () => {
  it('is reported separately from a restriction', () => {
    expect(transportIssueCode({ ok: false, status: 200, error: 'signin-required' })).toBe('signin-required')
    expect(monitoringIssue('signin-required')).toBe('signin')
    expect(monitoringState({ enabled: true, paused: false, backoffUntil: 5, lastError: 'signin-required', lastSuccessAt: null, failures: 1 }, 1)).toBe('needs-review')
  })
  it('recognises the redirect to the sign-in page without an account', async () => {
    const page = (url: string): Response => { const response = new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }); Object.defineProperty(response, 'url', { value: url }); return response }
    expect((await fetchKhamsatRequests(undefined, async () => page('https://khamsat.com/login?next=/requests'))).error).toBe('signin-required')
    expect((await fetchKhamsatRequests(undefined, async () => page('https://accounts.hsoub.com/login'))).error).toBe('signin-required')
    expect((await fetchKhamsatRequests(undefined, async () => page(LIST))).ok).toBe(true)
  })
})

describe('starting the installed browser', () => {
  it('uses the program inside a macOS app and the path itself elsewhere', () => {
    expect(browserExecutable('chrome', 'darwin', '/Applications/Google Chrome.app')).toBe('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    expect(browserExecutable('edge', 'linux', '/usr/bin/microsoft-edge')).toBe('/usr/bin/microsoft-edge')
  })
  it('keeps Electron and AppImage settings away from the browser', () => {
    expect(browserEnvironment({ HOME: '/home/u', ELECTRON_RUN_AS_NODE: '1', APPDIR: '/tmp/.mount', PATH: '/tmp/.mount/usr/bin:/usr/bin', LD_LIBRARY_PATH: '/tmp/.mount/usr/lib' }))
      .toEqual({ HOME: '/home/u', APPDIR: '/tmp/.mount', PATH: '/usr/bin' })
  })
})

describe('stored link', () => {
  let root = ''
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'rased-khamsat-link-')) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })
  const open = (executable: string | undefined = '/browser'): KhamsatBrowser => new KhamsatBrowser({ dir: join(root, 'platform-browser'), changed: () => undefined, executable: () => executable, installed: () => ['chrome'] })
  const write = (value: unknown): void => { mkdirSync(join(root, 'platform-browser'), { recursive: true }); writeFileSync(join(root, 'platform-browser', 'link.json'), JSON.stringify(value)) }

  it('is off by default and never reads without a confirmed sign-in', async () => {
    expect(open().status()).toEqual({ state: 'unlinked', browser: null, installedBrowsers: ['chrome'] })
    expect((await open().read()).error).toBe('browser-not-ready')
    write({ version: 1, browser: 'chrome', sites: { khamsat: { consent: KHAMSAT_LINK_CONSENT, verified: false } } })
    expect(open().canRead).toBe(false)
    expect(open().status().state).toBe('signin-needed')
  })
  it('resumes a confirmed link and asks again after the consent text changes', () => {
    write({ version: 1, browser: 'chrome', sites: { khamsat: { consent: KHAMSAT_LINK_CONSENT, verified: true } } })
    expect(open().status().state).toBe('linked')
    expect(open().canRead).toBe(true)
    write({ version: 1, browser: 'chrome', sites: { khamsat: { consent: KHAMSAT_LINK_CONSENT - 1, verified: true } } })
    expect(open().status().state).toBe('unlinked')
  })
  it('reports a removed browser and refuses to link with it', () => {
    write({ version: 1, browser: 'edge', sites: { khamsat: { consent: KHAMSAT_LINK_CONSENT, verified: true } } })
    const browser = new KhamsatBrowser({ dir: join(root, 'platform-browser'), changed: () => undefined, executable: () => undefined, installed: () => [] })
    expect(browser.status().state).toBe('browser-missing')
    expect(browser.connect('edge')).toEqual({ ok: false, error: 'browser-missing' })
  })
  it('deletes only its own folder when unlinked', async () => {
    write({ version: 1, browser: 'chrome', sites: { khamsat: { consent: KHAMSAT_LINK_CONSENT, verified: true } } })
    writeFileSync(join(root, 'rased.db'), 'project data')
    const browser = open()
    await browser.disconnect()
    expect(browser.status().state).toBe('unlinked')
    expect(() => readFileSync(join(root, 'platform-browser', 'link.json'))).toThrow()
    expect(readFileSync(join(root, 'rased.db'), 'utf8')).toBe('project data')
  })
})
