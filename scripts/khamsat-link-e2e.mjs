// Real RASED window + a real installed Chrome/Edge/Brave against a loopback copy of the sign-in flow.
// No Khamsat request, account or OS clipboard. Opens browser windows for about half a minute.
// Run: npm run test:khamsat-link  (add --browser=edge to choose one)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, electronPath, evaluate, eventually, newProfile, pageWs, parseArgs, sleep, startApp, stopApp } from './cdp-tools.mjs'

const args = parseArgs(process.argv.slice(2)), port = Number(args.port ?? 9517)
const exe = args.exe ?? electronPath(), app = args.app === '' ? '' : args.app ?? 'out/main/index.js'
const shots = resolve(args.output ?? '.local/khamsat-link-e2e', 'screenshots')
mkdirSync(shots, { recursive: true })
const profile = newProfile(), folder = join(profile, 'platform-browser')

let mode = 'ok', ids = [900201], listHits = 0
const row = id => `<li class="row-item" id="request-${id}"><h3 class="row-name topic-title"><a href="/requests/${id}-sample">Synthetic request ${id}</a></h3><time datetime="${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}">now</time></li>`
const server = createServer((req, res) => {
  const html = body => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(`<!doctype html><title>Synthetic</title>${body}`) }
  // The page signs in by itself, standing in for the person.
  if (req.url === '/login') return html(mode === 'expired' ? '<h1>Sign in</h1>' : '<h1>Sign in</h1><script>setTimeout(()=>{document.cookie="s=1;path=/;max-age=9999";location="/requests"},400)</script>')
  if (req.url !== '/requests') { res.statusCode = 404; return res.end() }
  if (mode === 'blocked') { res.statusCode = 403; return html('<h1>Blocked</h1>') }
  if (mode === 'expired' || !/\bs=1/.test(req.headers.cookie ?? '')) { res.statusCode = 302; res.setHeader('location', '/login'); return res.end() }
  listHits++
  html(`<ol class="rows topic-list" id="requests">${ids.map(row).join('')}</ol>`)
}).listen(0, '127.0.0.1')
await new Promise(done => server.once('listening', done))
writeFileSync(join(profile, 'khamsat-browser-fixture.json'), JSON.stringify({ listUrl: `http://127.0.0.1:${server.address().port}/requests` }))

const db = new DatabaseSync(join(profile, 'rased.db')), migrations = [...readFileSync('src/storage/migrations.ts', 'utf8').matchAll(/\/\* \d+ \*\/ `([\s\S]*?)`/g)]
for (const migration of migrations) db.exec(migration[1])
db.exec('PRAGMA user_version=' + migrations.length)
db.prepare("INSERT INTO settings VALUES('app',?)").run(JSON.stringify({ language: 'en', mostaqlEnabled: false, khamsatEnabled: true, nafezlyEnabled: false, kafEnabled: false }))
db.close()

