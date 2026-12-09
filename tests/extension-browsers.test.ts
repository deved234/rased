import { describe, expect, it } from 'vitest'
import { browserRegistryKey, extensionsPage, findBrowser, nativeHostsDirectory } from '../src/main/extension/browsers.js'
import { resolveExtensionBrowser, type ExtensionBrowser } from '../src/shared/extension/browsers.js'
import { sanitizeSettings } from '../src/shared/types.js'

const host = 'com.rased.quick_apply'
const paths = [
  ['chrome', 'Google\\Chrome', 'Google/Chrome', 'google-chrome', 'chrome.exe', 'Google Chrome', 'google-chrome-stable', '/opt/google/chrome/chrome'],
  ['edge', 'Microsoft\\Edge', 'Microsoft Edge', 'microsoft-edge', 'msedge.exe', 'Microsoft Edge', 'microsoft-edge-stable', '/opt/microsoft/msedge/msedge'],
  ['brave', 'BraveSoftware\\Brave-Browser', 'BraveSoftware/Brave-Browser', 'BraveSoftware/Brave-Browser', 'brave.exe', 'Brave Browser', 'brave-browser', '/opt/brave.com/brave/brave']
] as const

describe.each(paths)('%s', (browser, registryVendor, macConfig, linuxConfig, exe, appName, linuxName, opt) => {
  it('uses the browser’s per-user registration paths and extensions page', () => {
    expect(browserRegistryKey(browser, host)).toBe(`HKCU\\Software\\${registryVendor}\\NativeMessagingHosts\\${host}`)
    expect(nativeHostsDirectory(browser, 'win32', {}, 'C:\\Users\\user')).toBeNull()
    expect(nativeHostsDirectory(browser, 'darwin', { XDG_CONFIG_HOME: '/ignored' }, '/home/user')).toBe(`/home/user/Library/Application Support/${macConfig}/NativeMessagingHosts`)
    expect(nativeHostsDirectory(browser, 'linux', { XDG_CONFIG_HOME: '/config' }, '/home/user')).toBe(`/config/${linuxConfig}/NativeMessagingHosts`)
    for (const env of [{}, { XDG_CONFIG_HOME: 'relative' }]) {
      expect(nativeHostsDirectory(browser, 'linux', env, '/home/user')).toBe(`/home/user/.config/${linuxConfig}/NativeMessagingHosts`)
    }
    expect(extensionsPage(browser)).toBe(`${browser}://extensions/`)
  })

  it('checks Windows install roots in order', () => {
    const env = { PROGRAMFILES: 'X:\\Native', 'PROGRAMFILES(X86)': 'X:\\32bit', LOCALAPPDATA: 'X:\\Local' }
    const candidates = Object.values(env).map(root => `${root}\\${registryVendor}\\Application\\${exe}`)
    const visited: string[] = []
    expect(findBrowser(browser, 'win32', env, 'X:\\Home', (path, kind) => {
      expect(kind).toBe('file')
      visited.push(path)
      return path === candidates[2]
    })).toBe(candidates[2])
    expect(visited).toEqual(candidates)
  })

  it('checks both macOS Applications folders', () => {
    const user = `/Users/user/Applications/${appName}.app`
    const system = `/Applications/${appName}.app`
    expect(findBrowser(browser, 'darwin', {}, '/Users/user', (_, kind) => kind === 'directory')).toBe(system)
    expect(findBrowser(browser, 'darwin', {}, '/Users/user', path => path === user)).toBe(user)
  })

  it('checks Linux PATH, /usr/bin and /opt for executable files', () => {
    const search = (candidates: string[]): string | undefined => findBrowser(browser, 'linux', { PATH: '/first:/second' }, '/home/user',
      (path, kind) => kind === 'executable' && candidates.includes(path))
    expect(search([`/first/${linuxName}`, `/second/${linuxName}`, opt])).toBe(`/first/${linuxName}`)
    expect(search([`/usr/bin/${linuxName}`, opt])).toBe(`/usr/bin/${linuxName}`)
    expect(search([opt])).toBe(opt)
    expect(search([])).toBeUndefined()
  })
})

it.each<[ExtensionBrowser[], ExtensionBrowser]>([
  [['brave', 'edge', 'chrome'], 'chrome'], [['brave', 'edge'], 'edge'], [['brave'], 'brave'], [[], 'chrome']
])('resolves Automatic from %j to %s and honors an explicit choice', (installed, expected) => {
  expect(resolveExtensionBrowser('auto', installed)).toBe(expected)
  expect(resolveExtensionBrowser('edge', [])).toBe('edge')
})

it.each([
  [{}, 'auto'], [{ extensionBrowser: 'unknown' }, 'auto'], [{ extensionBrowser: null }, 'auto'],
  [{ extensionBrowser: 'chrome' }, 'chrome'], [{ extensionBrowser: 'edge' }, 'edge'], [{ extensionBrowser: 'brave' }, 'brave']
])('normalizes the browser setting in %j to %s', (input, expected) => {
  expect(sanitizeSettings(input).extensionBrowser).toBe(expected)
})
