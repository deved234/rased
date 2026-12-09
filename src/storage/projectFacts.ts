import type { Db } from './db.js'
import { getProjectById, getSettingRaw, runInTransaction } from './repositories.js'
import { FACTS_RETRY_MS, FACTS_TTL_MS, type ProjectFacts, type ProjectFactValues } from '../shared/projectFacts.js'

interface FactRecord { status: 'ready' | 'failed' | 'loading' | 'not_requested'; fetchedAt: string | null; attemptedAt: string | null; errorCode: string | null; legacy?: true }
const key = (id: number): string => `project-facts:${id}`
export function factRecord(db: Db, id: number): FactRecord {
  const cached = db.prepare('SELECT status, fetched_at AS fetchedAt, attempted_at AS attemptedAt, error_code AS errorCode FROM project_facts_cache WHERE project_id=?').get(id)
  if (cached) return cached as unknown as FactRecord
  try {
    const row = JSON.parse(getSettingRaw(db, key(id)) ?? 'null') as (FactRecord & { version: number }) | null
    if (row && row.version === 1 && ['ready', 'failed', 'loading', 'not_requested'].includes(row.status) &&
      (row.fetchedAt === null || typeof row.fetchedAt === 'string' && Number.isFinite(Date.parse(row.fetchedAt))) &&
      (row.attemptedAt === null || typeof row.attemptedAt === 'string' && Number.isFinite(Date.parse(row.attemptedAt)))) return { ...row, legacy: true }
  } catch { /* Old body caches are not evidence that metadata was parsed. */ }
  return { status: 'not_requested', fetchedAt: null, attemptedAt: null, errorCode: null }
}
export function factsNeedFetch(db: Db, id: number, now = Date.now(), force = false): boolean {
  const row = factRecord(db, id)
  if (force) return true
  if (row.status === 'failed' && row.attemptedAt && now - Date.parse(row.attemptedAt) < FACTS_RETRY_MS) return false
  if (row.legacy && getProjectById(db, id)?.source === 'mostaql') return true
  return row.status !== 'ready' || !row.fetchedAt || now - Date.parse(row.fetchedAt) >= FACTS_TTL_MS
}
export function projectFacts(db: Db, id: number): ProjectFacts | null {
  const p = getProjectById(db, id)
  if (!p) return null
  const meta = factRecord(db, id)
  return { projectId: id, budgetMin: p.budgetMin, budgetMax: p.budgetMax, budgetRaw: p.budgetRaw, currency: p.currency,
    durationDays: p.durationDays ?? null, durationRaw: p.durationRaw ?? null,
    projectType: p.projectType ?? null, renewEvery: p.renewEvery ?? null, renewRaw: p.renewRaw ?? null,
    status: p.source === 'khamsat' ? 'unsupported' : meta.status,
    fetchedAt: meta.fetchedAt, errorCode: meta.errorCode }
}
export function markFacts(db: Db, id: number, status: FactRecord['status'], errorCode: string | null = null, now = new Date().toISOString()): void {
  const old = factRecord(db, id)
  db.prepare(`INSERT INTO project_facts_cache(project_id,status,fetched_at,attempted_at,error_code)
    SELECT id,?,?,?,? FROM projects WHERE id=?
    ON CONFLICT(project_id) DO UPDATE SET status=excluded.status,attempted_at=excluded.attempted_at,error_code=excluded.error_code`)
    .run(status, old.fetchedAt, status === 'not_requested' ? old.attemptedAt : now, errorCode, id)
}
export function saveFetchedFacts(db: Db, id: number, data: ProjectFactValues, now = new Date().toISOString()): void {
  runInTransaction(db, () => {
    const contract = [data.projectType, data.renewEvery, data.renewRaw] as const
    const updated = db.prepare(`UPDATE projects SET budget_min=?,budget_max=?,budget_raw=?,currency=?,duration_days=?,duration_raw=?,
      project_type=?,renew_every=?,renew_raw=?,updated_at=? WHERE id=?`)
      .run(data.budgetMin, data.budgetMax, data.budgetRaw, data.currency, data.durationDays, data.durationRaw, ...contract, now, id)
    if (!updated.changes) return
    db.prepare(`INSERT INTO project_facts_cache(project_id,status,fetched_at,attempted_at,project_type,renew_every,renew_raw)
      VALUES(?,'ready',?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET
      status='ready',fetched_at=excluded.fetched_at,attempted_at=excluded.attempted_at,error_code=NULL,
      project_type=excluded.project_type,renew_every=excluded.renew_every,renew_raw=excluded.renew_raw`)
      .run(id, now, now, ...contract)
  })
}
