import { WATCH_ENABLED } from '../shared/projectWatch.js'

// Tiny hash router (works with file://, no server fallback needed).
// Routes: #/ #/saved #/watching #/filters #/project/:id #/settings/:section? #/compact

export type Route =
  | { name: 'projects' }
  | { name: 'saved' }
  | { name: 'watching' }
  | { name: 'filters' }
  | { name: 'project'; id: number }
  | { name: 'proposal'; id: number; reason?: string }
  | { name: 'settings'; section: string | null }
  | { name: 'compact' }

export function parseHash(hash: string, watchEnabled: boolean = WATCH_ENABLED): Route {
  const h = hash.startsWith('#') ? hash.slice(1) : hash
  const [path] = h.split('?')
  const seg = (path || '/').split('/').filter(Boolean)
  if (seg.length === 0) return { name: 'projects' }
  const [first, second] = seg
  if (first === 'saved') return { name: 'saved' }
  if (first === 'watching' && watchEnabled) return { name: 'watching' }
  if (first === 'filters') return { name: 'filters' }
  if (first === 'compact') return { name: 'compact' }
  if (first === 'project' && second && /^\d+$/.test(second)) return { name: 'project', id: Number(second) }
  if (first === 'proposal' && second && /^\d+$/.test(second)) return { name: 'proposal', id: Number(second) }
  if (first === 'settings') return { name: 'settings', section: second ?? null }
  return { name: 'projects' }
}

export function routeHash(r: Route): string {
  switch (r.name) {
    case 'projects': return '#/'
    case 'saved': return '#/saved'
    case 'watching': return '#/watching'
    case 'filters': return '#/filters'
    case 'compact': return '#/compact'
    case 'project': return `#/project/${r.id}`
    case 'proposal': return `#/proposal/${r.id}${r.reason ? '?reason='+encodeURIComponent(r.reason) : ''}`
    case 'settings': return r.section ? `#/settings/${r.section}` : '#/settings'
  }
}

export function navigate(r: Route): void {
  navigateHash(routeHash(r))
}

/** Alias kept short for call sites. */
export function go(r: Route, options?: { skipIfDirty?: boolean; replace?: boolean }): void {
  const hash = routeHash(r)
  if (hash === acceptedHash) return
  if (options?.skipIfDirty) {
    if (!blocker?.isDirty()) commitHash(hash, options.replace)
  } else {
    requestAction(() => commitHash(hash, options?.replace))
  }
}

export function currentRoute(): Route {
  return parseHash(acceptedHash)
}

let acceptedHash = typeof window !== 'undefined' ? (window.location.hash || '#/') : '#/'
let blocker: { isDirty: () => boolean; onBlocked: (proceed: () => void) => void } | null = null
export function registerNavigationBlocker(isDirty: () => boolean, onBlocked: (proceed: () => void) => void): () => void {
  const registration = { isDirty, onBlocked }
  blocker = registration
  return () => { if (blocker === registration) blocker = null }
}
export function requestAction(proceed: () => void): void {
  if (blocker?.isDirty()) blocker.onBlocked(proceed)
  else proceed()
}
function commitHash(hash: string, replace = false): void {
  if (hash === acceptedHash) return
  acceptedHash = hash
  if (typeof window !== 'undefined') {
    if (replace) window.history.replaceState(null, '', hash)
    else window.history.pushState(null, '', hash)
    window.dispatchEvent(new Event('rased-route'))
  }
}
export function navigateHash(hash: string): void {
  requestAction(() => commitHash(hash))
}
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const target = window.location.hash || '#/'
    if (target === acceptedHash) return
    // Restore before any component can unmount; only an accepted transition emits.
    window.history.replaceState(null, '', acceptedHash)
    requestAction(() => commitHash(target))
  })
}