let child, ws, passed = 0
const check = (label, condition) => { assert.ok(condition, label); passed++; console.log('PASS ' + label) }
const ev = expression => evaluate(ws, expression)
const invoke = (method, ...values) => ev(`window.rased.${method}(${values.map(value => JSON.stringify(value)).join(',')})`)
const link = async () => (await invoke('getKhamsatLink')).state
const reaches = state => eventually(link, value => value === state, 60000)
const click = action => ev(`document.querySelector('[data-link-action=${action}]').click()`)
const trace = () => existsSync(join(profile, 'test-trace.jsonl')) ? readFileSync(join(profile, 'test-trace.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : []
const shot = async name => writeFileSync(join(shots, name + '.png'), Buffer.from((await call(ws, 'Page.captureScreenshot', { format: 'png' })).data, 'base64'))
/** Browser processes that still use this test's profile folder. */
const browsersLeft = () => {
  try {
    const list = process.platform === 'win32'
      ? execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe' OR Name='brave.exe'\" | ForEach-Object { $_.CommandLine }"], { encoding: 'utf8', maxBuffer: 1 << 26 })
      : execFileSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf8', maxBuffer: 1 << 26 })
    return list.split('\n').filter(line => line.includes('--user-data-dir=' + join(folder, 'profile'))).length
  } catch { return -1 }
}
const windowsShown = () => Number(execFileSync('powershell', ['-NoProfile', '-Command', `$ids = Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'chrome.exe','msedge.exe','brave.exe' -and $_.CommandLine -like '*${join(folder, 'profile')}*' } | ForEach-Object { $_.ProcessId }; if (-not $ids) { 'none' } else { @(Get-Process -Id $ids | Where-Object { $_.MainWindowHandle -ne 0 }).Count }`], { encoding: 'utf8' }).trim())
async function boot() {
  child = startApp({ exe, app, profile, port, captureOutput: true })
  const capture = chunk => appendFileSync(join(profile, 'electron-output.log'), chunk)
  child.stdout.on('data', capture); child.stderr.on('data', capture)
  ws = await pageWs(port)
  await eventually(() => ev('document.querySelector(".splash")?.dataset.phase === "ready" || !!document.querySelector(".sidebar")'), Boolean, 20000)
  await ev('document.querySelector(".splash-enter")?.click()')
  await eventually(() => ev('!!document.querySelector(".sidebar")'))
  await ev('location.hash="#/settings/watching"')
  await eventually(() => ev('!!document.querySelector("[data-khamsat-link]")'))
  await ev('document.querySelector("[data-source=khamsat]").scrollIntoView({block:"start"})')
}

try {
  await boot()
  const { installedBrowsers } = await invoke('getKhamsatLink')
  const browser = args.browser ?? installedBrowsers[0]
  assert.ok(browser && installedBrowsers.includes(browser), 'an installed Chrome, Edge or Brave is required')
  console.log('Browser: ' + browser)
  check('linking is off by default and creates no browser folder', await link() === 'unlinked' && !existsSync(folder))
  check('linking without the current consent is refused', !(await invoke('khamsatLinkAction', { action: 'connect', browser })).ok && await link() === 'unlinked')

  await click('connect')
  await eventually(() => ev('!!document.querySelector(".khamsat-link-dialog")'))
  check('the notice blocks sign-in until it is accepted', await ev('document.querySelector(".khamsat-link-dialog .btn.primary").disabled'))
  await shot('en-consent')
  await ev(`(()=>{const s=document.querySelector('.khamsat-link-dialog select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,${JSON.stringify(browser)});s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.khamsat-link-accept input').click()})()`)
  await eventually(() => ev('!document.querySelector(".khamsat-link-dialog .btn.primary").disabled'))
  await ev('document.querySelector(".khamsat-link-dialog .btn.primary").click()')
  await reaches('signing-in')
  await eventually(() => listHits > 0, Boolean, 60000)
  await sleep(800)
  await shot('en-signing-in')
  await click('finish')
  await reaches('linked')
  check('a confirmed sign-in links the account', true)
  await shot('en-linked')
  await eventually(() => browsersLeft() === 0, Boolean, 20000)
  check('linking while monitoring is paused leaves no browser running', true)

  await invoke('resumeKhamsat')
  await eventually(async () => !!(await invoke('getKhamsatHealth')).lastSuccessAt, Boolean, 60000)
  check('the first read is a silent baseline', !trace().some(event => event.kind === 'toast'))
  check('the list is never requested outside the linked browser', !trace().some(event => event.kind === 'fetch' && String(event.data).includes('khamsat.com')))
  const next = Date.parse((await invoke('getKhamsatHealth')).nextAttemptAt) - Date.now()
  check('a linked account is read about once a minute', next > 45_000 && next <= 70_000)

  if (process.platform === 'win32') check('the background browser shows no window', windowsShown() === 0)
  await invoke('pauseKhamsat')
  await eventually(() => browsersLeft() === 0, Boolean, 20000)
  check('pausing closes the browser', true)
  ids = [900202, 900201]
  await invoke('resumeKhamsat')
  await eventually(() => trace().some(event => event.kind === 'toast'), Boolean, 60000)
  check('a new request sends one alert after the browser restarts', trace().filter(event => event.kind === 'toast').length === 1)

  process.kill(child.pid, 'SIGKILL')
  await eventually(() => browsersLeft() === 0, Boolean, 20000)
  check('no browser stays behind if RASED is killed', true)
  await stopApp(child)
  await boot()
  check('the link survives a restart', await link() === 'linked')

  mode = 'expired'
  await invoke('resumeKhamsat')
  await reaches('signin-needed')
  const hits = trace().filter(event => event.kind === 'khamsat-attention').length
  await invoke('pauseKhamsat'); await invoke('resumeKhamsat'); await sleep(1500)
  check('an expired sign-in warns once and stops reading', hits === 1 && trace().filter(event => event.kind === 'khamsat-attention').length === 1)
  check('no next check is promised while the user must act', (await invoke('getKhamsatHealth')).nextAttemptAt === null)
  await stopApp(child); await boot()
  check('an expired sign-in is still shown after a restart', await link() === 'signin-needed')
  await invoke('resumeKhamsat')
  check('the saved requests stay after the sign-in expires', (await invoke('getProjectCount', {})).total === 2)
  await shot('en-signin-needed')

  mode = 'ok'
  await invoke('khamsatLinkAction', { action: 'connect', browser, consent: 1 })
  await reaches('signing-in'); await sleep(2500); await click('finish')
  await reaches('linked')
  await eventually(async () => (await invoke('getKhamsatHealth')).state === 'watching', Boolean, 60000)
  check('signing in again resumes monitoring at once', true)

  mode = 'blocked'
  await invoke('pauseKhamsat'); await invoke('resumeKhamsat')
  await reaches('blocked')
  check('a block stops reading and closes the browser', await eventually(() => browsersLeft() === 0, Boolean, 20000))
  const report = JSON.stringify(await invoke('getKhamsatHealth'))
  check('health carries no page address or folder', !report.includes('127.0.0.1') && !report.includes('platform-browser'))

  await invoke('updateSettings', { language: 'ar' })
  await eventually(() => ev('document.documentElement.dir === "rtl"'))
  await sleep(300); await shot('ar-blocked')
  await click('disconnect')
  await eventually(() => ev('!!document.querySelector(".dialog .btn.danger")'))
  await ev('document.querySelector(".dialog .btn.danger").click()')
  await reaches('unlinked')
  check('unlinking deletes the browser folder', !existsSync(folder))
  await shot('ar-unlinked')
  await click('connect')
  await eventually(() => ev('!!document.querySelector(".khamsat-link-dialog")'))
  check('the Arabic notice fits the window', await ev('(()=>{const d=document.querySelector(".khamsat-link-dialog");return d.scrollWidth<=d.clientWidth+1})()'))
  await shot('ar-consent')
  console.log(`\n${passed} checks passed`)
} catch (error) {
  console.error('Link state:', await link().catch(() => 'unavailable'), '| mode:', mode, '| list hits:', listHits, '| browsers:', browsersLeft())
  throw error
} finally {
  await stopApp(child)
  await eventually(() => browsersLeft() <= 0, Boolean, 10000).catch(() => undefined)
  server.close(); server.closeAllConnections()
}
