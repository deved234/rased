import React from 'react'
import { BROWSER_NAMES, type ExtensionBrowser } from '@shared/extension/browsers.js'
import { KHAMSAT_LINK_CONSENT, type KhamsatLinkAction, type KhamsatLinkState, type KhamsatLinkStatus } from '@shared/khamsatLink.js'
import type { Lang } from '../i18n.js'
import { rased } from '../api.js'
import { ConfirmDialog, useDialogFocus } from './ui.js'

const STATE_TEXT: Record<KhamsatLinkState, { ar: string; en: string }> = {
  unlinked: { ar: 'غير مربوط', en: 'Not linked' },
  'signing-in': { ar: 'في انتظار تسجيل دخولك', en: 'Waiting for you to sign in' },
  checking: { ar: 'جارٍ التأكد من الدخول…', en: 'Checking the sign-in…' },
  unlinking: { ar: 'جارٍ الفصل…', en: 'Unlinking…' },
  linked: { ar: 'مربوط', en: 'Linked' },
  'signin-needed': { ar: 'محتاج تسجيل دخول', en: 'Sign-in needed' },
  blocked: { ar: 'خمسات أوقف الوصول مؤقتًا', en: 'Khamsat paused access' },
  'browser-missing': { ar: 'المتصفح غير موجود', en: 'Browser not found' },
  'check-failed': { ar: 'تعذر التأكد من الدخول', en: 'Could not confirm the sign-in' }
}

function stateHelp(status: KhamsatLinkStatus, ar: boolean): string {
  const name = status.browser ? BROWSER_NAMES[status.browser] : ''
  switch (status.state) {
    case 'unlinked': return ar ? 'خمسات بقى يعرض الطلبات للأعضاء المسجلين فقط. اربط حسابك مرة واحدة علشان تنبيهات خمسات تشتغل.' : 'Khamsat now shows requests to signed-in members only. Link your account once so Khamsat alerts work.'
    case 'signing-in': return ar ? `اتفتحت نافذة ${name} منفصلة. سجّل دخولك في خمسات، ولما تظهر قائمة الطلبات ارجع هنا واضغط «سجّلت الدخول».` : `A separate ${name} window opened. Sign in to Khamsat, and when the requests list appears come back here and press “I have signed in”.`
    case 'checking': return ar ? 'ممكن ياخد لحد دقيقة.' : 'This can take up to a minute.'
    case 'unlinking': return ar ? 'بيتمسح تسجيل الدخول من جهازك.' : 'Deleting the sign-in from this device.'
    case 'linked': return ar ? `راصد بيقرأ قائمة الطلبات كل دقيقة تقريبًا عن طريق ${name} شغال في الخلفية من غير نافذة. بيقف مع إيقاف الرصد أو قفل راصد.` : `RASED reads the requests list about once a minute through ${name} running in the background without a window. It stops when you pause monitoring or quit RASED.`
    case 'signin-needed': return ar ? 'الدخول انتهى أو لم يكتمل. سجّل دخولك مرة تانية علشان الرصد يرجع.' : 'The sign-in expired or was not completed. Sign in again to resume monitoring.'
    case 'blocked': return ar ? 'راصد وقف القراءة علشان يحافظ على حسابك. استنى شوية، وافتح خمسات من متصفحك وتأكد إنه شغال، وبعدها جرّب تاني.' : 'RASED stopped reading to protect your account. Wait a while, check that Khamsat works in your own browser, then try again.'
    case 'browser-missing': return ar ? `${name} لم يعد موجودًا على جهازك. ثبّته من جديد أو اربط بمتصفح تاني.` : `${name} is no longer on this computer. Install it again or link with another browser.`
    case 'check-failed': return ar ? 'قائمة الطلبات لم تفتح. تأكد من الإنترنت وجرّب تاني، أو سجّل دخولك من جديد.' : 'The requests list did not open. Check your connection and try again, or sign in again.'
  }
}

