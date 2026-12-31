// Khamsat shows its requests list only to signed-in visitors. The user signs in themselves in their own
// installed Chrome, Edge or Brave, running with a separate profile folder that belongs to RASED.
// - Sign-in runs as an ordinary browser window with no debugging connection.
// - Reading reuses that profile and loads one page, the requests list, over a private pipe (never a port).
// - RASED never reads passwords or cookies, never sends a form, and never disguises the browser.
// - A sign-in page or a block stops reading until the user acts.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { KHAMSAT_REQUESTS_URL, type KhamsatFetchResult } from '../collector/khamsat.js'
import { EXTENSION_BROWSERS, type ExtensionBrowser } from '../shared/extension/browsers.js'
import { KHAMSAT_LINK_CONSENT, type KhamsatLinkState, type KhamsatLinkStatus } from '../shared/khamsatLink.js'
import { browserExecutable, installedExtensionBrowsers } from './extension/browsers.js'

export const KHAMSAT_SIGNIN_REQUIRED = 'signin-required'
const MAX_HTML_LENGTH = 1024 * 1024
const START_TIMEOUT_MS = 30_000
const PAGE_TIMEOUT_MS = 25_000
const COMMAND_TIMEOUT_MS = 20_000
const CLOSE_TIMEOUT_MS = 8_000

const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const running = (child: ChildProcess): boolean => child.exitCode === null && child.signalCode === null
const exited = (child: ChildProcess): Promise<void> => running(child) ? new Promise(resolve => child.once('exit', () => resolve())) : Promise.resolve()
const exitsWithin = (child: ChildProcess, ms: number): Promise<boolean> => Promise.race([exited(child).then(() => true), delay(ms).then(() => false)])

/** Electron and AppImage variables would change how a separately installed browser starts. */
export function browserEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const clean = Object.fromEntries(Object.entries(env).filter(([name]) => !/^(ELECTRON_|CHROME_DESKTOP$)/i.test(name)))
  const mount = env.APPDIR
  if (mount) for (const name of ['LD_LIBRARY_PATH', 'PATH', 'XDG_DATA_DIRS', 'GSETTINGS_SCHEMA_DIR']) {
    const kept = clean[name]?.split(':').filter(part => part && !part.startsWith(mount)).join(':')
    if (kept) clean[name] = kept
    else delete clean[name]
  }
  return clean
}

function taskkill(child: ChildProcess, force: boolean): Promise<void> {
  return new Promise(resolve => execFile('taskkill', ['/PID', String(child.pid), ...(force ? ['/T', '/F'] : [])], { windowsHide: true }, () => resolve()))
}

/** Ask the browser to close so it can save the sign-in, then force it only if it ignores the request. */
async function closeBrowser(child: ChildProcess): Promise<void> {
  if (!running(child)) return
  if (process.platform === 'win32') await taskkill(child, false)
  else child.kill('SIGTERM')
  if (await exitsWithin(child, CLOSE_TIMEOUT_MS)) return
  if (process.platform === 'win32') await taskkill(child, true)
  else child.kill('SIGKILL')
  await exitsWithin(child, CLOSE_TIMEOUT_MS)
}

type Reply = { id?: number; result?: Record<string, unknown>; error?: { message?: string } }

