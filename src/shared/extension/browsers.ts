export const EXTENSION_BROWSERS = ['chrome', 'edge', 'brave'] as const
export type ExtensionBrowser = typeof EXTENSION_BROWSERS[number]
export type ExtensionBrowserChoice = ExtensionBrowser | 'auto'

export const BROWSER_NAMES: Record<ExtensionBrowser, string> = {
  chrome: 'Google Chrome',
  edge: 'Microsoft Edge',
  brave: 'Brave'
}

export function sanitizeExtensionBrowser(value: unknown): ExtensionBrowserChoice {
  return EXTENSION_BROWSERS.find(browser => browser === value) ?? 'auto'
}

export function resolveExtensionBrowser(choice: ExtensionBrowserChoice, installed: readonly ExtensionBrowser[]): ExtensionBrowser {
  return choice === 'auto' ? EXTENSION_BROWSERS.find(browser => installed.includes(browser)) ?? 'chrome' : choice
}
