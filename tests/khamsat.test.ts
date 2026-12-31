import { describe, expect, it } from 'vitest'
import { fetchKhamsatRequests, isFreshKhamsatRequest, matchesKhamsatKeywords, parseKhamsatRequests } from '../src/collector/khamsat.js'
import { isAllowedProjectUrl } from '../src/main/links.js'
import { applyKhamsatCycle } from '../src/collector/khamsatPipeline.js'
import { closeDatabase, openDatabase } from '../src/storage/db.js'
import { addTombstones, getProjectById, getSourceState, listEventsByStatus } from '../src/storage/repositories.js'
import { defaultSettings } from '../src/shared/types.js'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const row = (id: number, title: string, published: string, interaction: string): string => `<tr id="forum_post-${id}" class="forum_post"><td class="details-td"><h3 class="details-head"><a class="ajaxbtn" href="/community/requests/${id}-${title}">${title}</a></h3><span dir="ltr" title="${published}">منذ دقيقة</span><span title="${interaction}">آخر تفاعل</span></td></tr>`
const html = `<table id="forums_table"><tbody>${row(797930, 'طلب قديم', '28&#x2F;09&#x2F;2026 07:57:41 GMT', '28&#x2F;09&#x2F;2026 09:27:37 GMT')}${row(797934, 'مطلوب React &amp; TypeScript', '28&#x2F;09&#x2F;2026 09:08:28 GMT', '28&#x2F;09&#x2F;2026 09:08:28 GMT')}</tbody></table>`

