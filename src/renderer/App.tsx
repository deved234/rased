import React from 'react'
import { Titlebar } from './components/Titlebar.js'
import { ScreenBoundary } from './components/ScreenBoundary.js'
import { rased } from './api.js'
import { STRINGS } from './i18n.js'
import { applyUiPrefs, useHashRoute, useHealth, useKhamsatHealth, useNafezlyHealth, useKafHealth, useSettings } from './hooks.js'
import { go, navigateHash, requestAction, type Route } from './router.js'
import { playBeep } from './sound.js'
import { Sidebar, Statusbar, Topbar, togglePause } from './components/shell.js'
import { ProjectsView, emptyMemory, type ListMemory } from './views/ProjectsView.js'
import { SavedFiltersView } from './views/SavedFiltersView.js'
import { ProjectDetailView } from './views/ProjectDetailView.js'
import { ProposalView } from './views/ProposalView.js'
import { SplashView } from './views/SplashView.js'
import { CompactView } from './views/CompactView.js'
import { WatchingView } from './views/WatchingView.js'
const SettingsView = React.lazy(() => import('./views/SettingsView.js').then(module => ({ default: module.SettingsView })))
import { useUpdates, UpdateBanner } from './views/UpdatesView.js'
import { AnalyticsAccess } from './views/AnalyticsAccess.js'
import { WhatsNewAccess } from './components/WhatsNew.js'
import { ExtensionWizard } from './components/ExtensionWizard.js'
import { WelcomeTourAccess } from './components/WelcomeTour.js'

type Boot = 'loading' | 'slow' | 'error' | 'welcome' | 'ready'

