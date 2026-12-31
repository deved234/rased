import { EXTENSION_BROWSERS, type ExtensionBrowser } from './extension/browsers.js'

/** Bump when the consent text shown before linking changes in substance; older links must be accepted again. */
export const KHAMSAT_LINK_CONSENT = 1
export const KHAMSAT_LINKED_INTERVAL_MS = 60_000

export type KhamsatLinkState = 'unlinked' | 'signing-in' | 'checking' | 'unlinking' | 'linked' | 'signin-needed' | 'blocked' | 'browser-missing' | 'check-failed'
export interface KhamsatLinkStatus {
  state: KhamsatLinkState
  browser: ExtensionBrowser | null
  installedBrowsers: ExtensionBrowser[]
}
export type KhamsatLinkAction = { action: 'connect'; browser: ExtensionBrowser; consent: number } | { action: 'finish' | 'cancel' | 'retry' | 'disconnect' }

export function sanitizeKhamsatLinkAction(value: unknown): KhamsatLinkAction | null {
  if (typeof value !== 'object' || value === null) return null
  const { action, browser, consent } = value as Record<string, unknown>
  if (action === 'connect') {
    const known = EXTENSION_BROWSERS.find(item => item === browser)
    return known && consent === KHAMSAT_LINK_CONSENT ? { action, browser: known, consent } : null
  }
  return action === 'finish' || action === 'cancel' || action === 'retry' || action === 'disconnect' ? { action } : null
}