class Session {
  private nextId = 0
  private buffer = ''
  private readonly waiting = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }>()
  private pageSession = ''
  constructor(readonly child: ChildProcess) {
    const output = child.stdio[4] as NodeJS.ReadableStream
    output.setEncoding('utf8')
    output.on('data', (chunk: string) => {
      this.buffer += chunk
      for (let end = this.buffer.indexOf('\0'); end >= 0; end = this.buffer.indexOf('\0')) {
        const raw = this.buffer.slice(0, end)
        this.buffer = this.buffer.slice(end + 1)
        let reply: Reply
        try { reply = JSON.parse(raw) as Reply } catch { continue }
        const pending = reply.id === undefined ? undefined : this.waiting.get(reply.id)
        if (!pending) continue
        this.waiting.delete(reply.id!)
        if (reply.error) pending.reject(new Error('browser-command-failed'))
        else pending.resolve(reply.result ?? {})
      }
    })
    const lost = (): void => {
      for (const pending of this.waiting.values()) pending.reject(new Error('browser-closed'))
      this.waiting.clear()
    }
    output.on('error', lost)
    ;(child.stdio[3] as NodeJS.WritableStream).on('error', lost)
    child.once('exit', lost)
    child.once('error', lost)
  }

  send(method: string, params: Record<string, unknown> = {}, onPage = false, timeoutMs = COMMAND_TIMEOUT_MS): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      if (!running(this.child)) { reject(new Error('browser-closed')); return }
      const id = ++this.nextId
      const timer = setTimeout(() => { this.waiting.delete(id); reject(new Error('timeout')) }, timeoutMs)
      this.waiting.set(id, {
        resolve: value => { clearTimeout(timer); resolve(value) },
        reject: error => { clearTimeout(timer); reject(error) }
      })
      ;(this.child.stdio[3] as NodeJS.WritableStream).write(JSON.stringify({ id, method, params, ...(onPage ? { sessionId: this.pageSession } : {}) }) + '\0')
    })
  }

  async attach(): Promise<void> {
    await this.send('Browser.getVersion', {}, false, START_TIMEOUT_MS)
    // Chromium accepts a hidden page only after a normal one has existed, so a minimized window
    // opens for a moment. If the browser refuses a hidden page, that window stays minimized instead.
    const starter = String((await this.send('Target.createTarget', { url: 'about:blank', newWindow: true, windowState: 'minimized', background: true })).targetId)
    try {
      this.pageSession = await this.attachTo(String((await this.send('Target.createTarget', { url: 'about:blank', hidden: true })).targetId))
      await this.send('Target.closeTarget', { targetId: starter })
    } catch (error) {
      if (!running(this.child)) throw error
      this.pageSession = await this.attachTo(starter)
    }
  }

  private async attachTo(targetId: string): Promise<string> {
    return String((await this.send('Target.attachToTarget', { targetId, flatten: true })).sessionId)
  }
}

interface PageState { url: string; ready: string; status: number; html: string }
/** On disk the browser is separate from its sites, so another platform can share the profile later without a new sign-in. */
interface StoredLink { version: 1; browser: ExtensionBrowser; sites: { khamsat: { consent: number; verified: boolean } } }
interface LinkFile { browser: ExtensionBrowser; consent: number; verified: boolean }

export interface KhamsatBrowserOptions {
  /** RASED's own folder for this feature. Nothing outside it is read, written or deleted. */
  dir: string
  changed: () => void
  /** Called when a new sign-in was confirmed by reading the list. */
  linked?: () => void
  listUrl?: string
  executable?: (browser: ExtensionBrowser) => string | undefined
  installed?: () => ExtensionBrowser[]
}

export class KhamsatBrowser {
  private link: LinkFile | null
  private phase: 'idle' | 'signing-in' | 'checking' | 'unlinking' = 'idle'
  private problem: 'signin' | 'blocked' | 'failed' | null = null
  private signIn: { child: ChildProcess; cancelled: boolean } | null = null
  private flow: Promise<void> | null = null
  private session: Session | null = null
  private opening: Promise<Session> | null = null
  private reading: Promise<KhamsatFetchResult> | null = null
  private closing: Promise<void> | null = null
  private disposed = false
  private readonly listUrl: string
  private readonly executable: (browser: ExtensionBrowser) => string | undefined

  constructor(private readonly options: KhamsatBrowserOptions) {
    this.listUrl = options.listUrl ?? KHAMSAT_REQUESTS_URL
    this.executable = options.executable ?? browserExecutable
    this.link = this.load()
  }

  status(): KhamsatLinkStatus {
    return { state: this.state(), browser: this.link?.browser ?? null, installedBrowsers: (this.options.installed ?? installedExtensionBrowsers)() }
  }