export function App(): React.ReactElement {
  const updateState = useUpdates()
  const route = useHashRoute()
  const analyticsActivityDay = React.useRef('')
  React.useEffect(() => {
    const active = (): void => {
      if (route.name === 'compact' || !document.hasFocus()) return
      const day = new Date().toISOString().slice(0, 10)
      if (analyticsActivityDay.current === day) return
      analyticsActivityDay.current = day
      void rased.recordUiUsage(route.name === 'project' ? 'detail' : route.name).catch(() => {})
    }
    document.addEventListener('pointerdown', active)
    document.addEventListener('keydown', active)
    return () => { document.removeEventListener('pointerdown', active); document.removeEventListener('keydown', active) }
  }, [route.name])
  const [bootEpoch, setBootEpoch] = React.useState(0)
  const [settings, patchSettings, settingsReady] = useSettings(bootEpoch)
  const [boot, setBoot] = React.useState<Boot>('loading')
  const [bootError, setBootError] = React.useState<string | null>(null)
  const [bootStage, setBootStage] = React.useState<'settings' | 'database' | 'ready'>('settings')
  const [searchInput, setSearchInput] = React.useState('')
  const [composing, setComposing] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [unread, setUnread] = React.useState(0)
  const [savedCount, setSavedCount] = React.useState(0)
  const [watchingCount, setWatchingCount] = React.useState(0)
  const searchRef = React.useRef<HTMLInputElement | null>(null)
  const sessionStart = React.useRef(Date.now())
  const memoryRef = React.useRef<Partial<Record<'projects' | 'saved', ListMemory>>>({})
  const watchMemoryRef = React.useRef<{ scrollTop: number; projectId: number | null }>({ scrollTop: 0, projectId: null })
  const restoredSearch = React.useRef(false)
  const returnRoute = React.useRef<Route>({ name: 'projects' })
  const lastListRoute = React.useRef<Route>({ name: 'projects' })
  if (route.name === 'projects' || route.name === 'saved' || route.name === 'watching') lastListRoute.current = route
  if (route.name !== 'project' && route.name !== 'proposal') returnRoute.current = lastListRoute.current
  const lang = settings.language
  const t = STRINGS[lang]
  const health = useHealth(boot === 'ready')
  const khamsatHealth = useKhamsatHealth(boot === 'ready')
  const nafezlyHealth = useNafezlyHealth(boot === 'ready')
  const kafHealth = useKafHealth(boot === 'ready')

  // bootstrap: settings + local list (RSS runs independently in main)
  React.useEffect(() => {
    let alive = true
    let presentationTimer: ReturnType<typeof setTimeout> | undefined
    const started = performance.now()
    setBoot('loading')
    setBootStage('settings')
    setBootError(null)
    const slow = setTimeout(() => alive && setBoot((b) => (b === 'loading' ? 'slow' : b)), 8000)
    void (async () => {
      try {
        const s = await rased.getSettings()
        if (!alive) return
        setBootStage('database')
        // local list proves the DB is readable; failures surface honestly
        if (!await rased.databaseReady()) throw new Error('database-unavailable')
        if (!alive) return
        void s
        // A short presentation interval makes the launch visible, without
        // delaying the collector or pretending to measure network progress.
        if (location.hash === '#/compact') { setBoot('ready'); return }
        presentationTimer = setTimeout(() => {
          if (!alive) return
          setBootStage('ready')
          setBoot('welcome')
        }, Math.max(0, 600 - (performance.now() - started)))
      } catch (err) {
        if (!alive) return
        setBootError(err instanceof Error ? err.message : String(err))
        setBoot('error')
      } finally {
        clearTimeout(slow)
      }
    })()
    return () => {
      alive = false
      clearTimeout(slow)
      clearTimeout(presentationTimer)
    }
  }, [bootEpoch])

  React.useEffect(() => {
    if (boot !== 'welcome') return
    const timer = setTimeout(() => setBoot('ready'), 800)
    return () => clearTimeout(timer)
  }, [boot])

  React.useEffect(() => {
    if (settingsReady) applyUiPrefs(settings)
    if (settingsReady && !restoredSearch.current) {
      restoredSearch.current = true
      setSearchInput(settings.displayQuery.search)
      setSearch(settings.displayQuery.search)
    }
  }, [settings, settingsReady])

  React.useEffect(() => rased.onSettingsImported(next => {
    memoryRef.current = {}
    setSearchInput(next.displayQuery.search)
    setSearch(next.displayQuery.search)
  }), [])

  // search debounce
  React.useEffect(() => {
    if (composing) return
    const id = setTimeout(() => setSearch(searchInput), 300)
    return () => clearTimeout(id)
  }, [searchInput, composing])

  // sidebar counts
  const countGeneration = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const generation = ++countGeneration.current
    void rased.getSidebarCounts().then(c => { if (generation === countGeneration.current) { setUnread(c.unread); setSavedCount(c.saved); setWatchingCount(c.watching) } }).catch(() => {})
  }, [])
  React.useEffect(() => {
    if (boot !== 'ready') return
    refreshCounts()
    let timer: ReturnType<typeof setTimeout> | undefined, first = 0
    const off = rased.onProjectsChanged(() => {
      countGeneration.current++
      if (!first) first = Date.now()
      clearTimeout(timer)
      timer = setTimeout(() => { first = 0; refreshCounts() }, Math.min(100, Math.max(0, 300 - (Date.now() - first))))
    })
    return () => { countGeneration.current++; clearTimeout(timer); off() }
  }, [boot, refreshCounts])

  // tray + compact navigation events
  React.useEffect(() => {
    if (route.name === 'compact') return
    return rased.onPlayBeep(playBeep)
  }, [route.name])

  const [modalOpen, setModalOpen] = React.useState(false)
  React.useEffect(() => {
    if (route.name === 'compact') { setModalOpen(false); return }
    const check = (): void => setModalOpen(!!document.querySelector('[aria-modal="true"]'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'inert'] })
    return () => obs.disconnect()
  }, [route.name, boot])

  React.useEffect(() => {
    return rased.onRequestClose((e) => requestAction(() => { void rased.confirmClose(e.quit) }))
  }, [])
  React.useEffect(() => rased.onRequestUpdateInstall(() => requestAction(() => { void rased.confirmUpdateInstall() })), [])

  React.useEffect(() => {
    const offS = rased.onOpenSettings(section => go({ name: 'settings', section: section ?? null }))
    const offN = rased.onNavigate((e) => {
      navigateHash(e.hash)
    })
    return () => {
      offS()
      offN()
    }
  }, [])

  // global Ctrl+K (never inside editable fields)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (document.querySelector('.app[inert], .extension-wizard[open]')) return
      const target = e.target as HTMLElement
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        if (target.matches('input, textarea, select, [contenteditable]')) return
        e.preventDefault()
        if (route.name !== 'projects' && route.name !== 'saved') go({ name: 'projects' })
        requestAnimationFrame(() => { searchRef.current?.focus(); searchRef.current?.select() })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route.name])

  if (boot !== 'ready') {
    return <div className="desktop-shell"><Titlebar lang={lang} /><SplashView lang={lang} phase={boot === 'welcome' ? 'ready' : boot} stage={bootStage} error={bootError} onContinue={() => setBoot('ready')} onRetry={() => setBootEpoch((e) => e + 1)} /></div>
  }

  // Compact follower window: standalone view, never inside the main shell.
  if (route.name === 'compact') {
    return <div className="desktop-shell"><Titlebar lang={lang} /><AnalyticsAccess lang={lang}><CompactView /></AnalyticsAccess></div>
  }

  const memory: ListMemory =
    memoryRef.current[route.name === 'saved' ? 'saved' : 'projects'] ?? { ...emptyMemory(settings.displayFilter), def: settings.displayQuery }
  const onMemory = (m: ListMemory): void => {
    memoryRef.current[route.name === 'saved' ? 'saved' : 'projects'] = m
  }

  const title =
    route.name === 'watching' ? t.navWatching : route.name === 'saved' ? t.navSaved : route.name === 'filters' ? t.navFilters : route.name === 'settings' ? t.navSettings : route.name === 'project' ? t.projectDetails : route.name === 'proposal' ? (lang === 'ar' ? 'مساعد العروض' : 'Proposal Assistant') : t.allProjects

  const pause = (source: 'mostaql' | 'khamsat' | 'nafezly' | 'kaf'): void => {
    void togglePause(source, source === 'mostaql' ? health : source === 'khamsat' ? khamsatHealth : source === 'kaf' ? kafHealth : nafezlyHealth)
  }
  const refresh = (): void => {
    void rased.refresh()
  }

  return (
    <div className="desktop-shell"><Titlebar lang={lang} /><AnalyticsAccess lang={lang}><WhatsNewAccess settings={settings} patchSettings={patchSettings}>{(openWhatsNew, whatsNewOpen, whatsNewPending) => (
      <WelcomeTourAccess settings={settings} patchSettings={patchSettings} route={route} whatsNewPending={whatsNewPending || !settingsReady} modalOpen={modalOpen}>{(startTour, tourRunning) => {
      const dismissCommunityInvite = (): void => { void patchSettings({ ui: { ...settings.ui, communityInviteSeen: true } }) }
      const openCommunityInvite = (link: 'telegramChannel' | 'telegramGroup'): void => { dismissCommunityInvite(); void rased.openAboutLink(link) }
      return <div className="app" inert={whatsNewOpen || tourRunning}>
      <Sidebar
        lang={lang}
        route={route}
        unread={unread}
        savedCount={savedCount}
        watchingCount={watchingCount}
        collapsed={settings.ui.sidebarCollapsed}
        onToggleCollapse={() => void patchSettings({ ui: { ...settings.ui, sidebarCollapsed: !settings.ui.sidebarCollapsed } })}
      />
      <div className="main">
        {!settings.ui.communityInviteSeen && !modalOpen && !whatsNewOpen && !tourRunning && <div className="update-banner community-invite-banner" role="region" aria-label={lang === 'ar' ? 'دعوة مجتمع راصد على تليجرام' : 'RASED Telegram community invite'}>
          <span>{lang === 'ar' ? 'انضم لمجتمع راصد على تليجرام: أخبار الإصدارات وأسئلة المستخدمين.' : 'Join the RASED community on Telegram: release news and user questions.'}</span>
          <div className="row-actions">
            <button className="btn sm" onClick={() => openCommunityInvite('telegramChannel')}>{lang === 'ar' ? 'القناة' : 'Channel'}</button>
            <button className="btn sm" onClick={() => openCommunityInvite('telegramGroup')}>{lang === 'ar' ? 'الجروب' : 'Group'}</button>
            <button className="btn ghost sm" onClick={dismissCommunityInvite}>{lang === 'ar' ? 'مش دلوقتي' : 'Not now'}</button>
          </div>
        </div>}
        <UpdateBanner lang={lang} state={updateState} />
        <Topbar
          lang={lang}
          title={title}
          health={health}
          khamsatHealth={khamsatHealth}
          khamsatEnabled={settings.khamsatEnabled}
          nafezlyHealth={nafezlyHealth} kafHealth={kafHealth}
          nafezlyEnabled={settings.nafezlyEnabled} kafEnabled={settings.kafEnabled}
          showSearch={route.name === 'projects' || route.name === 'saved'}
          search={searchInput}
          onSearch={setSearchInput}
          onComposition={setComposing}
          searchRef={searchRef}
          onTogglePause={pause}
          onRefresh={refresh}
        />
        {route.name === 'proposal' ? (
          <ProposalView key={route.id} lang={lang} projectId={route.id} />
        ) : route.name === 'project' ? (
          <ProjectDetailView key={route.id} lang={lang} projectId={route.id} onBack={() => go(returnRoute.current)} />
        ) : route.name === 'saved' ? (
          <ProjectsView key="saved"
            lang={lang}
            settings={settings}
            patchSettings={patchSettings}
            health={health}
            khamsatHealth={khamsatHealth}
            nafezlyHealth={nafezlyHealth} kafHealth={kafHealth}
            search={search}
            onSearch={(value) => { setSearchInput(value); setSearch(value) }}
            memory={memory}
            onMemory={onMemory}
            sessionStart={sessionStart.current}
            scope="saved"
          />
        ) : route.name === 'watching' ? (
          <WatchingView key="watching" lang={lang} memory={watchMemoryRef.current} onOpenProject={(id) => go({ name: 'project', id })} />
        ) : route.name === 'filters' ? (
          <SavedFiltersView
            lang={lang}
            notifyFilter={settings.notifyFilter}
            linked={settings.linkDisplayAndNotifyFilters}
            onToggleLink={(v) => void patchSettings({ linkDisplayAndNotifyFilters: v })}
            onApply={(def) => {
              memoryRef.current.projects = { ...emptyMemory(settings.displayFilter), def }
              setSearchInput(def.search)
              setSearch(def.search)
              void patchSettings({ displayQuery: def })
              if (def.categoryFilter.projectType && def.categoryFilter.projectType !== 'all') void rased.featureUsed('project_type_filter', 'list').catch(() => {})
              go({ name: 'projects' })
            }}
          />
        ) : route.name === 'settings' ? (
          <ScreenBoundary ar={lang === 'ar'}><React.Suspense fallback={<div className="detail-wrap" role="status">{lang === 'ar' ? 'جارٍ فتح الإعدادات…' : 'Opening settings…'}</div>}><SettingsView
            lang={lang}
            settings={settings}
            health={health}
            khamsatHealth={khamsatHealth}
            nafezlyHealth={nafezlyHealth} kafHealth={kafHealth}
            patchSettings={patchSettings}
            section={route.section}
            onSection={(s) => go({ name: 'settings', section: s })}
            onWhatsNew={openWhatsNew}
            onWelcomeTour={startTour}
          /></React.Suspense></ScreenBoundary>
        ) : (
          <ProjectsView key="projects"
            lang={lang}
            settings={settings}
            patchSettings={patchSettings}
            health={health}
            khamsatHealth={khamsatHealth}
            nafezlyHealth={nafezlyHealth} kafHealth={kafHealth}
            search={search}
            onSearch={(value) => { setSearchInput(value); setSearch(value) }}
            memory={memory}
            onMemory={onMemory}
            sessionStart={sessionStart.current}
            scope="all"
          />
        )}
        <Statusbar lang={lang} health={health} khamsatHealth={khamsatHealth} nafezlyHealth={nafezlyHealth} kafHealth={kafHealth} settings={settings} />
      </div>
    </div>}}</WelcomeTourAccess>
    )}</WhatsNewAccess><ExtensionWizard lang={lang} /></AnalyticsAccess></div>
  )
}