function ConsentDialog({ ar, installed, initial, onClose, onAccept }: { ar: boolean; installed: ExtensionBrowser[]; initial: ExtensionBrowser | null; onClose: () => void; onAccept: (browser: ExtensionBrowser) => void }): React.ReactElement {
  const panelRef = React.useRef<HTMLDivElement>(null)
  useDialogFocus(panelRef)
  const [browser, setBrowser] = React.useState<ExtensionBrowser | undefined>(initial && installed.includes(initial) ? initial : installed[0])
  const [accepted, setAccepted] = React.useState(false)
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  const title = ar ? 'ربط حساب خمسات' : 'Link your Khamsat account'
  return <>
    <div className="scrim" onClick={onClose} />
    <div ref={panelRef} className="dialog khamsat-link-dialog" role="dialog" aria-modal="true" aria-label={title}>
      <h2>{title}</h2>
      <p className="muted">{ar ? 'هتتفتح نافذة متصفح منفصلة خاصة براصد. تسجّل دخولك فيها بنفسك مرة واحدة، بحساب جوجل أو بالإيميل.' : 'A separate browser window just for RASED opens. You sign in there yourself once, with Google or with your email.'}</p>
      <ul>
        <li>{ar ? 'راصد بيقرأ قائمة الطلبات فقط. مش بيقرأ كلمة السر ولا الكوكيز، ومش بيقدّم ولا بيرد مكانك.' : 'RASED reads the requests list only. It never reads your password or cookies, and never applies or replies for you.'}</li>
        <li>{ar ? 'الدخول بيتحفظ على جهازك فقط، منفصل عن متصفحك العادي، ومش بيدخل في النسخ الاحتياطية. أي حد يقدر يستخدم حساب جهازك ممكن يوصل له.' : 'The sign-in stays on this device only, separate from your normal browser, and is left out of backups. Anyone who can use your computer account may be able to reach it.'}</li>
        <li>{ar ? 'المتصفح ده هيفضل شغال في الخلفية من غير نافذة طول ما الرصد شغال، وبيستهلك حوالي 500 ميجا من الذاكرة.' : 'That browser keeps running in the background, without a window, while monitoring runs, and uses about 500 MB of memory.'}</li>
      </ul>
      <p className="khamsat-link-risk" role="note"><strong>{ar ? 'انتبه: ' : 'Please note: '}</strong>{ar ? 'شروط خمسات بتذكر استخدام برامج مخصصة للمنصة ضمن أسباب إيقاف الحساب. راصد بيقرأ بهدوء، لكن مفيش ضمان، والقرار ليك.' : 'Khamsat’s terms list using software made for the platform among the reasons for suspending an account. RASED reads gently, but there is no guarantee. The decision is yours.'}</p>
      {installed.length > 0
        ? <label className="set-row"><span>{ar ? 'المتصفح' : 'Browser'}</span><select className="select" value={browser} onChange={event => setBrowser(installed.find(item => item === event.target.value))}>{installed.map(item => <option key={item} value={item}>{BROWSER_NAMES[item]}</option>)}</select></label>
        : <p className="field-err" role="alert">{ar ? 'محتاج Google Chrome أو Microsoft Edge أو Brave على جهازك. ثبّت واحد منهم وجرّب تاني.' : 'You need Google Chrome, Microsoft Edge or Brave on this computer. Install one and try again.'}</p>}
      <label className="khamsat-link-accept"><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} /><span>{ar ? 'فهمت، وموافق إن راصد يقرأ قائمة الطلبات من حسابي.' : 'I understand, and I agree that RASED reads the requests list from my account.'}</span></label>
      <div className="actions">
        <button type="button" className="btn primary" disabled={!accepted || !browser} onClick={() => browser && onAccept(browser)}>{ar ? 'افتح نافذة الدخول' : 'Open the sign-in window'}</button>
        <button type="button" className="btn" onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</button>
      </div>
    </div>
  </>
}

