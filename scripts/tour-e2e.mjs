// Invoked by test:ui in the restarted, accepted, fresh What's New fixture.
import assert from 'node:assert/strict'
import { call } from './cdp-tools.mjs'

export async function testWelcomeTour({ ev, wait, key, ws, session }) {
  const click = selector => ev(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const action = name => click(`[data-tour-action="${name}"]`)
  const stop = id => wait(`document.querySelector(".welcome-tour-overlay")?.dataset.stop === ${JSON.stringify(id)}`)
  const start = async location => {
    const selector = `[data-tour-launch="${location}"]`
    await ev(`(() => { const button = document.querySelector(${JSON.stringify(selector)}); button.focus(); button.click() })()`)
    await stop('sources')
  }
  const aboutFocused = 'document.activeElement === document.querySelector(\'[data-tour-launch="about"]\')'
  const dialog = '.welcome-tour-dialog'

  await session.call('Emulation.setDeviceMetricsOverride', { width: 900, height: 600, deviceScaleFactor: 1, mobile: false })
  await session.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await ev('window.rased.updateSettings({ language: "ar", ui: { textScale: 125 } })')
  await wait('document.documentElement.lang === "ar"')
  await start('settings')
  await wait(`document.activeElement === document.querySelector("${dialog}")`)
  assert.equal(await ev(`document.querySelector("${dialog}").dir`), 'rtl')
  assert.ok(await ev('document.querySelector(".app").inert'), 'the tour keeps the workspace inert')
  await key('Tab', 'Tab', 9)
  await wait('document.activeElement.classList.contains("welcome-tour-close")')
  await key('Tab', 'Tab', 9, 8)
  await wait('document.activeElement.dataset.tourAction === "next"')
  await key('ArrowLeft', 'ArrowLeft', 37)
  await stop('search')
  await wait(`document.activeElement === document.querySelector("${dialog}")`)
  assert.equal(await ev('document.querySelector("#welcome-tour-body bdi").textContent'), process.platform === 'darwin' ? 'Cmd+K' : 'Ctrl+K')
  await key('ArrowRight', 'ArrowRight', 39)
  await stop('sources')

  const canWatch = await ev('[...document.querySelectorAll(".sidebar .nav-btn .txt")].some(label => label.textContent === "متابعة المشاريع")')
  const stops = [
    ['sources', 'sources'], ['search', 'search'], ['preview', 'preview'], ['organize', 'save'],
    ...(canWatch ? [['watch', 'watch']] : []),
    ['alerts', 'filters'], ['monitoring', 'monitoring'], ['assistant', 'assistant'],
    ['quick-apply', 'quick-apply'], ['backups', 'backups'], ['community', 'community']
  ]
  for (const [id, target] of stops) {
    await stop(id)
    const unavailable = id === 'preview' || id === 'organize'
    await wait(`document.querySelector(".welcome-tour-overlay").dataset.highlighted === "${!unavailable}"`)
    const result = await ev(`(() => {
      const panel = document.querySelector("${dialog}")
      const b = panel.getBoundingClientRect()
      const spotlight = document.querySelector(".welcome-tour-spotlight")?.getBoundingClientRect()
      const anchor = document.querySelector('[data-tour="${target}"]')?.getBoundingClientRect()
      const motion = getComputedStyle(panel.querySelector(".welcome-tour-close"))
      return {
        centered: Math.abs((b.left + b.right) / 2 - innerWidth / 2) < 1 && Math.abs((b.top + b.bottom) / 2 - innerHeight / 2) < 1,
        aligned: !!spotlight && !!anchor && spotlight.left >= anchor.left - 1 && spotlight.right <= anchor.right + 1
          && spotlight.top >= anchor.top - 1 && spotlight.bottom <= anchor.bottom + 1,
        fits: innerWidth === 900 && b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight
          && panel.scrollWidth <= panel.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches && motion.animationName === "none" && motion.transitionDuration === "0s"
      }
    })()`)
    assert.ok(result.fits && result.reduced, `${id} fits a 900px RTL viewport with reduced motion`)
    assert.ok(unavailable ? result.centered : result.aligned, `${id} shows its real anchor or the empty-list fallback`)
    await action(id === 'community' ? 'finish' : 'next')
  }
  await wait('document.activeElement === document.querySelector(\'[data-tour-launch="settings"]\')')
  await ev('window.rased.updateSettings({ language: "en" })')
  await wait('document.documentElement.lang === "en"')
  await start('about')
  assert.equal(await ev(`document.querySelector("${dialog}").dir`), 'ltr')
  await key('ArrowRight', 'ArrowRight', 39)
  await stop('search')
  await key('Escape', 'Escape', 27)
  await wait(`!document.querySelector("${dialog}") && ${aboutFocused}`)
  assert.ok(await ev('!document.querySelector(".app").inert'), 'Escape restores the About button and workspace')

  await start('about')
  for (const [id] of stops) {
    await stop(id)
    if (id === 'quick-apply') break
    await action('next')
  }
  await action('setup')
  await wait(`!document.querySelector("${dialog}") && !!document.querySelector(".extension-wizard[open]")`)
  assert.equal((await ev('window.rased.getSettings()')).ui.tourSeen, 1)
  await key('Escape', 'Escape', 27)
  await wait('!document.querySelector(".extension-wizard")')

  await ev('location.hash = "#/settings/ai"')
  await wait('!!document.querySelector("#ai-key")')
  await ev('document.querySelector("#ai-key").focus()')
  await call(ws, 'Input.insertText', { text: 'unsaved-tour-fixture' })
  await wait('document.querySelector("#ai-key").value === "unsaved-tour-fixture"')
  await start('settings')
  await wait('document.querySelector(".welcome-tour-overlay").dataset.highlighted === "false"')
  assert.ok(await ev('location.hash === "#/settings/ai" && !document.querySelector(\'[role="alertdialog"]\')'))
  await key('Escape', 'Escape', 27)
  await wait(`!document.querySelector("${dialog}") && document.querySelector("#ai-key").value === "unsaved-tour-fixture"`)
  console.log('WELCOME TOUR E2E PASSED.')
}
