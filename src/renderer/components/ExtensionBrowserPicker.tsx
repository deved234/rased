import React from 'react'
import { BROWSER_NAMES, EXTENSION_BROWSERS, resolveExtensionBrowser, sanitizeExtensionBrowser, type ExtensionBrowser, type ExtensionBrowserChoice } from '@shared/extension/browsers.js'
import type { ExtensionStatus } from '@shared/extension/protocol.js'

export function ExtensionBrowserPicker({ ar, status, value, disabled, onChange }: {
  ar: boolean
  status: ExtensionStatus | null
  value: ExtensionBrowserChoice
  disabled?: boolean
  onChange: (choice: ExtensionBrowserChoice) => void
}): React.ReactElement {
  const installed = status?.installedBrowsers ?? []
  const name = (browser: ExtensionBrowser): string =>
    BROWSER_NAMES[browser] + (status && !installed.includes(browser) ? (ar ? ' (غير مثبت)' : ' (not installed)') : '')
  return <label className="set-row">
    <span>{ar ? 'متصفح التقديم السريع' : 'Quick Apply browser'}</span>
    <select className="select" value={value} disabled={disabled || !status} onChange={event => onChange(sanitizeExtensionBrowser(event.target.value))}>
      <option value="auto">{ar ? 'تلقائي' : 'Automatic'}{status && ' · ' + name(resolveExtensionBrowser('auto', installed))}</option>
      {EXTENSION_BROWSERS.map(browser => <option key={browser} value={browser}>{name(browser)}</option>)}
    </select>
  </label>
}