export function KhamsatLinkSettings({ lang }: { lang: Lang }): React.ReactElement | null {
  const ar = lang === 'ar'
  const [status, setStatus] = React.useState<KhamsatLinkStatus | null>(null)
  const [dialog, setDialog] = React.useState<'consent' | 'disconnect' | null>(null)
  const [busy, setBusy] = React.useState(false), [error, setError] = React.useState(false)
  React.useEffect(() => {
    let alive = true
    const refresh = (): void => { void rased.getKhamsatLink().then(value => { if (alive) setStatus(value) }).catch(() => undefined) }
    refresh()
    const off = rased.onKhamsatLinkChanged(value => { if (alive) setStatus(value) })
    return () => { alive = false; off() }
  }, [])
  const act = (action: KhamsatLinkAction): void => {
    setBusy(true); setError(false)
    void rased.khamsatLinkAction(action).then(result => setError(!result.ok)).catch(() => setError(true)).finally(() => setBusy(false))
  }
  // Look for newly installed browsers when the dialog opens.
  const openConsent = (): void => { void rased.getKhamsatLink().then(value => { setStatus(value); setDialog('consent') }).catch(() => setError(true)) }
  if (!status) return null
  const { state } = status
  const idle = state !== 'signing-in' && state !== 'checking' && state !== 'unlinking'
  return <div className="khamsat-link" data-khamsat-link={state}>
    <div className="set-row">
      <span>{ar ? 'حساب خمسات' : 'Khamsat account'}</span>
      <span role="status">{STATE_TEXT[state][lang]}</span>
      <span className="khamsat-link-actions">
        {state === 'signing-in' && <><button className="btn sm primary" data-link-action="finish" disabled={busy} onClick={() => act({ action: 'finish' })}>{ar ? 'سجّلت الدخول' : 'I have signed in'}</button><button className="btn sm" data-link-action="cancel" onClick={() => act({ action: 'cancel' })}>{ar ? 'إلغاء' : 'Cancel'}</button></>}
        {(state === 'blocked' || (state === 'check-failed' && status.browser)) && <button className="btn sm primary" data-link-action="retry" disabled={busy} onClick={() => act({ action: 'retry' })}>{ar ? 'جرّب تاني' : 'Try again'}</button>}
        {idle && state !== 'linked' && state !== 'blocked' && <button className={state === 'check-failed' ? 'btn sm' : 'btn sm primary'} data-link-action="connect" disabled={busy} onClick={openConsent}>{state === 'unlinked' ? ar ? 'ربط خمسات' : 'Link Khamsat' : ar ? 'سجّل الدخول من جديد' : 'Sign in again'}</button>}
        {idle && status.browser && <button className="btn sm" data-link-action="disconnect" disabled={busy} onClick={() => setDialog('disconnect')}>{ar ? 'فصل خمسات' : 'Unlink Khamsat'}</button>}
      </span>
    </div>
    <p className="hint">{stateHelp(status, ar)}</p>
    {error && <p className="field-err" role="alert">{ar ? 'تعذر تنفيذ الطلب. جرّب تاني.' : 'Could not complete the request. Try again.'}</p>}
    {dialog === 'consent' && <ConsentDialog ar={ar} installed={status.installedBrowsers} initial={status.browser} onClose={() => setDialog(null)} onAccept={browser => { setDialog(null); act({ action: 'connect', browser, consent: KHAMSAT_LINK_CONSENT }) }} />}
    {dialog === 'disconnect' && <ConfirmDialog
      lang={lang}
      danger
      title={ar ? 'فصل حساب خمسات؟' : 'Unlink your Khamsat account?'}
      body={ar ? 'هيتمسح تسجيل الدخول الخاص براصد من جهازك وتقف تنبيهات خمسات. الطلبات المحفوظة ومتصفحك العادي مش هيتأثروا.' : 'RASED’s sign-in is deleted from this device and Khamsat alerts stop. Saved requests and your normal browser are not affected.'}
      confirmLabel={ar ? 'فصل ومسح الدخول' : 'Unlink and delete the sign-in'}
      onCancel={() => setDialog(null)}
      onConfirm={() => { setDialog(null); act({ action: 'disconnect' }) }}
    />}
  </div>
}
