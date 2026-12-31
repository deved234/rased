import { execFile, spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'
import { promisify } from 'node:util'
import { EXTENSION_BROWSERS, type ExtensionBrowser } from '../../shared/extension/browsers.js'

const browsers = {
  chrome: {
    windowsVendor: ['Google', 'Chrome'],
    windowsExe: 'chrome.exe',
    macApp: 'Google Chrome',
    macConfig: 'Google/Chrome',
    linuxConfig: 'google-chrome',
    linuxNames: ['google-chrome-stable', 'google-chrome'],
    linuxOpt: '/opt/google/chrome/chrome'
  },
  edge: {
    windowsVendor: ['Microsoft', 'Edge'],
    windowsExe: 'msedge.exe',
    macApp: 'Microsoft Edge',
    macConfig: 'Microsoft Edge',
    linuxConfig: 'microsoft-edge',
    linuxNames: ['microsoft-edge-stable', 'microsoft-edge'],
    linuxOpt: '/opt/microsoft/msedge/msedge'
  },
  brave: {
    windowsVendor: ['BraveSoftware', 'Brave-Browser'],
    windowsExe: 'brave.exe',
    macApp: 'Brave Browser',
    macConfig: 'BraveSoftware/Brave-Browser',
    linuxConfig: 'BraveSoftware/Brave-Browser',
    linuxNames: ['brave-browser', 'brave-browser-stable', 'brave'],
    linuxOpt: '/opt/brave.com/brave/brave'
  }
}

export function browserRegistryKey(browser: ExtensionBrowser, hostName: string): string {
  return win32.join('HKCU', 'Software', ...browsers[browser].windowsVendor, 'NativeMessagingHosts', hostName)
}

export function nativeHostsDirectory(
  browser: ExtensionBrowser,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir()
): string | null {
  if (platform === 'darwin') return posix.join(home, 'Library', 'Application Support', browsers[browser].macConfig, 'NativeMessagingHosts')
  if (platform === 'linux') {
    const xdg = env.XDG_CONFIG_HOME
    const base = xdg && posix.isAbsolute(xdg) ? xdg : posix.join(home, '.config')
    return posix.join(base, browsers[browser].linuxConfig, 'NativeMessagingHosts')
  }
  return null
}

export function extensionsPage(browser: ExtensionBrowser): string {
  return `${browser}://extensions/`
}

type CandidateKind = 'file' | 'directory' | 'executable'

function candidateExists(path: string, kind: CandidateKind): boolean {
  try {
    if (kind === 'executable') accessSync(path, constants.X_OK)
    const stat = statSync(path)
    return kind === 'directory' ? stat.isDirectory() : stat.isFile()
  } catch { return false }
}

export function findBrowser(
  browser: ExtensionBrowser,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
  exists: (path: string, kind: CandidateKind) => boolean = candidateExists
): string | undefined {
  const entry = browsers[browser]
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES ?? 'C:\\Program Files', env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', env.LOCALAPPDATA ?? '']
    return roots.map(root => win32.join(root, ...entry.windowsVendor, 'Application', entry.windowsExe)).find(path => exists(path, 'file'))
  }
  if (platform === 'darwin') {
    return ['/Applications', posix.join(home, 'Applications')].map(dir => posix.join(dir, `${entry.macApp}.app`)).find(path => exists(path, 'directory'))
  }
  if (platform === 'linux') {
    const dirs = (env.PATH ?? '').split(posix.delimiter).filter(Boolean)
    const candidates = entry.linuxNames.flatMap(name => [...dirs.map(dir => posix.resolve(dir, name)), posix.join('/usr/bin', name)])
    return [...candidates, entry.linuxOpt].find(path => exists(path, 'executable'))
  }
}

/** The program to start directly. On macOS findBrowser returns the .app folder, not the program inside it. */
export function browserExecutable(browser: ExtensionBrowser, platform: NodeJS.Platform = process.platform, found: string | undefined = findBrowser(browser)): string | undefined {
  return found && platform === 'darwin' ? posix.join(found, 'Contents', 'MacOS', browsers[browser].macApp) : found
}

export function installedExtensionBrowsers(): ExtensionBrowser[] {
  return EXTENSION_BROWSERS.filter(browser => !!findBrowser(browser))
}

const exec = promisify(execFile)

export async function launchBrowser(browser: ExtensionBrowser, url = 'about:blank'): Promise<void> {
  const executable = findBrowser(browser)
  if (!executable) throw Error('browser-unavailable')
  if (process.platform === 'darwin') {
    await exec('open', ['-a', browsers[browser].macApp, url]).catch(() => { throw Error('browser-unavailable') })
    return
  }
  const child = spawn(executable, [url], { detached: true, windowsHide: true, stdio: 'ignore' })
  await new Promise<void>((resolve, reject) => {
    child.once('error', () => reject(Error('browser-unavailable')))
    child.once('spawn', () => { child.unref(); resolve() })
  })
}
