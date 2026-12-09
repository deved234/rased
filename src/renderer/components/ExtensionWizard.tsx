import React from 'react'
import type { ExtensionAction } from '@shared/api.js'
import { BROWSER_NAMES, resolveExtensionBrowser, type ExtensionBrowserChoice } from '@shared/extension/browsers.js'
import type { PairRequest } from '@shared/extension/protocol.js'
import { quickApplySupported } from '@shared/quickApply.js'
import { rased } from '../api.js'
import type { Lang } from '../i18n.js'
import { activePhase, extensionReloadText, useExtensionStatus, useQuickEnabled } from './extensionStatus.js'
import { ExtensionBrowserPicker } from './ExtensionBrowserPicker.js'
import { useDialogFocus } from './ui.js'

const wizardEvents = new EventTarget()

export function openExtensionWizard(): void {
  wizardEvents.dispatchEvent(new Event('open'))
}

export function ExtensionWizard({ lang }: { lang: Lang }): React.ReactElement | null {
  const [opener, setOpener] = React.useState<HTMLElement | null | undefined>(undefined)
  React.useEffect(() => {
    const open = (): void => {
      const focused = document.activeElement
      setOpener(current => current === undefined ? focused instanceof HTMLElement ? focused : null : current)
    }
    wizardEvents.addEventListener('open', open)
    return () => wizardEvents.removeEventListener('open', open)
  }, [])
  if (opener === undefined || !quickApplySupported(rased.platform)) return null
  return <WizardDialog lang={lang} opener={opener} onClose={() => setOpener(undefined)} />
}