  /** The user linked an account and accepted the current text; it may still need attention. */
  get isLinked(): boolean { return this.link !== null }
  /** The list may be read now without asking the user for anything. */
  get canRead(): boolean { return !this.disposed && this.phase === 'idle' && this.problem !== 'signin' && this.problem !== 'blocked' && this.link?.verified === true }

  connect(browser: ExtensionBrowser): { ok: boolean; error?: string } {
    if (this.disposed || this.phase !== 'idle') return { ok: false, error: 'busy' }
    const executable = this.executable(browser)
    if (!executable) return { ok: false, error: 'browser-missing' }
    this.phase = 'signing-in'
    this.flow = this.runSignIn(browser, executable).catch(() => { this.problem = 'failed' }).finally(() => { this.phase = 'idle'; this.signIn = null; this.flow = null; this.options.changed() })
    this.options.changed()
    return { ok: true }
  }

  /** Close the sign-in window for the user; on macOS closing the window leaves the browser running. */
  async finish(): Promise<void> { if (this.signIn) await closeBrowser(this.signIn.child) }

  async cancel(): Promise<void> {
    if (!this.signIn) return
    this.signIn.cancelled = true
    await closeBrowser(this.signIn.child)
    await this.flow
  }

  /** Check again after a block or a failed check, without a new sign-in window. */
  retry(): { ok: boolean; error?: string } {
    if (this.disposed || this.phase !== 'idle' || !this.link) return { ok: false, error: 'busy' }
    this.phase = 'checking'
    this.flow = this.check().catch(() => { this.problem = 'failed' }).finally(() => { this.phase = 'idle'; this.flow = null; this.options.changed() })
    this.options.changed()
    return { ok: true }
  }

  async disconnect(): Promise<void> {
    await this.cancel()
    await this.flow
    if (this.phase !== 'idle') throw new Error('busy')
    // Stay "unlinking" until the sign-in is really gone; a failed deletion keeps the link visible.
    this.phase = 'unlinking'
    this.options.changed()
    try {
      await this.stop()
      await this.erase()
      this.problem = null
    } finally {
      this.link = this.load()
      this.phase = 'idle'
      this.options.changed()
    }
  }

  /** Close the background browser; the saved sign-in stays for next time. */
  stop(): Promise<void> {
    this.closing ??= this.closeSession().finally(() => { this.closing = null })
    return this.closing
  }

  private async closeSession(): Promise<void> {
    const session = this.session ?? await this.opening?.catch(() => null)
    this.session = null
    if (!session) return
    await session.send('Browser.close', {}, false, 5_000).catch(() => undefined)
    if (!await exitsWithin(session.child, CLOSE_TIMEOUT_MS)) await closeBrowser(session.child)
  }

  async dispose(): Promise<void> {
    this.disposed = true
    if (this.signIn) { this.signIn.cancelled = true; await closeBrowser(this.signIn.child) }
    await this.stop()
    await this.flow
  }

  read(signal?: AbortSignal): Promise<KhamsatFetchResult> {
    if (!this.canRead) return Promise.resolve({ ok: false, status: null, durationMs: 0, retryAfterMs: null, error: 'browser-not-ready' })
    return this.readOnce(signal)
  }

  private state(): KhamsatLinkState {
    if (this.phase !== 'idle') return this.phase
    if (!this.link) return this.problem === 'signin' || this.problem === 'failed' ? 'check-failed' : 'unlinked'
    if (!this.executable(this.link.browser)) return 'browser-missing'
    if (this.problem === 'blocked') return 'blocked'
    if (this.problem === 'signin') return 'signin-needed'
    return this.link.verified ? 'linked' : this.problem === 'failed' ? 'check-failed' : 'signin-needed'
  }

