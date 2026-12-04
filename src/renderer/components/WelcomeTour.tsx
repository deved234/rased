import React from 'react'
import { WATCH_ENABLED } from '@shared/projectWatch.js'
import { TOUR_STOPS, TOUR_VERSION, shouldOfferTour, tourArrowDirection, tourStops, type TourStop } from '@shared/tour.js'
import type { AppSettings, AppSettingsPatch } from '@shared/types.js'
import { rased } from '../api.js'
import type { Lang } from '../i18n.js'
import { currentRoute, go, routeHash, type Route } from '../router.js'
import { openExtensionWizard } from './ExtensionWizard.js'
import { Icon } from './Icon.js'
import { isTopDialog, useDialogFocus } from './ui.js'
import '../styles/welcome-tour.css'

const stops = tourStops(WATCH_ENABLED)
const otherDialog = '[aria-modal="true"]:not(.welcome-tour-dialog)'
const tourNavigation = { skipIfDirty: true, replace: true }
type Outcome = 'tour_completed' | 'tour_dismissed'

export function WelcomeTourAccess({ settings, patchSettings, route, whatsNewPending, modalOpen, children }: {
  settings: AppSettings
  patchSettings: (patch: AppSettingsPatch) => Promise<void>
  route: Route
  whatsNewPending: boolean
  modalOpen: boolean
  children: (start: (opener: HTMLElement) => void, running: boolean) => React.ReactNode
}): React.ReactElement {
  const [index, setIndex] = React.useState<number | null>(null)
  const [handled, setHandled] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(false)
  const saving = React.useRef(false)
  const origin = React.useRef<{ route: Route; opener: HTMLElement; launch: string | undefined } | null>(null)
  const afterClose = React.useRef<'restore' | 'setup' | null>(null)
  const running = index !== null
  const ar = settings.language === 'ar'
  const offer = !running && !handled && shouldOfferTour(settings, whatsNewPending, modalOpen)

  React.useLayoutEffect(() => {
    if (!running) return
    const titlebar = document.querySelector<HTMLElement>('.desktop-shell > .window-titlebar')
    if (!titlebar || titlebar.inert) return
    titlebar.inert = true
    return () => { titlebar.inert = false }
  }, [running])

  const move = (next: number): void => {
    const stop = stops[next]
    if (saving.current || !stop) return
    go(stop.route, tourNavigation)
    setIndex(next)
  }
  const start = (opener: HTMLElement): void => {
    if (origin.current || saving.current || document.querySelector(otherDialog)) return
    origin.current = { route: currentRoute(), opener, launch: opener.dataset['tourLaunch'] }
    setError(false)
    move(0)
    void rased.featureUsed('tour_started').catch(() => {})
  }
  const finish = async (outcome: Outcome, setup = false): Promise<void> => {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError(false)
    try {
      if ((settings.ui.tourSeen ?? 0) < TOUR_VERSION) await patchSettings({ ui: { tourSeen: TOUR_VERSION } })
      void rased.featureUsed(outcome).catch(() => {})
      if (running) {
        if (!setup && origin.current) go(origin.current.route, tourNavigation)
        afterClose.current = setup ? 'setup' : 'restore'
      }
      setHandled(true)
      setIndex(null)
    } catch {
      setError(true)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  React.useEffect(() => {
    if (running || !afterClose.current) return
    const action = afterClose.current
    const previous = origin.current
    afterClose.current = null
    origin.current = null
    if (action === 'setup') {
      document.querySelector<HTMLElement>('[data-tour="quick-apply"]')?.focus()
      openExtensionWizard()
      return
    }
    const remounted = previous?.launch && document.querySelector<HTMLElement>(`[data-tour-launch="${previous.launch}"]`)
    const fallback = document.querySelector<HTMLElement>('[data-tour="search"], .sidebar .nav-btn.active')
    const focus = previous?.opener.isConnected ? previous.opener : remounted || fallback
    focus?.focus()
  }, [running])

  const saveError = error && <p className="field-err" role="alert">{ar ? 'تعذّر حفظ الإعداد. حاول مرة أخرى.' : 'Could not save this setting. Please try again.'}</p>
  return <>
    {children(start, running)}
    {offer && <aside className="welcome-tour-offer" aria-labelledby="welcome-tour-offer-title" lang={settings.language} dir={ar ? 'rtl' : 'ltr'}>
      <h2 id="welcome-tour-offer-title">{ar ? 'تحب نعرّفك على راصد في دقيقتين؟' : 'Want a 2-minute tour of RASED?'}</h2>
      {saveError}
      <div className="welcome-tour-actions">
        <button className="btn primary" data-tour-action="start" disabled={busy} onClick={event => start(event.currentTarget)}>{ar ? 'ابدأ الجولة' : 'Start the tour'}</button>
        <button className="btn ghost" data-tour-action="later" disabled={busy} onClick={() => void finish('tour_dismissed')}>{ar ? 'بعدين' : 'Later'}</button>
      </div>
    </aside>}
    {index !== null && <WelcomeTour
      lang={settings.language}
      index={index}
      route={route}
      busy={busy}
      saveError={saveError}
      onMove={move}
      onFinish={() => void finish('tour_completed')}
      onClose={() => void finish('tour_dismissed')}
      onSetup={() => void finish('tour_completed', true)}
    />}
  </>
}

type Bounds = { left: number; top: number; right: number; bottom: number }
type Placement = { target: Bounds; left: number; top: number }
const gap = 12
const clip = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max))