function WizardDialog({ lang, opener, onClose }: { lang: Lang; opener: HTMLElement | null; onClose: () => void }): React.ReactElement {
  const status = useExtensionStatus()
  const enabled = useQuickEnabled()
  const [page, setPage] = React.useState<number | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [feedback, setFeedback] = React.useState('')
  const [label, setLabel] = React.useState('')
  const [browserChoice, setBrowserChoice] = React.useState<ExtensionBrowserChoice | null>(null)
  const [confirmation, setConfirmation] = React.useState<PairRequest | null>(null)
  const [showLoadHint, setShowLoadHint] = React.useState(false)
  const completed = React.useRef(false)
  const opened = React.useRef(false)
  const dialog = React.useRef<HTMLDialogElement>(null)
  const heading = React.useRef<HTMLHeadingElement>(null)
  const report = (feature: 'extension_wizard_opened' | 'extension_wizard_completed'): void => {
    void rased.featureUsed(feature).catch(() => {})
  }
  const ar = lang === 'ar'
  const choice = browserChoice ?? status?.browserChoice ?? 'auto'
  const browser = BROWSER_NAMES[status?.browser ?? 'chrome']
  const t = (arabic: string, english: string): string => ar ? arabic : english
  const needsReload = !!status?.clients.some(client => client.outdated && (client.selected || client.connected))
  const prepared = !!status?.installed && !!status.registered
  const loaded = !!status?.extensionSeen || !!status?.clients.length
  const paired = !!status?.selectedId
  const step = page === 5 && !paired ? 4 : page
  const jobActive = !!status?.assistant || !!status?.lastJob && activePhase(status.lastJob.phase)
  const matching = confirmation && status?.pairing.find(request => request.id === confirmation.id && request.code === confirmation.code)

  React.useEffect(() => {
    if (page === null && status) setPage(-1)
  }, [page, status])

  React.useLayoutEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    if (!opened.current) {
      opened.current = true
      report('extension_wizard_opened')
    }
    return () => {
      panel.close()
      if (opener?.isConnected) opener.focus()
    }
  }, [opener])

  useDialogFocus(dialog)
  React.useLayoutEffect(() => { heading.current?.focus() }, [step, matching?.id])

  React.useEffect(() => {
    if (step === 5 && !completed.current) {
      completed.current = true
      report('extension_wizard_completed')
    }
  }, [step])

  async function perform(action: ExtensionAction | 'enable', success = '', failure = t('تعذر إتمام الخطوة. حاول مرة أخرى.', 'This step could not be completed. Try again.')): Promise<void> {
    setBusy(true)
    setFeedback('')
    try {
      if (action === 'enable') {
        const { quickApply } = await rased.getSettings()
        await rased.updateSettings({ quickApply: { ...quickApply, enabled: true } })
        setFeedback(success)
      } else {
        const result = await rased.extensionAction(action)
        setFeedback(result.ok ? success : failure)
      }
    } catch {
      setFeedback(failure)
    } finally {
      setBusy(false)
    }
  }

  function move(next: number): void {
    setConfirmation(null)
    setFeedback('')
    setPage(next)
  }

  async function chooseBrowser(): Promise<void> {
    setBusy(true)
    setFeedback('')
    try {
      if (choice !== status?.browserChoice) await rased.updateSettings({ extensionBrowser: choice })
      const nextBrowser = resolveExtensionBrowser(choice, status?.installedBrowsers ?? [])
      setLabel(BROWSER_NAMES[nextBrowser])
      move(needsReload && prepared && nextBrowser === status?.browser ? 0 : 1)
    } catch {
      setFeedback(t('تعذر حفظ اختيار المتصفح. حاول مرة أخرى.', 'Could not save the browser choice. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const openExtensions = <button className="btn primary" disabled={busy} onClick={() => void perform({ action: 'chrome-extensions' }, '', t(`تعذر فتح ${browser}. انسخ العنوان وافتحه في ${browser}.`, `Could not open ${browser}. Copy the address and open it there.`))}>
    {t(`افتح صفحة الإضافات في ${browser}`, `Open ${browser}’s extensions page`)}
  </button>
  const copyAddress = <button className="btn" disabled={busy} onClick={() => void perform({ action: 'copy-extensions-url' }, t('تم نسخ العنوان.', 'Address copied.'))}>{t('انسخ العنوان', 'Copy address')}</button>
  const loadHint = t(`إذا لم تظهر علامة ✓، تأكد من تحميل الإضافة في ${browser} دون أخطاء.`, 'If you don’t see a ✓, check that the extension loaded without errors.')
  const folderHint = rased.platform === 'darwin'
    ? t(`المجلد مخفي. في نافذة اختيار المجلد في ${browser}، اضغط ‎Cmd+Shift+G‎، ثم ألصق المسار واضغط Enter.`, `The folder is hidden. In ${browser}’s folder picker, press Cmd+Shift+G, paste the path and press Enter.`)
    : rased.platform === 'linux'
      ? t('اضغط ‎Ctrl+L‎، ثم ألصق المسار واضغط Enter.', 'Press Ctrl+L, paste the path and press Enter.')
      : t('ألصق المسار في شريط العنوان أعلى نافذة اختيار المجلد، ثم اضغط Enter.', 'Paste the path into the address bar at the top of the folder picker and press Enter.')

  const titles = [
    t('أعد تحميل إضافة راصد', 'Reload the RASED extension'),
    t('جهّز ملفات الإضافة', 'Prepare the extension files'),
    t('فعّل وضع المطوّر', 'Turn on Developer mode'),
    t('حمّل إضافة راصد', 'Load the RASED extension'),
    matching ? t('هل الرمزان متطابقان؟', 'Do the codes match?') : t('اربط إضافة راصد', 'Pair the RASED extension'),
    t('إضافة راصد جاهزة', 'The RASED extension is ready')
  ]
  const stepNumber = step === -1 ? 1 : (step ?? 0) + 1
  const done = step === 0 ? !needsReload : step === 1 ? prepared : step === 3 ? loaded : step === 4 && paired
  const canAdvance = step === 1 ? prepared : step === 4 ? paired && !matching : true

  return <dialog ref={dialog} className="dialog extension-wizard" role="dialog" aria-modal="true" aria-labelledby="extension-wizard-title"
    lang={lang} dir={ar ? 'rtl' : 'ltr'} onCancel={event => { event.preventDefault(); onClose() }}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }}>
    {step !== null && step !== 0 && <p className="extension-wizard-progress">{t(`خطوة ${stepNumber} من 6`, `Step ${stepNumber} of 6`)}</p>}
    <h2 id="extension-wizard-title" ref={heading} tabIndex={-1}>{step === null ? t(`تركيب إضافة ${browser}`, 'Set up the RASED extension') : step === -1 ? t('اختر المتصفح', 'Choose your browser') : titles[step]}</h2>
    {step === null && <p role="status">{t('جارٍ التحقق…', 'Checking…')}</p>}
    {step !== null && <div role="status">{done && <p className="extension-wizard-check">✓ {t('تمت هذه الخطوة', 'Step complete')}</p>}</div>}
    {status?.error && <div className="extension-wizard-error" role="alert">
      <p>{t(`تعذر الاتصال بإضافة ${browser}. اضغط «جهّز الملفات» لإصلاحها، ثم أعد تشغيل راصد.`, `RASED couldn’t connect to the ${browser} extension. Use Prepare files to repair it, then restart RASED.`)}</p>
      {step !== 1 && step !== -1 && <button className="btn" disabled={busy} onClick={() => move(1)}>{t('انتقل إلى تجهيز الملفات', 'Go to Prepare files')}</button>}
    </div>}

    {step === -1 && <>
      <p>{t('اختر المتصفح الذي ستثبّت فيه إضافة راصد وتربطها.', 'Choose where you will install and pair the RASED extension.')}</p>
      <ExtensionBrowserPicker ar={ar} status={status} value={choice} disabled={busy || jobActive} onChange={setBrowserChoice} />
    </>}
    {step === 0 && <>
      {needsReload && <p role="status">{extensionReloadText(ar, browser)}</p>}
      <p>{t(`اضغط «إعادة تحميل» في بطاقة راصد بصفحة إضافات ${browser}.`, `Press Reload on the RASED card on ${browser}’s extensions page.`)}</p>
      <div className="extension-wizard-buttons">{openExtensions}{copyAddress}</div>
    </>}
    {step === 1 && <>
      <p>{t('سيضع راصد ملفات الإضافة في مجلد على جهازك.', 'RASED will put the extension files in a folder on your device.')}</p>
      <button className="btn primary" disabled={busy || jobActive} onClick={() => void perform({ action: 'prepare' })}>{t('جهّز الملفات', 'Prepare files')}</button>
      {jobActive && <p className="hint">{t('انتظر حتى ينتهي تجهيز العرض الجاري.', 'Wait for the current proposal preparation to finish.')}</p>}
    </>}
    {step === 2 && <>
      <p>{t('فعّل «وضع المطوّر» في الزاوية العلوية من الصفحة.', 'Turn on Developer mode in the top corner of the page.')}</p>
      <div className="extension-wizard-buttons">{openExtensions}{copyAddress}</div>
    </>}
    {step === 3 && <>
      <p>{t('اضغط «تحميل إضافة غير مضغوطة» واختر مجلد راصد.', 'Click Load unpacked and choose RASED’s folder.')}</p>
      <code className="extension-wizard-path" dir="ltr">{status?.folder}</code>
      <div className="extension-wizard-buttons">
        <button className="btn primary" disabled={busy || !prepared} onClick={() => void perform({ action: 'copy-path' }, t('تم نسخ المسار.', 'Path copied.'))}>{t('انسخ المسار', 'Copy path')}</button>
        <button className="btn" disabled={busy || !prepared} onClick={() => void perform({ action: 'folder' })}>{t('افتح المجلد', 'Open folder')}</button>
      </div>
      <p className="hint">{folderHint}</p>
    </>}
    {step === 4 && (matching ? <>
      <p>{t(`تأكد أن الرمز في ${browser} مطابق لهذا الرمز قبل الربط.`, `Check that ${browser} shows this same code before pairing.`)}</p>
      <strong className="extension-wizard-code" dir="ltr">{matching.code}</strong>
      <div className="extension-wizard-buttons">
        <button className="btn" disabled={busy} onClick={() => setConfirmation(null)}>{t('إلغاء التأكيد', 'Cancel confirmation')}</button>
        <button className="btn primary" disabled={busy} onClick={() => {
          setConfirmation(null)
          void perform({ action: 'approve', id: matching.id, code: matching.code, label }, '', t(`تعذر الربط. اطلب رمزًا جديدًا من ${browser} وحاول مرة أخرى.`, `Pairing failed. Request a new code in ${browser} and try again.`))
        }}>{t('نعم، اربط الإضافة', 'Yes, pair the extension')}</button>
      </div>
    </> : <>
      <p>{t(`اضغط أيقونة راصد في ${browser} ثم «طلب الربط».`, `Click the RASED icon in ${browser}, then Request pairing.`)}</p>
      {showLoadHint && !loaded && <p className="hint">{loadHint}</p>}
      {confirmation && <p role="status">{t(`انتهت صلاحية الرمز. اطلب رمزًا جديدًا من ${browser}.`, `The code expired. Request a new code in ${browser}.`)}</p>}
      {!!status?.pairing.length && <label className="extension-wizard-label">
        {t('اسم البروفايل', 'Profile label')}
        <input className="input" maxLength={60} value={label} onChange={event => setLabel(event.target.value)} />
      </label>}
      {status?.pairing.map(request => <div className="extension-wizard-pair" key={request.id}>
        <strong className="extension-wizard-code" dir="ltr">{request.code}</strong>
        <button className="btn primary" disabled={busy || !label.trim()} onClick={() => setConfirmation(request)}>{t('الرمز مطابق، اربط', 'Codes match, pair')}</button>
      </div>)}
    </>)}
    {step === 5 && <>
      <p>{t('التقديم السريع يملأ نموذج العرض فقط. راجع العرض واضغط «تقديم» بنفسك. راصد لا يرسل العرض.', 'Quick Apply only fills in the offer form. Review it and press Submit yourself. RASED never submits offers.')}</p>
      <button className="btn primary" disabled={busy || !!enabled || !prepared} onClick={() => void perform('enable')}>
        {enabled ? t('التقديم السريع مفعّل', 'Quick Apply is on') : t('فعّل التقديم السريع', 'Turn on Quick Apply')}
      </button>
    </>}
    {feedback && <p className="hint" role="status">{feedback}</p>}

    <div className="actions">
      <button className="btn" onClick={onClose}>{t('إغلاق', 'Close')}</button>
      {step !== null && step >= 0 && <button className="btn" disabled={busy} onClick={() => matching ? setConfirmation(null) : move(step <= 1 ? -1 : step - 1)}>{t('السابق', 'Back')}</button>}
      {step !== null && step < 5 && <button className="btn primary" disabled={busy || !canAdvance || (step === -1 && jobActive && choice !== status?.browserChoice)} onClick={() => {
        if (step === -1) { void chooseBrowser(); return }
        if (step === 3) setShowLoadHint(!loaded)
        move(step === 0 && paired && prepared ? 5 : step === 1 && needsReload ? 0 : step + 1)
      }}>{t('التالي', 'Next')}</button>}
    </div>
  </dialog>
}
