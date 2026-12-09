import { afterEach, describe, expect, it, vi } from 'vitest'
import { fillOffer, inspectOffer } from '../src/shared/quickApplyDom.js'
import { recurringQuickPrice } from '../src/shared/quickApply.js'

class Input extends EventTarget {
  #value = ''
  readonly form = form
  readonly isConnected = true
  readonly maxLength = -1
  readonly tagName: string = 'INPUT'
  readonly labels: { textContent: string }[] = []
  readOnly = false
  disabled = false

  constructor(readonly type: string, readonly attributes: Record<string, string> = {}) { super() }
  get value(): string { return this.#value }
  set value(value: string) { this.#value = value }
  getAttribute(name: string): string | null { return this.attributes[name] ?? null }
  hasAttribute(name: string): boolean { return this.getAttribute(name) !== null }
  getClientRects(): unknown[] { return [{}] }
  checkValidity(): boolean { return true }
  scrollIntoView(): void {}
}

class Textarea extends Input {
  override readonly tagName = 'TEXTAREA'
  override get value(): string { return super.value }
  override set value(value: string) { super.value = value }
}

const form = {}
const job = { source: 'mostaql', externalId: '123' }
const meta = (textContent: string, value: string) => ({
  textContent, children: [], nextElementSibling: { textContent: value }
})
function fixture(mode: 'type' | 'renewal' | 'label' | 'fixed') {
  const period = new Input(mode === 'fixed' ? 'number' : 'text', mode === 'fixed' ? { name: 'period' } : {})
  const cost = new Input('tel', { name: 'cost', min: '1' })
  const details = new Textarea('textarea', { name: 'details' })
  const fields: Record<string, Input> = { bid__period: period, bid__cost: cost, bid__details: details }
  const labels = [meta('الميزانية', mode === 'fixed' ? '$25 - $50' : '$100.00')]
  if (mode === 'type') labels.push(meta('نوع المشروع', 'عقد متجدد'))
  if (mode === 'renewal') labels.push(meta('يتجدد كل', 'شهر'))
  if (mode === 'label') period.labels.push({ textContent: 'يتجدد تلقائيا كل' })
  if (mode === 'fixed') labels.push(meta('نوع المشروع', 'مبلغ ثابت'), meta('مدة التنفيذ', '5 أيام'))
  vi.stubGlobal('location', { hostname: 'mostaql.com', pathname: '/project/123' })
  vi.stubGlobal('HTMLInputElement', Input)
  vi.stubGlobal('HTMLTextAreaElement', Textarea)
  vi.stubGlobal('document', {
    getElementById: (id: string) => fields[id] ?? null,
    querySelectorAll: () => labels,
    querySelector: () => null
  })
  return { period, cost, details }
}

afterEach(() => vi.unstubAllGlobals())

describe('Mostaql offer forms', () => {
  it.each([
    { mode: 'type', readOnly: true, disabled: false, value: 'شهر' },
    { mode: 'renewal', readOnly: false, disabled: true, value: '' },
    { mode: 'label', readOnly: false, disabled: false, value: '' }
  ] as const)('fills recurring cost and details only when detected by $mode', async ({ mode, ...state }) => {
    const { period, cost, details } = fixture(mode)
    Object.assign(period, state)
    const touched = vi.fn()
    period.addEventListener('input', touched)
    period.addEventListener('change', touched)
    expect(inspectOffer(job)).toMatchObject({ kind: 'form', recurring: true, existing: false, min: 100, max: 100, originalDays: null })
    expect(await fillOffer({ ...job, template: 'Test proposal', price: 100, days: 9, replace: false })).toEqual({ ok: true, error: null })
    expect([cost.value, details.value, period.value]).toEqual(['100', 'Test proposal', state.value])
    expect(touched).not.toHaveBeenCalled()
    expect(inspectOffer(job)).toMatchObject({ existing: true })
  })

  it('still reads and fills the fixed duration field', async () => {
    const { period, cost, details } = fixture('fixed')
    expect(inspectOffer(job)).toMatchObject({ kind: 'form', recurring: false, min: 25, max: 50, originalDays: 5 })
    expect(await fillOffer({ ...job, template: 'Test proposal', price: 38, days: 6, replace: false })).toEqual({ ok: true, error: null })
    expect([cost.value, details.value, period.value]).toEqual(['38', 'Test proposal', '6'])
  })

  it('clamps a single recurring amount to the accepted cost grid', () => {
    expect(recurringQuickPrice(100.50, { min: 1, max: null, step: 'any' })).toBe(100.50)
    expect(recurringQuickPrice(100, { min: 125, max: null, step: '1' })).toBe(125)
    expect(recurringQuickPrice(100, { min: 2, max: 95, step: '4' })).toBe(94)
    expect(recurringQuickPrice(100, { min: null, max: 0, step: '1' })).toBeNull()
  })
})