describe('Khamsat public listing', () => {
  const live = readFileSync(join(__dirname, 'fixtures', 'khamsat-requests-2026-12.html'), 'utf8')
  const topic = (id: number, title: string, published: string, activity: string): string => `<li class="row-item" id="topic-${id}"><div class="row-body"><h3 class="row-name topic-title"><a href="/community/requests/${id}-x">${title}</a></h3><p class="meta"><span class="when-wide"><time datetime="${published}">منذ</time></span><span class="when-narrow">آخر تفاعل <time datetime="${activity}">الآن</time></span></p></div><div class="row-end topic-last"><p><span>آخر تعليق <time datetime="${activity}">الآن</time></span></p></div></li>`
  const topics = (...rows: string[]): string => `<ol class="rows topic-list" id="topics">${rows.join('\n')}</ol>`

  it('reads the /requests page Khamsat moved to on 22 December 2026', () => {
    const items = parseKhamsatRequests(readFileSync(join(__dirname, 'fixtures', 'khamsat-requests-2026-12-23.html'), 'utf8'))
    expect(items).toHaveLength(6)
    expect(items[0]).toMatchObject({ externalId: '612704', title: 'برمجه لعبه للاندرويد و الios', publishedAt: '2026-12-23T09:08:06.000Z' })
    expect(items[0]?.url.startsWith('https://khamsat.com/requests/612704-')).toBe(true)
    expect(items.every(item => isAllowedProjectUrl(item.url))).toBe(true)
  })

  it('survives renamed ids and classes, and drops link parameters', () => {
    const [item] = parseKhamsatRequests('<div><article id="r9"><h2 class="new"><a class="x" href="/requests/612800-x?ref=list#top">مطلوب مصمم</a></h2><time datetime="2026-12-23T10:05:00Z">تعليق</time><time datetime="2026-12-23T09:00:00Z">نشر</time></article></div><footer><time datetime="2020-01-01T00:00:00Z">منذ</time></footer>')
    expect(item).toMatchObject({ externalId: '612800', url: 'https://khamsat.com/requests/612800-x', publishedAt: '2026-12-23T09:00:00.000Z' })
  })

  it('reads the 12 December 2026 layout from a real page', () => {
    const items = parseKhamsatRequests(live)
    expect(items).toHaveLength(6)
    expect(items[0]).toMatchObject({ externalId: '801895', title: 'مطلوب متخصص في قواعد البيانات لتنفيذ مشروع SQL', publishedAt: '2026-12-06T17:56:40.000Z' })
    expect(items[0]?.url.startsWith('https://khamsat.com/community/requests/801895-')).toBe(true)
    expect(items.every(item => isAllowedProjectUrl(item.url))).toBe(true)
  })

  it('takes the publication time, not the last activity shown next to it', () => {
    const [item] = parseKhamsatRequests(topics(topic(900001, 'مطلوب React &amp; TypeScript', '2026-12-01T08:00:00Z', '2026-12-12T11:00:00Z')))
    expect(item).toMatchObject({ externalId: '900001', title: 'مطلوب React & TypeScript', publishedAt: '2026-12-01T08:00:00.000Z' })
  })

  it('rejects a changed, empty or foreign-linked topic list', () => {
    expect(() => parseKhamsatRequests('<ol class="rows topic-list" id="topics"></ol>')).toThrow('khamsat-list-empty-or-challenged')
    expect(() => parseKhamsatRequests(topics(topic(900002, 'بلا تاريخ', 'yesterday', 'now')))).toThrow('khamsat-list-invalid-rows')
    expect(() => parseKhamsatRequests(topics(topic(900003, 'طلب', '2026-12-01T08:00:00Z', '2026-12-01T08:00:00Z').replace('/community/requests/900003-x', 'https://evil.example/community/requests/900003')))).toThrow('khamsat-list-invalid-rows')
    expect(() => parseKhamsatRequests('<ol class="rows" id="requests"></ol>')).toThrow('khamsat-list-empty-or-challenged')
  })

  it('still reads the earlier table layout', () => {
    const items = parseKhamsatRequests(html)
    expect(items.map(item => item.externalId)).toEqual(['797930', '797934'])
    expect(items[1]?.title).toBe('مطلوب React & TypeScript')
    expect(items[1]?.publishedAt).toBe('2026-09-28T09:08:28.000Z')
    expect(items[1]?.url).toBe(new URL('/community/requests/797934-مطلوب React & TypeScript', 'https://khamsat.com').href)
  })

  it('does not alert when an old discussion returns to the first page', () => {
    const now = Date.parse('2026-09-28T09:30:00Z')
    expect(isFreshKhamsatRequest('2026-09-28T00:18:24Z', '2026-09-28T09:29:55Z', now)).toBe(false)
    expect(isFreshKhamsatRequest('2026-09-28T09:29:58Z', '2026-09-28T09:29:55Z', now)).toBe(true)
    expect(isFreshKhamsatRequest('2026-09-28T09:29:58Z', null, now)).toBe(false)
  })

  it.each([
    ['2026-12-31T19:02:51Z', '2026-12-31T19:11:50Z', '2026-12-31T19:12:57Z'],
    ['2026-12-31T20:03:53Z', '2026-12-31T20:34:55Z', '2026-12-31T20:36:01Z'],
    ['2026-12-31T20:07:25Z', '2026-12-31T20:36:01Z', '2026-12-31T20:37:07Z']
  ])('alerts for a request published at %s that Khamsat listed late', (published, last, now) => {
    expect(isFreshKhamsatRequest(published, last, Date.parse(now))).toBe(true)
  })

  it('keeps old discussions and long interruptions quiet', () => {
    const now = Date.parse('2026-12-31T20:00:00Z')
    expect(isFreshKhamsatRequest('2026-12-31T17:59:59Z', '2026-12-31T19:59:00Z', now)).toBe(false)
    expect(isFreshKhamsatRequest('2026-12-31T19:20:00Z', '2026-12-31T19:10:00Z', now)).toBe(false)
    expect(isFreshKhamsatRequest('2026-12-31T19:40:00Z', '2026-12-31T19:10:00Z', now)).toBe(true)
  })

  it('rejects empty or altered list markup instead of treating it as no requests', () => {
    expect(() => parseKhamsatRequests('<html>challenge</html>')).toThrow()
    expect(() => parseKhamsatRequests('<table id="forums_table"></table>')).toThrow()
  })

  it('filters by title and only allows exact Khamsat request links', () => {
    expect(matchesKhamsatKeywords('مطلوب تصميم موقع React', ['react'], ['ترجمة'])).toBe(true)
    expect(matchesKhamsatKeywords('مطلوب تصميم موقع React', ['react'], ['تصميم'])).toBe(false)
    expect(isAllowedProjectUrl('https://khamsat.com/community/requests/797934-%D9%85%D8%B7%D9%84%D9%88%D8%A8')).toBe(true)
    expect(isAllowedProjectUrl('https://khamsat.com/requests/612704-%D8%A8')).toBe(true)
    expect(isAllowedProjectUrl('https://khamsat.com/requests/new')).toBe(false)
    expect(isAllowedProjectUrl('https://khamsat.com/requests')).toBe(false)
    expect(isAllowedProjectUrl('https://evil.example/requests/612704')).toBe(false)
    expect(isAllowedProjectUrl('https://evil.example/community/requests/797934')).toBe(false)
    expect(isAllowedProjectUrl('https://khamsat.com.evil.example/community/requests/797934')).toBe(false)
  })

  it('backs off on a non-HTML response without returning a valid list', async () => {
    const result = await fetchKhamsatRequests(undefined, async () => new Response('', { status: 202, headers: { 'content-type': 'text/html' } }))
    expect(result.ok).toBe(false)
    expect(result.status).toBe(202)
  })

  it('stores a silent baseline, alerts for a fresh title match, and suppresses an old resurfaced request', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rased-khamsat-'))
    const db = openDatabase(join(dir, 'test.db'))
    try {
      const settings = defaultSettings()
      settings.khamsatKeywordsAny = ['React']
      const baseline = parseKhamsatRequests(`<table id="forums_table"><tbody>${row(100, 'طلب قديم', '28&#x2F;09&#x2F;2026 08:59:00 GMT', '28&#x2F;09&#x2F;2026 08:59:00 GMT')}</tbody></table>`)
      const first = applyKhamsatCycle(db, baseline, { nowMs: Date.parse('2026-09-28T09:00:00Z'), runId: 'one', durationMs: 400, settings })
      expect(first.notifyIds).toHaveLength(0)
      expect(getSourceState(db, 'khamsat').baselineComplete).toBe(true)
      const next = parseKhamsatRequests(`<table id="forums_table"><tbody>${row(100, 'طلب قديم', '28&#x2F;09&#x2F;2026 08:59:00 GMT', '28&#x2F;09&#x2F;2026 09:00:05 GMT')}${row(102, 'مطلوب React', '28&#x2F;09&#x2F;2026 09:00:04 GMT', '28&#x2F;09&#x2F;2026 09:00:04 GMT')}${row(101, 'React قديم', '28&#x2F;09&#x2F;2026 00:18:24 GMT', '28&#x2F;09&#x2F;2026 09:00:05 GMT')}</tbody></table>`)
      const second = applyKhamsatCycle(db, next, { nowMs: Date.parse('2026-09-28T09:00:05Z'), runId: 'one', durationMs: 450, settings })
      expect(second.insertedIds).toHaveLength(2)
      expect(second.notifyIds).toHaveLength(1)
      expect(getProjectById(db, second.notifyIds[0]!)?.externalId).toBe('102')
      const old = second.insertedIds.map(id => getProjectById(db, id)).find(p => p?.externalId === '101')
      expect(old?.discoveryKind).toBe('recovered')
      expect(listEventsByStatus(db, 'pending')).toHaveLength(1)
      addTombstones(db, 'khamsat', ['103'])
      const deleted = parseKhamsatRequests(`<table id="forums_table"><tbody>${row(103, 'مطلوب React جديد', '28&#x2F;09&#x2F;2026 09:00:06 GMT', '28&#x2F;09&#x2F;2026 09:00:06 GMT')}</tbody></table>`)
      const third = applyKhamsatCycle(db, deleted, { nowMs: Date.parse('2026-09-28T09:00:07Z'), runId: 'one', durationMs: 400, settings })
      expect(third.insertedIds).toHaveLength(0)
      expect(third.notifyIds).toHaveLength(0)
    } finally {
      closeDatabase(db)
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
