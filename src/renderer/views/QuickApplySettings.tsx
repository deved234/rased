import React from 'react'
import type { AppSettings } from '@shared/types.js'
import { BROWSER_NAMES, type ExtensionBrowserChoice } from '@shared/extension/browsers.js'
import type { ExtensionAction } from '@shared/api.js'
import { validQuickApply, quickPrice, quickApplySupported } from '@shared/quickApply.js'
import { defaultProfile } from '@shared/proposalProfiles.js'
import { go } from '../router.js'
import { rased } from '../api.js'
import { useUnsavedChanges } from '../components/useUnsavedChanges.js'
import { activePhase, extensionReloadText, phaseText, useExtensionStatus } from '../components/extensionStatus.js'
import { ExtensionBrowserPicker } from '../components/ExtensionBrowserPicker.js'
import { openExtensionWizard } from '../components/ExtensionWizard.js'
export function QuickApplySettings({settings}:{settings:AppSettings}):React.ReactElement {
  const ar=settings.language==='ar'
  const [profileName,setProfileName]=React.useState('')
  React.useEffect(()=>{void rased.getProfileSet().then(state=>setProfileName(defaultProfile(state.set).name)).catch(()=>{})},[settings.quickApply])
  const [draft,setDraft]=React.useState({...settings.quickApply})
  const status=useExtensionStatus()
  const browserName=BROWSER_NAMES[status?.browser??'chrome']
  const jobActive=!!status?.assistant||!!status?.lastJob&&activePhase(status.lastJob.phase)
  const [message,setMessage]=React.useState(''),[busy,setBusy]=React.useState(false)
  const [conflict,setConflict]=React.useState(false)
  const baseline = React.useRef(settings.quickApply)
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline.current)
  React.useEffect(()=>{
    const previousBaseline=baseline.current
    if (JSON.stringify(previousBaseline)!==JSON.stringify(settings.quickApply) && JSON.stringify(draft)!==JSON.stringify(previousBaseline) && JSON.stringify(draft)!==JSON.stringify(settings.quickApply)) setConflict(true)
    setDraft(previous => JSON.stringify(previous) === JSON.stringify(previousBaseline) ? {...settings.quickApply} : previous)
    baseline.current = settings.quickApply
  },[settings.quickApply])
  const ready=!!status?.registered&&!!status?.selectedId
  const act=async(action:ExtensionAction)=>{setBusy(true);try{const result=await rased.extensionAction(action);setMessage(result.ok?(ar?'تم':'Done'):(ar?`تعذر إتمام الخطوة. تأكد أن ${browserName} مثبت ثم أعد المحاولة.`:`Unable to complete this step. Check ${browserName} installation and retry.`))}catch{setMessage(ar?'تعذر الاتصال':'Connection failed')}finally{setBusy(false)}}
  const save=async():Promise<boolean>=>{if(!validQuickApply(draft)||busy)return false;setBusy(true);try{const saved=await rased.updateSettings({quickApply:draft});baseline.current={...saved.quickApply};setDraft({...saved.quickApply});setConflict(false);setMessage(ar?'تم الحفظ':'Saved');return true}catch{setMessage(ar?'راجع القالب والقيم وربط الإضافة':'Check template, values, and extension pairing');return false}finally{setBusy(false)}}
  const chooseBrowser=async(choice:ExtensionBrowserChoice):Promise<void>=>{
    setBusy(true)
    try {
      await rased.updateSettings({extensionBrowser:choice})
      setMessage(ar?'تم حفظ اختيار المتصفح':'Browser choice saved')
    } catch {
      setMessage(ar?'تعذر حفظ اختيار المتصفح':'Could not save the browser choice')
    } finally {setBusy(false)}
  }
  const unsavedDialog=useUnsavedChanges(dirty,ar,save)
  if(!quickApplySupported(rased.platform))return <section className="set-group">
    <h2>{ar?'التقديم السريع':'Quick Apply'}</h2>
    <p className="hint" role="status">{ar?'التقديم السريع غير متاح على هذا النظام.':'Quick Apply is not available on this platform.'}</p>
  </section>
  return <section className="set-group">
    <h2>{ar?'التقديم السريع':'Quick Apply'}</h2>
    {status?.assistant && <p role="status">{ar?'جارٍ كتابة وتجهيز العرض…':'Writing and preparing proposal…'} <button className="btn sm" onClick={()=>void rased.cancelQuickAssistant(status.assistant!.operationId)}>{ar?'إلغاء':'Cancel'}</button></p>}
    {conflict&&<p className="field-err" role="alert">{ar?'تغيرت الإعدادات المحفوظة أثناء التحرير. احتفظنا بنصك؛ الحفظ يستبدل القيم السابقة.':'Saved settings changed while editing. Your edits are retained; saving replaces the previous values.'}<button className="btn sm" onClick={()=>{setDraft({...settings.quickApply});setConflict(false)}}>{ar?'استخدام المحفوظ':'Use saved values'}</button></p>}
    <p className="hint">{ar?`لمستقل ونفذلي فقط. تستخدم الإضافة حساباتك داخل ${browserName}، وتجهز مسودة دون الضغط على تقديم. خمسات غير مشمول.`:`Mostaql and Nafezly only. The extension uses your normal ${browserName} sessions and prepares a draft without submitting. Khamsat is excluded.`}</p>
    <ExtensionBrowserPicker ar={ar} status={status} value={settings.extensionBrowser} disabled={busy||jobActive} onChange={choice=>void chooseBrowser(choice)} />
    <p className="hint">{ar?'إذا غيّرت المتصفح، اربط البروفايل الذي تستخدمه فيه أو اختره من الإعدادات المتقدمة.':'If you switch browsers, pair the profile you use there or select it under Advanced.'}</p>
    <div className="readiness-summary extension-readiness">
      <div role="status">
        <strong>{status?.selectedId?(ar?'البروفايل مربوط':'Profile paired'):(ar?`اربط ${browserName} للتقديم السريع`:`Pair ${browserName} for Quick Apply`)}</strong>
        {status?.selectedId&&<span>{status.clients.find(p=>p.selected)?.connected?(ar?'متصل الآن':'Connected now'):(ar?'اتصال البروفايل غير متاح الآن':'Profile currently offline')}</span>}
      </div>
      <button className="btn primary extension-wizard-launch" data-tour="quick-apply" onClick={openExtensionWizard}>{status?.selectedId?(ar?'افتح المعالج مرة أخرى':'Open again'):(ar?'ابدأ معالج تركيب الإضافة':'Start the extension setup wizard')}</button>
    </div>
    {status?.clients.some(client => client.outdated && (client.selected || client.connected)) && <p className="hint" role="status">{extensionReloadText(ar, browserName)}</p>}
    <details className="setup-disclosure extension-advanced">
      <summary>{ar?'إعدادات متقدمة':'Advanced'}</summary>
        {!!status?.clients.length&&<label>{ar?'البروفايل المستخدم للتقديم':'Profile used for Quick Apply'}<select className="select" value={status.selectedId??''} disabled={busy} onChange={e=>void act({action:'select',id:e.target.value})}><option value="" disabled>{ar?'اختر بروفايل':'Choose profile'}</option>{status.clients.map(p=><option key={p.id} value={p.id}>{p.label} · {p.connected?(ar?'متصل':'connected'):(ar?'غير متصل':'offline')} · {p.version}</option>)}</select></label>}
        {status?.selectedId&&<button className="btn sm ghost" disabled={busy} onClick={()=>{if(window.confirm(ar?'إلغاء ربط البروفايل؟ لن نحذف تسجيل دخولك بالمواقع.':'Unpair this profile? Website sessions will remain.'))void act({action:'revoke',id:status.selectedId!})}}>{ar?'إلغاء الربط':'Unpair'}</button>}
    <p className="hint">{ar?`إذا كان ${browserName} مغلقًا نحاول فتحه وننتظر البروفايل المختار 20 ثانية. قد يفتح ${browserName} بروفايلًا مختلفًا؛ افتح المختار وأعد المحاولة بعد انتهاء المهلة. بعد تحديث الإضافة اضغط إعادة تحميل في صفحة إضافات ${browserName}.`:`If ${browserName} is closed, RASED opens it and waits 20 seconds for the selected profile. ${browserName} may open a different profile; open yours and retry after a timeout. Reload the extension in ${browserName} after extension updates.`}</p>
    <details className="setup-disclosure"><summary>{ar?'دليل الإضافة':'Extension guide'}</summary>
      <h3>{ar?'المتطلبات':'Requirements'}</h3><p className="hint">{ar?'ثبّت إصدارًا حديثًا من Google Chrome أو Microsoft Edge أو Brave.':'Install a current version of Google Chrome, Microsoft Edge or Brave.'}</p>
      <h3>{ar?'الخطوات باختصار':'Steps in short'}</h3>
      <ol>
        <li>{ar?'اضغط «جهّز الملفات» في معالج تركيب الإضافة.':'Press “Prepare files” in the extension setup wizard.'}</li>
        <li>{ar?`ثبّت الإضافة في بروفايل ${browserName} الذي تستخدمه للمواقع عبر زر «فتح إضافات ${browserName}»، فعّل وضع المطوّر و«تحميل غير مضغوطة» واختر المسار المعروض.`:`Install the extension in your everyday ${browserName} profile via “Open ${browserName} extensions”: enable Developer mode, use “Load unpacked”, and pick the shown path.`}</li>
        <li>{ar?'افتح أيقونة راصد داخل الإضافة واطلب الربط، ثم طابق الرمز هنا للموافقة، واختر البروفايل المستخدم للتقديم.':'Open the RASED icon inside the extension, request pairing, then match the code here to approve, and select the profile used for Quick Apply.'}</li>
        <li>{ar?`بعد كل تحديث جديد للإضافة اضغط «إعادة تحميل» في صفحة إضافات ${browserName} ثم أعد المحاولة.`:`After every new extension update, press “Reload” on the ${browserName} extensions page, then retry.`}</li>
      </ol>
      <h3>{ar?'المواقع المدعومة':'Supported sites'}</h3><p className="hint">{ar?`مستقل ونفذلي فقط. خمسات وكاف غير مشمولين أبدًا: لا أزرار تقديم سريع ولا تجهيز في ${browserName} لهما.`:`Mostaql and Nafezly only. Khamsat and KAF are never included: no Quick Apply buttons and no ${browserName} preparation for them.`}</p>
      <h3>{ar?'أكثر 7 مشاكل شائعة وحلّها':'Seven most common problems and fixes'}</h3>
      <ul>
        <li><strong>{ar?'لم تسجّل الدخول:':'Not signed in:'}</strong> {ar?`سجّل دخولك إلى الموقع في بروفايل ${browserName} المختار ثم أعد المحاولة.`:`Sign in to the website in your selected ${browserName} profile, then retry.`}</li>
        <li><strong>{ar?'مسودة موجودة في النموذج:':'Existing draft in the form:'}</strong> {ar?'راجع المسودة الموجودة في الموقع وقدّمها أو احذفها ثم أعد المحاولة؛ لا نستبدل مسودتك أبدًا.':'Review the existing draft on the site, submit or delete it, then retry; your draft is never overwritten.'}</li>
        <li><strong>{ar?'البروفايل غير متصل أو انتهت المهلة:':'Profile not connected or timed out:'}</strong> {ar?`افتح بروفايل ${browserName} المختار بنفسك وانتظر حتى يصبح متصلًا ثم أعد المحاولة.`:`Open the selected ${browserName} profile yourself, wait until it connects, then retry.`}</li>
        <li><strong>{ar?'النص أطول من حقل العرض في الموقع:':'Text longer than the site field:'}</strong> {ar?'اختصر نص القالب أو العرض ليكون داخل حدود الحقل ثم أعد المحاولة.':'Shorten the template or proposal text within the site field limit, then retry.'}</li>
        <li><strong>{ar?'الإضافة لم تُعاد تهيئتها بعد التحديث:':'Extension not reloaded after update:'}</strong> {ar?`اضغط «إعادة تحميل» في صفحة إضافات ${browserName} بعد كل تحديث ثم أعد المحاولة.`:`Press “Reload” on the ${browserName} extensions page after every update, then retry.`}</li>
        <li><strong>{ar?'قالب افتراضي فارغ:':'Empty default template:'}</strong> {ar?'أضف قالبًا للبروفايل الافتراضي من الإعدادات أو استخدم «التقديم السريع بمساعد العروض».':'Add a template to the default profile in Settings, or use “Quick Apply with Assistant”.'}</li>
        <li><strong>{ar?'مسودة محفوظة فارغة:':'Empty saved draft:'}</strong> {ar?'حرّر المسودة الفارغة أو احذفها في مساعد العروض؛ «التقديم السريع بمساعد العروض» يعيد استخدامها.':'Edit or delete the empty draft in the Proposal Assistant; “Quick Apply with Assistant” reuses it.'}</li>
      </ul>
    </details>
    </details>
    <label className="set-row"><span>{ar?'تفعيل التقديم السريع':'Enable Quick Apply'}</span><input type="checkbox" checked={draft.enabled} disabled={busy||!ready} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/></label>
    <p id="quick-template-source" className="hint">{ar?`القالب من البروفايل الافتراضي: ${profileName}`:`Template from default profile: ${profileName}`} <button className="btn sm" onClick={()=>go({name:'settings',section:'ai'})}>{ar?'تعديل':'Edit'}</button></p>
    <label className="set-row"><span>{ar?'موضع السعر داخل الميزانية (%)':'Position within budget (%)'}</span><input className="input" type="number" disabled={busy} min={0} max={100} step={1} value={Number.isFinite(draft.budgetPositionPercent)?draft.budgetPositionPercent:''} onChange={e=>setDraft({...draft,budgetPositionPercent:e.target.valueAsNumber})}/></label>
    <input aria-label={ar?'موضع السعر':'Budget position'} type="range" disabled={busy} min={0} max={100} step={1} value={Number.isFinite(draft.budgetPositionPercent)?draft.budgetPositionPercent:0} onChange={e=>setDraft({...draft,budgetPositionPercent:Number(e.target.value)})}/>
    <label className="set-row"><span>{ar?'أيام إضافية فوق مدة العميل':'Extra days beyond client duration'}</span><input className="input" type="number" disabled={busy} min={0} max={365} step={1} value={Number.isFinite(draft.extraDays)?draft.extraDays:''} onChange={e=>setDraft({...draft,extraDays:e.target.valueAsNumber})}/></label>
    <p className="hint">{ar?'مثال: ميزانية 25–50 دولارًا، مدة 5 أيام →':'Example: $25–50 budget, 5 days →'} <b>{quickPrice(25,50,draft.budgetPositionPercent)??'—'} USD / {Number.isInteger(draft.extraDays)?5+draft.extraDays:'—'} {ar?'أيام':'days'}</b></p>
    {!validQuickApply(draft)&&<p className="field-err" role="status">{ar?'حدد نسبة من 0 إلى 100 وأيامًا صحيحة من 0 إلى 365.':'Enter a position from 0 to 100, and whole extra days from 0 to 365.'}</p>}
    <button className="btn primary" disabled={busy||!validQuickApply(draft)} onClick={()=>void save()}>{ar?'حفظ الإعدادات':'Save settings'}</button>
    <p className="hint" role="status">{dirty?(ar?'تعديلات غير محفوظة':'Unsaved changes'):(ar?'الإعدادات محفوظة':'Settings saved')}</p>
    {status?.lastJob&&<p role="status">{phaseText(status.lastJob.phase,ar,status.lastJob.error,status.lastJob.browser)} {activePhase(status.lastJob.phase)&&<button className="btn sm" disabled={busy} onClick={()=>void act({action:'cancel'})}>{ar?'إلغاء التجهيز':'Cancel preparation'}</button>}</p>}
    <p className="hint">{ar?'0% للحد الأدنى و100% للحد الأعلى. البيانات الناقصة تُدخل يدويًا؛ المسودة الموجودة لا تُستبدل. القالب يدخل في تصدير الإعدادات؛ مفاتيح الربط لا تدخل فيه.':'0% selects the minimum and 100% the maximum. Missing values require manual input; existing drafts are preserved. Settings exports include the template but exclude pairing keys.'}</p><p role="status">{message}</p>
    {unsavedDialog}
  </section>
}