function visibleBounds(element: HTMLElement): Bounds | null {
  const rect = element.getBoundingClientRect()
  let { left, top, right, bottom } = rect
  left = Math.max(0, left)
  top = Math.max(0, top)
  right = Math.min(window.innerWidth, right)
  bottom = Math.min(window.innerHeight, bottom)
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    const bounds = parent.getBoundingClientRect()
    if (style.overflowX !== 'visible') { left = Math.max(left, bounds.left); right = Math.min(right, bounds.right) }
    if (style.overflowY !== 'visible') { top = Math.max(top, bounds.top); bottom = Math.min(bottom, bounds.bottom) }
  }
  return right > left && bottom > top ? { left, top, right, bottom } : null
}

function placeCard(target: Bounds, card: HTMLElement, rtl: boolean): Placement {
  const { width, height } = card.getBoundingClientRect()
  const maxLeft = window.innerWidth - width - gap
  const maxTop = window.innerHeight - height - gap
  const aligned = rtl ? target.right - width : target.left
  const side = rtl ? [target.left - gap - width, target.right + gap] : [target.right + gap, target.left - gap - width]
  const below = { left: clip(aligned, gap, maxLeft), top: target.bottom + gap }
  const above = { left: below.left, top: target.top - height - gap }
  const candidates = [
    below,
    above,
    ...side.map(left => ({ left, top: clip(target.top, gap, maxTop) }))
  ]
  const fit = candidates.find(point => point.left >= gap && point.left <= maxLeft && point.top >= gap && point.top <= maxTop)
  const fallback = target.top > window.innerHeight - target.bottom ? above : below
  const { left, top } = fit ?? fallback
  return { target, left: clip(left, gap, maxLeft), top: clip(top, gap, maxTop) }
}

function useSpotlight(panel: React.RefObject<HTMLDivElement | null>, stop: TourStop, onRoute: boolean, rtl: boolean): Placement | null {
  const [placement, setPlacement] = React.useState<Placement | null>(null)
  React.useLayoutEffect(() => {
    const card = panel.current
    const app = document.querySelector('.app')
    if (!card || !app || !onRoute) { setPlacement(null); return }
    let frame = 0
    let observed: HTMLElement | undefined
    const revealed = new WeakSet<HTMLElement>()
    const resize = new ResizeObserver(schedule)
    function measure(): void {
      const targets = Array.from(app!.querySelectorAll<HTMLElement>(stop.target))
        .filter(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible')
      let target: HTMLElement | undefined
      let bounds: Bounds | null = null
      for (const element of targets) {
        bounds = visibleBounds(element)
        if (bounds) { target = element; break }
      }
      if (!target && targets[0] && !revealed.has(targets[0])) {
        target = targets[0]
        revealed.add(target)
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
        bounds = visibleBounds(target)
      }
      if (observed !== target) {
        if (observed) resize.unobserve(observed)
        if (target) resize.observe(target)
        observed = target
      }
      setPlacement(bounds ? placeCard(bounds, card!, rtl) : null)
    }
    function schedule(): void {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const mutations = new MutationObserver(schedule)
    mutations.observe(app, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] })
    resize.observe(card)
    resize.observe(app)
    window.addEventListener('resize', schedule)
    document.addEventListener('scroll', schedule, true)
    measure()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutations.disconnect()
      window.removeEventListener('resize', schedule)
      document.removeEventListener('scroll', schedule, true)
    }
  }, [panel, stop, onRoute, rtl])
  return placement
}

