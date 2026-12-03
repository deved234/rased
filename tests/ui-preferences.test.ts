import { describe, expect, it } from 'vitest'
import { defaultSettings, sanitizeSettings } from '../src/shared/types.js'

describe('compact filter preference compatibility', () => {
  it('keeps all sources for old installations and preserves their other preferences', () => {
    const old = { ...defaultSettings(), ui: { theme: 'light', textScale: 125, previewRatio: 0.4, compactAlwaysOnTop: true } }
    const result = sanitizeSettings(old)
    expect(result.ui.compactUseDisplayFilter).toBe(false)
    expect(result.ui.theme).toBe('light')
    expect(result.ui.compactAlwaysOnTop).toBe(true)
    expect(result.ui.textScale).toBe(125)
  })
  it('round trips an explicit opt-in without accepting truthy malformed values', () => {
    const settings = defaultSettings()
    settings.ui.compactUseDisplayFilter = true
    expect(sanitizeSettings(JSON.parse(JSON.stringify(settings))).ui.compactUseDisplayFilter).toBe(true)
    expect(sanitizeSettings({ ui: { compactUseDisplayFilter: 'true' } }).ui.compactUseDisplayFilter).toBe(false)
  })
})

describe('community invite preference', () => {
  it('defaults to unseen and keeps existing installs unseen when missing', () => {
    expect(defaultSettings().ui.communityInviteSeen).toBe(false)
    expect(sanitizeSettings({}).ui.communityInviteSeen).toBe(false)
    expect(sanitizeSettings({ ui: { theme: 'light' } }).ui.communityInviteSeen).toBe(false)
  })
  it('round trips true and rejects malformed values', () => {
    const settings = defaultSettings()
    settings.ui.communityInviteSeen = true
    expect(sanitizeSettings(JSON.parse(JSON.stringify(settings))).ui.communityInviteSeen).toBe(true)
    expect(sanitizeSettings({ ui: { communityInviteSeen: 'true' } }).ui.communityInviteSeen).toBe(false)
    expect(sanitizeSettings({ ui: { communityInviteSeen: 1 } }).ui.communityInviteSeen).toBe(false)
  })
})

describe('welcome tour preference', () => {
  it('defaults to unseen for fresh installs and existing UI preferences', () => {
    expect(defaultSettings().ui.tourSeen).toBeNull()
    expect(sanitizeSettings({ ui: { theme: 'light' } }).ui.tourSeen).toBeNull()
  })

  it('keeps positive integer versions', () => {
    expect(sanitizeSettings({ ui: { tourSeen: 1 } }).ui.tourSeen).toBe(1)
    expect(sanitizeSettings({ ui: { tourSeen: 2 } }).ui.tourSeen).toBe(2)
  })

  it.each([null, '1', true, 0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1])('normalizes %j to unseen', tourSeen => {
    expect(sanitizeSettings({ ui: { tourSeen } }).ui.tourSeen).toBeNull()
  })
})
