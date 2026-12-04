import { describe, expect, it } from 'vitest'
import { TOUR_VERSION, shouldOfferTour, tourArrowDirection, tourStops } from '../src/shared/tour.js'
import { defaultSettings } from '../src/shared/types.js'
import { currentRoute, go, registerNavigationBlocker } from '../src/renderer/router.js'

describe('welcome tour offer', () => {
  const settings = defaultSettings()

  it('offers the tour on a fresh install when the What’s New check is clear', () => {
    expect(shouldOfferTour({ ui: settings.ui }, false, false)).toBe(true)
  })

  it('waits for What’s New on an update and offers the tour after it closes', () => {
    expect(shouldOfferTour(settings, true, false)).toBe(false)
    expect(shouldOfferTour(settings, false, false)).toBe(true)
  })

  it('waits for other dialogs and respects current and newer tour versions', () => {
    expect(shouldOfferTour(settings, false, true)).toBe(false)
    for (const tourSeen of [TOUR_VERSION, TOUR_VERSION + 1]) {
      expect(shouldOfferTour({ ui: { ...settings.ui, tourSeen } }, false, false)).toBe(false)
    }
  })

  it('includes project watch only when present in the build', () => {
    expect(tourStops(true).map(stop => stop.id)).toContain('watch')
    expect(tourStops(false)).toEqual(tourStops(true).filter(stop => stop.id !== 'watch'))
  })

  it('reverses forward and back in Arabic', () => {
    expect(tourArrowDirection('ArrowLeft', true)).toBe(1)
    expect(tourArrowDirection('ArrowRight', true)).toBe(-1)
    expect(tourArrowDirection('ArrowLeft', false)).toBe(-1)
    expect(tourArrowDirection('ArrowRight', false)).toBe(1)
    expect(tourArrowDirection('Tab', false)).toBe(0)
  })

  it('skips blocked tour navigation without opening the unsaved-changes dialog', () => {
    let dirty = true
    let prompts = 0
    const unregister = registerNavigationBlocker(() => dirty, () => { prompts++ })
    try {
      const target = { name: 'settings', section: 'ai' } as const
      go(target, { skipIfDirty: true, replace: true })
      expect(currentRoute()).toEqual({ name: 'projects' })
      expect(prompts).toBe(0)
      go(target)
      expect(prompts).toBe(1)
      dirty = false
      go(target, { skipIfDirty: true, replace: true })
      expect(currentRoute()).toEqual(target)
    } finally {
      unregister()
      go({ name: 'projects' })
    }
  })
})