export function WelcomeTour({ lang, index, route, busy, saveError, onMove, onFinish, onClose, onSetup }: {
  lang: Lang
  index: number
  route: Route
  busy: boolean
  saveError: React.ReactNode
  onMove: (index: number) => void
  onFinish: () => void
  onClose: () => void
  onSetup: () => void
}): React.ReactElement {
  const ar = lang === 'ar'
  const stop = stops[index] ?? TOUR_STOPS[0]
  const last = index === stops.length - 1
  const panel = React.useRef<HTMLDivElement>(null)
  const placement = useSpotlight(panel, stop, routeHash(route) === routeHash(stop.route), ar)
  useDialogFocus(panel)
  React.useEffect(() => { panel.current?.focus({ preventScroll: true }) }, [index])
  React.useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      if (!isTopDialog(panel.current)) return
      const direction = tourArrowDirection(event.key, ar)
      if (event.key !== 'Escape' && !direction) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (busy) return
      if (event.key === 'Escape') onClose()
      else onMove(index + direction)
    }
    const contain = (event: KeyboardEvent): void => {
      if (isTopDialog(panel.current)) event.stopPropagation()
    }
    document.addEventListener('keydown', key, true)
    document.addEventListener('keydown', contain)
    return () => {
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('keydown', contain)
    }
  }, [ar, busy, index, onClose, onMove])

  const [beforeShortcut, afterShortcut] = (stop[lang].body as string).split('{shortcut}')
  const number = (value: number): string => value.toLocaleString(ar ? 'ar-EG' : 'en')
  const target = placement?.target
  return <div className="welcome-tour-overlay" data-highlighted={!!target} data-stop={stop.id}>
    {target && <div aria-hidden="true" className="welcome-tour-spotlight" style={{
      left: target.left, top: target.top, width: target.right - target.left, height: target.bottom - target.top
    }} />}
    <div ref={panel} className="welcome-tour-dialog" role="dialog" aria-modal="true" aria-labelledby="welcome-tour-title" aria-describedby="welcome-tour-body"
      tabIndex={-1} lang={lang} dir={ar ? 'rtl' : 'ltr'} style={placement ? { left: placement.left, top: placement.top } : undefined}>
      <div className="welcome-tour-heading">
        <span className="muted">{ar ? `المحطة ${number(index + 1)} من ${number(stops.length)}` : `Stop ${index + 1} of ${stops.length}`}</span>
        <button className="btn ghost welcome-tour-close" disabled={busy} aria-label={ar ? 'إغلاق الجولة' : 'Close tour'} onClick={onClose}><Icon name="x" size={18} /></button>
      </div>
      <h2 id="welcome-tour-title" aria-live="polite" aria-atomic="true">{stop[lang].title}</h2>
      <p id="welcome-tour-body">{beforeShortcut}{afterShortcut !== undefined && <><bdi dir="ltr">{rased.platform === 'darwin' ? 'Cmd+K' : 'Ctrl+K'}</bdi>{afterShortcut}</>}</p>
      {stop.id === 'quick-apply' && <button className="btn" data-tour-action="setup" disabled={busy} onClick={onSetup}>{ar ? 'جهّز الإضافة الآن' : 'Set up the extension now'}</button>}
      {saveError}
      <div className="welcome-tour-actions">
        <button className="btn ghost" data-tour-action="back" disabled={busy || index === 0} onClick={() => onMove(index - 1)}>{ar ? 'السابق' : 'Back'}</button>
        <button className="btn primary" data-tour-action={last ? 'finish' : 'next'} disabled={busy} onClick={last ? onFinish : () => onMove(index + 1)}>
          {last ? (ar ? 'إنهاء' : 'Finish') : (ar ? 'التالي' : 'Next')}
        </button>
      </div>
    </div>
  </div>
}
