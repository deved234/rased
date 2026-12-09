/// <reference lib="dom" />
// Pure DOM adapter used by the isolated Chrome content script.
// Self-contained functions for the site's JS world, without privileged/network APIs.
type OfferField = HTMLInputElement | HTMLTextAreaElement
const editable = (field: OfferField | null): field is OfferField =>
  !!field && field.getClientRects().length > 0 && !field.disabled && !field.readOnly

function offerFields(source: string) {
  const mostaql = source === 'mostaql'
  const period = document.getElementById(mostaql ? 'bid__period' : 'period') as HTMLInputElement | null
  const cost = document.getElementById(mostaql ? 'bid__cost' : 'cost') as HTMLInputElement | null
  const details = document.getElementById(mostaql ? 'bid__details' : 'offer_description') as HTMLTextAreaElement | null
  const meta = mostaql ? document.getElementById('project-meta-panel') ?? document : null
  const recurring = !!meta && (Array.from(meta.querySelectorAll('.meta-label')).some(label => {
    const text = label.textContent?.trim()
    return text === 'يتجدد كل' || (text === 'نوع المشروع' && label.nextElementSibling?.textContent?.trim() === 'عقد متجدد')
  }) || (!!period && !period.hasAttribute('name') && Array.from(period.labels ?? []).some(label => label.textContent?.trim().startsWith('يتجدد'))))
  if (!editable(cost) || !editable(details) || !cost.form || details.form !== cost.form) return null
  if (recurring) return { period: null, cost, details, recurring }
  if (!editable(period) || period.form !== cost.form) return null
  return { period, cost, details, recurring }
}

export function inspectOffer(expected: {source: string; externalId: string}) {
  if (expected.source !== 'mostaql' && expected.source !== 'nafezly') return { kind: 'wrong-project' as const }
  const match = location.pathname.match(/^\/project\/(\d+)(?:-|\/?$)/)
  if (location.hostname !== `${expected.source}.com` || match?.[1] !== expected.externalId) return { kind: 'wrong-project' as const }
  const fields = offerFields(expected.source)
  if (!fields) {
    const login = !!document.querySelector('a[href*="/login"],input[type="password"]')
    return {kind: login ? 'login' as const : 'unavailable' as const}
  }
  const labelValue = (labels: string[]): string => {
    const leaves=Array.from(document.querySelectorAll('dt,label,span,div,th,strong')).filter(e=>e.children.length===0 && labels.includes(e.textContent?.trim() ?? ''))
    for(const e of leaves) {
      const text=(e.nextElementSibling?.textContent ?? e.parentElement?.textContent ?? '').replace(e.textContent ?? '', '').trim()
      if(text.length < 100 && /\d/.test(text)) return text
    }
    return ''
  }
  const { recurring, cost, period, details } = fields
  const marker = recurring ? document.querySelector('[data-type="project-budget_range"]')?.textContent?.trim() : null
  const budget = marker || labelValue(['الميزانية','ميزانية المشروع'])
  const rawDays = recurring ? '' : labelValue(['مدة التنفيذ','المدة المتاحة'])
  const dollars = /\$|USD|دولار/i.test(budget)
  const numbers = dollars ? budget.replace(/,/g,'').match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [] : []
  const duration = rawDays.match(/^(\d+)\s*(?:يوم|يوما|يوماً|أيام|ايام)/)
  const constraint = (e: HTMLInputElement) => ({
    min: Number(e.getAttribute('min')) || null,
    max: recurring && e.getAttribute('max') === '0' ? 0 : Number(e.getAttribute('max')) || null,
    step: e.getAttribute('step') ?? (recurring && e.type !== 'number' ? 'any' : null)
  })
  const validBudget = numbers.length === 1 || (!recurring && numbers.length === 2)
  return {
    kind: 'form' as const, recurring, min: validBudget ? numbers[0]! : null,
    max: validBudget ? numbers.at(-1)! : null, originalDays: duration ? Number(duration[1]) : null,
    existing: !!(cost.value || details.value || period?.value),
    cost: constraint(cost), period: period ? constraint(period) : null
  }
}
export async function fillOffer(data: {source:string;externalId:string;template:string;price:number|null;days:number|null;replace:boolean;recurring?:boolean}) {
  if (data.source !== 'mostaql' && data.source !== 'nafezly') return {ok:false,error:'unsupported-source'}
  const id=location.pathname.match(/^\/project\/(\d+)(?:-|\/?$)/)?.[1]
  if(location.hostname!==`${data.source}.com` || id!==data.externalId) return {ok:false,error:'wrong-project'}
  const offer = offerFields(data.source)
  if (!offer || (data.recurring !== undefined && offer.recurring !== data.recurring)) return {ok:false,error:'form-unavailable'}
  const { period, cost, details } = offer
  const fields = period ? [period, cost, details] : [cost, details]
  if(fields.some(e=>e.value) && !data.replace) return {ok:false,error:'draft-exists'}
  if(details.maxLength>=0 && data.template.length>details.maxLength) return {ok:false,error:'template-too-long'}
  const values = [data.price === null ? null : String(data.price), data.template]
  if (period) values.unshift(data.days === null ? null : String(data.days))
  const previous=fields.map(e=>e!.value)
  const set=(e: HTMLInputElement | HTMLTextAreaElement,v:string)=>{
    Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')!.set!.call(e,v)
    e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))
  }
  try {
    fields.forEach((e,i)=>{if(values[i]!==null)set(e!,values[i]!)})
    await new Promise(resolve=>setTimeout(resolve,100))
    if (location.pathname.match(/^\/project\/(\d+)(?:-|\/?$)/)?.[1] !== data.externalId || fields.some(e=>!e!.isConnected)) return {ok:false,error:'wrong-project'}
    if(fields.some((e,i)=>values[i]!==null && (e!.value!==values[i] || !e!.checkValidity()))) throw Error('invalid-fields')
    details.scrollIntoView({block:'center',behavior:'instant'})
    return {ok:true,error:null}
  }catch{fields.forEach((e,i)=>{if(e!.isConnected&&values[i]!==null&&e!.value===values[i])set(e!,previous[i]!)});return {ok:false,error:'invalid-fields'}}
}