  private async runSignIn(browser: ExtensionBrowser, executable: string): Promise<void> {
    await this.stop()
    // Profiles are not interchangeable between browsers.
    if (this.link && this.link.browser !== browser) await this.erase()
    mkdirSync(this.options.dir, { recursive: true, mode: 0o700 })
    this.assertOwnFolder()
    this.problem = null
    this.save({ browser, consent: KHAMSAT_LINK_CONSENT, verified: this.link?.browser === browser && this.link.verified })
    const child = this.launch(executable, ['--new-window', this.listUrl], false)
    this.signIn = { child, cancelled: false }
    await exited(child)
    const cancelled = this.signIn.cancelled
    if (this.disposed) return
    if (cancelled) {
      if (!this.link?.verified) { this.link = null; await this.erase() }
      return
    }
    this.phase = 'checking'
    this.options.changed()
    await this.check()
  }

  private async check(): Promise<void> {
    this.problem = null
    // The first start after sign-in can be slow, so one failed load is not an answer yet.
    let result = await this.readOnce()
    if (!result.ok && !this.problem && !this.disposed) { await this.stop(); result = await this.readOnce() }
    if (this.disposed || !this.link) return
    if (result.ok) {
      this.save({ ...this.link, verified: true })
      this.options.linked?.()
    } else {
      this.problem ??= 'failed'
      await this.stop()
    }
  }

  private readOnce(signal?: AbortSignal): Promise<KhamsatFetchResult> {
    this.reading ??= this.loadRequests(signal).finally(() => { this.reading = null })
    return this.reading
  }

  private async loadRequests(signal?: AbortSignal): Promise<KhamsatFetchResult> {
    const started = Date.now()
    const failed = (error: string, status: number | null = null): KhamsatFetchResult => ({ ok: false, status, durationMs: Date.now() - started, retryAfterMs: null, error })
    let abort = (): void => undefined
    const aborted = new Promise<never>((_, reject) => { abort = () => reject(new Error('AbortError')) })
    aborted.catch(() => undefined)
    if (signal?.aborted) return failed('AbortError')
    signal?.addEventListener('abort', abort, { once: true })
    try {
      return await Promise.race([aborted, this.loadPage(failed)])
        .then(result => result.ok ? { ...result, durationMs: Date.now() - started } : result)
    } catch (error) {
      return failed(error instanceof Error ? error.message : 'browser-closed')
    } finally {
      signal?.removeEventListener('abort', abort)
    }
  }

  private async loadPage(failed: (error: string, status?: number | null) => KhamsatFetchResult): Promise<KhamsatFetchResult> {
    const session = await this.open()
    const { errorText } = await session.send('Page.navigate', { url: this.listUrl }, true)
    if (typeof errorText === 'string' && errorText && errorText !== 'net::ERR_ABORTED') return failed('network')
    const list = new URL(this.listUrl)
    // Page content is returned only from the exact list address; every other page yields its address alone.
    const expression = `(()=>{const l=location,list=l.origin===${JSON.stringify(list.origin)}&&l.pathname===${JSON.stringify(list.pathname)};`
      + `return{url:l.origin+l.pathname,ready:document.readyState,status:performance.getEntriesByType('navigation')[0]?.responseStatus??0,`
      + `html:list&&document.readyState!=='loading'?document.documentElement.outerHTML:''}})()`
    const deadline = Date.now() + PAGE_TIMEOUT_MS
    let last: PageState | null = null
    while (Date.now() < deadline) {
      let page: PageState | undefined
      try { page = ((await session.send('Runtime.evaluate', { expression, returnByValue: true }, true)).result as { value?: PageState } | undefined)?.value }
      catch (error) { if (error instanceof Error && error.message === 'browser-closed') throw error }
      if (page && page.ready !== 'loading' && /^https?:/.test(page.url)) {
        last = page
        const outcome = classifyPage(page, this.listUrl)
        if (outcome === 'signin') { this.signedOut(); return failed(KHAMSAT_SIGNIN_REQUIRED, page.status || null) }
        if (outcome === 'blocked') { this.problem = 'blocked'; void this.stop(); return failed(`HTTP ${page.status}`, page.status) }
        if (outcome === 'error') return failed(`HTTP ${page.status}`, page.status)
        if (outcome === 'list') {
          if (page.html.length > MAX_HTML_LENGTH) return failed('response too large', page.status || 200)
          return { ok: true, html: page.html, status: page.status || 200, durationMs: 0, retryAfterMs: null }
        }
      }
      await delay(300)
    }
    // Still on a verification page after a full wait: treat it as a block, never try to pass it.
    if (last?.status === 202) { this.problem = 'blocked'; void this.stop(); return failed('HTTP 202', 202) }
    return last ? failed('unexpected page', last.status || 200) : failed('timeout')
  }

