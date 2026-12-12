/* global chrome */
// Upgrade an isolated Quick Apply profile using Chromium and the real Windows native helpers.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmdirSync, rmSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'

assert.equal(process.platform, 'win32', 'Quick Apply upgrade testing requires Windows')

const repo = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)
const hostName = 'com.rased.quick_apply_upgrade_test'
const { values } = parseArgs({ options: { from: { type: 'string' } } })
const git = (args, stdio = 'pipe') => execFileSync('git', args, {
  cwd: repo, stdio, encoding: 'utf8', windowsHide: true, timeout: 300_000
})

const EXTENSION_IDENTITY = 'src/shared/extension/identity.ts'
const extensionVersionAt = ref => {
  try { return /EXTENSION_VERSION = '([^']+)'/.exec(git(['show', `${ref}:${EXTENSION_IDENTITY}`]))?.[1] ?? null } catch { return null }
}

// The newest older release whose bundled extension differs from this tree, so a patch
// release that keeps the extension still exercises the reload after an extension update.
function previousRelease() {
  const version = /^(\d+)\.(\d+)\.(\d+)/.exec(require('../package.json').version)
  assert.ok(version, 'package.json must have a release version')
  const current = /EXTENSION_VERSION = '([^']+)'/.exec(readFileSync(join(repo, EXTENSION_IDENTITY), 'utf8'))?.[1]
  const tags = git(['tag', '--merged', 'HEAD', '--sort=-version:refname']).split(/\r?\n/)
  return tags.find(tag => {
    if (current && extensionVersionAt(tag) === current) return false
    const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag)
    if (!match) return false
    for (const index of [1, 2, 3]) {
      const difference = Number(match[index]) - Number(version[index])
      if (difference) return difference < 0
    }
    // The next-release branch can still have the version of the latest tag.
    return true
  })
}

const tag = values.from ?? process.env.RASED_UPGRADE_FROM ?? previousRelease()
assert.ok(tag, 'No older release tag found. Fetch the release tags or pass --from <tag>.')
const tagRef = 'refs/tags/' + tag
git(['show-ref', '--verify', tagRef])

async function bundle(tree, outfile, current = false) {
  const contents = [
    "export { ExtensionBroker } from './src/main/extension/broker.ts'",
    "export { openDatabase } from './src/storage/db.ts'",
    "export { defaultSettings } from './src/shared/types.ts'",
    "export { EXTENSION_ID } from './src/shared/extension/identity.ts'"
  ]
  if (current) contents.push("export { browserRegistryKey } from './src/main/extension/browsers.ts'")
  await build({
    stdin: { contents: contents.join('\n'), resolveDir: tree },
    bundle: true, platform: 'node', format: 'cjs', outfile
  })
  return require(outfile)
}

function runBuild(tree, script, env = process.env) {
  execFileSync(process.execPath, [join(tree, 'scripts', script)], {
    cwd: tree, env, stdio: 'inherit', windowsHide: true, timeout: 300_000
  })
}

function registryHas(key) {
  const result = spawnSync('reg.exe', ['query', key], { windowsHide: true, stdio: 'ignore' })
  if (result.error) throw result.error
  return result.status === 0
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function waitFor(predicate, description, timeout = 20_000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await predicate()) return
    await delay(200)
  }
  throw Error('Timed out waiting for ' + description + (newBroker ? ' status=' + JSON.stringify(newBroker.status()) : ''))
}

const html = `<!doctype html>
<meta charset="utf-8">
<div><span>الميزانية</span><span>$25 - $50</span></div>
<div><span>مدة التنفيذ</span><span>5 أيام</span></div>
<form onsubmit="window.submissions=1;event.preventDefault()">
  <input id="bid__period" type="number" min="1" max="365" step="1">
  <input id="bid__cost" type="number" min="1" step="1">
  <textarea id="bid__details"></textarea>
  <button>Submit</button>
</form>`
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const hostHash = assets => JSON.parse(readFileSync(join(assets, 'chrome-bridge', 'metadata.json'), 'utf8')).sha256
const extensionVersion = folder => JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).version
const noBrowserLaunch = async () => { throw Error('The fixture must use its existing Chromium profile') }
function check(description, result) {
  assert.ok(result, description)
  console.log('PASS ' + description)
}

const tempParent = realpathSync(tmpdir())
const root = mkdtempSync(join(tempParent, 'rased-quick-apply-upgrade-'))
const oldTree = join(root, 'previous')
const oldModules = join(oldTree, 'node_modules')
const link = join(root, 'link')
const dbPath = join(root, 'rased.db')
const helper = join(link, 'bridge', 'rased-chrome-host.exe')
const oldAssets = join(root, 'assets-old')
const newAssets = join(root, 'assets-new')
let worktreeAdded = false
let junctionAdded = false
let registryKeys = []
let browser, oldBroker, newBroker, db
let posts = 0

async function launchBrowser(folder) {
  browser = await chromium.launchPersistentContext(join(root, 'chrome'), {
    executablePath: process.env.RASED_TEST_CHROME || chromium.executablePath(),
    headless: true,
    env: { ...process.env, PATH: join(process.env.SystemRoot, 'System32') },
    args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
    ignoreDefaultArgs: ['--disable-extensions']
  })
  await browser.route('https://mostaql.com/**', route => {
    if (route.request().method() !== 'GET') posts++
    return route.fulfill({ contentType: 'text/html', body: html })
  })
}

try {
  console.log(`Testing Quick Apply upgrade from ${tag}`)
  git(['worktree', 'add', '--detach', oldTree, tagRef], 'inherit')
  worktreeAdded = true
  symlinkSync(join(repo, 'node_modules'), oldModules, 'junction')
  junctionAdded = true
  runBuild(oldTree, 'build-native-host.mjs')
  for (const [tree, assets] of [[oldTree, oldAssets], [repo, newAssets]]) {
    cpSync(join(tree, 'resources', 'chrome-bridge'), join(assets, 'chrome-bridge'), { recursive: true })
    runBuild(tree, 'build-extension.mjs', {
      ...process.env, RASED_EXTENSION_HOST: hostName, RASED_EXTENSION_OUTPUT: join(assets, 'chrome-extension')
    })
  }
  const Old = await bundle(oldTree, join(root, 'old.cjs'))
  const New = await bundle(repo, join(root, 'new.cjs'), true)
  const keys = ['chrome', 'edge', 'brave'].map(browser => New.browserRegistryKey(browser, hostName))
  assert.ok(!keys.some(registryHas), 'The test-only host is already registered')
  registryKeys = keys
  const oldHostSha = hostHash(oldAssets)
  const newHostSha = hostHash(newAssets)
  const helperChanged = oldHostSha !== newHostSha
  if (!helperChanged) console.log(`The native helper is unchanged since ${tag}.`)
  const oldExtension = join(oldAssets, 'chrome-extension'), newExtension = join(newAssets, 'chrome-extension')
  const oldVersion = extensionVersion(oldExtension), newVersion = extensionVersion(newExtension)
  assert.notEqual(oldVersion, newVersion, 'Choose a release tag with an older extension version')

  const quickApply = { enabled: true, template: 'Upgrade fixture — never submit', budgetPositionPercent: 50, extraDays: 1 }
  const oldSettings = { ...Old.defaultSettings(), quickApply }
  db = Old.openDatabase(dbPath)
  oldBroker = new Old.ExtensionBroker(db, link, oldAssets, () => oldSettings, () => {}, noBrowserLaunch, hostName)
  await oldBroker.start()
  await oldBroker.prepare()
  check(`${tag} installed its helper`, sha(helper) === oldHostSha)
  check(`${tag} installed its extension`, extensionVersion(oldBroker.setup.folder) === oldVersion)
  const tokenPath = join(link, 'bridge-token')
  const oldToken = readFileSync(tokenPath, 'utf8')

  await launchBrowser(oldBroker.setup.folder)
  const popup = await browser.newPage()
  await popup.goto(`chrome-extension://${Old.EXTENSION_ID}/popup.html`)
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker')
  // Delay extension-created navigation until Playwright can intercept the fixture tab.
  await worker.evaluate(() => {
    const { tabs } = globalThis.chrome
    const create = tabs.create.bind(tabs)
    tabs.create = async options => {
      if (!options.url?.startsWith('https://')) return create(options)
      const tab = await create({ ...options, url: 'about:blank' })
      await new Promise(resolve => setTimeout(resolve, 400))
      return tabs.update(tab.id, { url: options.url })
    }
  })
  await waitFor(() => popup.locator('#pair').isEnabled(), 'the Pair button')
  await popup.locator('#pair').click()
  await waitFor(() => oldBroker.status().pairing.length === 1, 'the pairing request')
  const { id: pairedId, code } = oldBroker.status().pairing[0]
  check(`${tag} pairing approved`, oldBroker.approve(pairedId, code, 'Upgrade profile'))
  await waitFor(() => oldBroker.status().clients.some(client => client.connected), 'the old helper connection')
  const insert = db.prepare(`INSERT INTO projects
    (id, source, external_id, url, title, first_seen_at, last_seen_at, discovery_kind, created_at, updated_at)
    VALUES (?, 'mostaql', ?, ?, ?, 'now', 'now', 'initial', 'now', 'now')`)
  insert.run(1, '1', 'https://mostaql.com/project/1', 'Fixture 1')
  insert.run(2, '2', 'https://mostaql.com/project/2', 'Fixture 2')
  check(`${tag} Quick Apply starts before the upgrade`, (await oldBroker.quick(1)).ok)
  await waitFor(() => oldBroker.status().lastJob?.phase === 'ready', 'the old Quick Apply form fill')

  // Keep the browser and installed extension open, just as during an app update.
  oldBroker.dispose()
  oldBroker = undefined
  db.close()
  db = undefined
  await delay(1500)
  db = New.openDatabase(dbPath)
  const newSettings = { ...New.defaultSettings(), quickApply, extensionBrowser: 'chrome' }
  newBroker = new New.ExtensionBroker(db, link, newAssets, () => newSettings, () => {}, noBrowserLaunch, hostName)
  // Start the new broker without Prepare, which would reinstall the extension.
  await newBroker.start()
  if (helperChanged) {
    await waitFor(() => sha(helper) === newHostSha, 'automatic helper replacement', 150_000)
    console.log(`PASS The current version replaced the ${tag} helper automatically`)
  }
  await waitFor(() => !newBroker.status().error, 'the setup error to clear', 70_000)
  const newToken = readFileSync(tokenPath, 'utf8')
  check('Transport token matches the helper update state', /^[a-f0-9]{64}$/.test(newToken) && (newToken !== oldToken) === helperChanged)
  check('Helper config carries the current token', JSON.parse(readFileSync(join(link, 'bridge', 'host-config.json'), 'utf8')).token === newToken)
  check('Chrome remains registered without pressing Prepare', newBroker.status().registered && newBroker.status().installed)
  check('The installed manifest and extension files refreshed automatically',
    extensionVersion(newBroker.setup.folder) === newVersion &&
    ['metadata.json', 'background.js', 'content.js'].every(file => sha(join(newBroker.setup.folder, file)) === sha(join(newExtension, file))))
  // The installed extension retries Native Messaging on its own.
  await waitFor(() => newBroker.status().clients.some(client => client.connected), 'automatic reconnection', 120_000)
  const { clients, pairing } = newBroker.status()
  check('The still-loaded extension reconnects without re-pairing and is marked outdated',
    clients.length === 1 && clients[0].id === pairedId && clients[0].connected && clients[0].version === oldVersion && clients[0].outdated && pairing.length === 0)
  check('Fixed-price Quick Apply works before reloading the extension', (await newBroker.quick(2)).ok)
  await waitFor(() => newBroker.status().lastJob?.phase === 'ready', 'the post-upgrade fixed-price form fill')
  const page = browser.pages().find(page => page.url() === 'https://mostaql.com/project/2')
  check('The form contains the Quick Apply template', page && await page.locator('#bid__details').inputValue() === quickApply.template)
  check('No offers submitted', posts === 0 && await page.evaluate(() => !globalThis.submissions))

  // Press Reload, as the user does on the extensions page: Chrome re-reads the refreshed files
  // (a plain browser restart can keep running the cached service worker) and keeps extension storage.
  const extensionsPage = await browser.newPage()
  await extensionsPage.goto('chrome://extensions/')
  // Users reload from the extensions page in Developer mode; without it Chromium disables a reloaded unpacked extension.
  await extensionsPage.evaluate(async id => {
    await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })
    await chrome.developerPrivate.reload(id, { failQuietly: true })
  }, New.EXTENSION_ID)
  await extensionsPage.close()
  const reloadedPopup = await browser.newPage()
  await waitFor(async () => {
    try { await reloadedPopup.goto(`chrome-extension://${New.EXTENSION_ID}/popup.html`); return true } catch { return false }
  }, 'the extension to come back after Reload')
  await waitFor(() => {
    const { clients, pairing, selectedId } = newBroker.status()
    return clients.length === 1 && selectedId === pairedId && pairing.length === 0 &&
      clients[0].id === pairedId && clients[0].connected && clients[0].version === newVersion && !clients[0].outdated
  }, 'the reloaded extension to reconnect with its original pairing')
  console.log('PASS The reloaded extension reconnected with the new version and is no longer outdated')
  console.log('QUICK APPLY UPGRADE PASSED')
} finally {
  // Try each cleanup even if an earlier cleanup fails.
  const cleanup = async action => {
    try {
      await action()
    } catch (error) {
      console.error('Upgrade fixture cleanup failed:', error)
      process.exitCode = 1
    }
  }
  const verifyTempRoot = () => {
    assert.equal(dirname(root), tempParent)
    assert.ok(basename(root).startsWith('rased-quick-apply-upgrade-'))
    assert.equal(realpathSync(root), root)
  }
  await cleanup(() => browser?.close())
  await cleanup(() => oldBroker?.dispose())
  await cleanup(() => newBroker?.dispose())
  await cleanup(() => db?.close())
  for (const key of registryKeys) {
    await cleanup(() => {
      if (registryHas(key)) execFileSync('reg.exe', ['delete', key, '/f'], { windowsHide: true })
    })
  }
  await cleanup(() => {
    // Remove the junction itself before Git removes any worktree files.
    if (junctionAdded) rmdirSync(oldModules)
  })
  await cleanup(() => {
    verifyTempRoot()
    if (worktreeAdded) {
      assert.equal(realpathSync(oldTree), oldTree)
      git(['worktree', 'remove', '--force', oldTree], 'inherit')
    }
  })
  await cleanup(() => {
    verifyTempRoot()
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  })
}