  /** Remembered across restarts, so an expired sign-in is never shown as linked again. */
  private signedOut(): void {
    this.problem = 'signin'
    if (this.link?.verified) this.save({ ...this.link, verified: false })
    void this.stop()
  }

  private async open(): Promise<Session> {
    // Two browsers cannot share one profile: wait until the previous one is gone.
    await this.closing
    if (this.disposed) throw new Error('browser-closed')
    if (this.session && running(this.session.child)) return this.session
    this.opening ??= this.start().finally(() => { this.opening = null })
    return this.opening
  }

  private async start(): Promise<Session> {
    const executable = this.link && this.executable(this.link.browser)
    if (!executable) throw new Error('browser-missing')
    this.assertOwnFolder()
    const child = this.launch(executable, ['--no-startup-window', '--remote-debugging-pipe'], true)
    const session = new Session(child)
    child.once('exit', () => { if (this.session === session) this.session = null })
    try { await session.attach() }
    catch (error) { await closeBrowser(child); throw error }
    this.session = session
    return session
  }

  private launch(executable: string, args: string[], pipe: boolean): ChildProcess {
    const child = spawn(executable, ['--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--hide-crash-restore-bubble', `--user-data-dir=${join(this.options.dir, 'profile')}`, ...args], {
      env: browserEnvironment(process.env),
      stdio: pipe ? ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] : 'ignore'
    })
    // A failed start emits only "error"; report it as an exit so nothing waits forever.
    child.once('error', () => { if (child.pid === undefined) child.emit('exit', 1, null) })
    return child
  }

  private get file(): string { return join(this.options.dir, 'link.json') }

  private load(): LinkFile | null {
    try {
      const value = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<StoredLink>
      const site = value.sites?.khamsat
      const browser = EXTENSION_BROWSERS.find(item => item === value.browser)
      return value.version === 1 && browser && site?.consent === KHAMSAT_LINK_CONSENT ? { browser, consent: site.consent, verified: site.verified === true } : null
    } catch { return null }
  }

  private save(link: LinkFile): void {
    const stored: StoredLink = { version: 1, browser: link.browser, sites: { khamsat: { consent: link.consent, verified: link.verified } } }
    writeFileSync(this.file, JSON.stringify(stored), { mode: 0o600 })
    this.link = link
  }

  private assertOwnFolder(): void {
    const entry = lstatSync(this.options.dir)
    if (entry.isSymbolicLink() || !entry.isDirectory()) throw new Error('unsafe-browser-folder')
  }

  private async erase(): Promise<void> {
    if (!existsSync(this.options.dir)) return
    this.assertOwnFolder()
    // Windows can hold profile files for a moment after the browser exits.
    // The profile goes first, so link.json never disappears while a sign-in is still on disk.
    for (const path of [join(this.options.dir, 'profile'), this.options.dir]) await rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  }
}

export function classifyPage(page: { url: string; status: number }, listUrl: string): 'list' | 'signin' | 'blocked' | 'error' | 'waiting' {
  const url = new URL(page.url), list = new URL(listUrl)
  if ([401, 403, 429].includes(page.status)) return 'blocked'
  if (page.status >= 400) return 'error'
  if (url.hostname === 'accounts.hsoub.com' || (url.origin === list.origin && /^\/login(?:\/|$)/.test(url.pathname))) return 'signin'
  // 202 is a verification step that a normal browser may finish by itself.
  if (page.status === 202) return 'waiting'
  return url.origin === list.origin && url.pathname === list.pathname ? 'list' : 'waiting'
}
