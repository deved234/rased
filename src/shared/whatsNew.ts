export interface WhatsNewEntry {
  version: string
  date: string
  highlights: { icon: string; title: { ar: string; en: string }; body: { ar: string; en: string } }[]
}

/** Release versions only. Do not coerce malformed or prerelease settings. */
export function isReleaseVersion(value: unknown): value is string {
  return typeof value === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)
    && value.split('.').every(part => Number.isSafeInteger(Number(part)))
}

function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number), right = b.split('.').map(Number)
  return (left[0] ?? 0) - (right[0] ?? 0) || (left[1] ?? 0) - (right[1] ?? 0) || (left[2] ?? 0) - (right[2] ?? 0)
}

/** null denotes saved legacy settings; fresh installs are initialized to currentVersion. */
export function selectWhatsNew(seen: string | null, currentVersion: string, entries: readonly WhatsNewEntry[] = WHATS_NEW): WhatsNewEntry[] {
  if (!isReleaseVersion(currentVersion) || seen !== null && (!isReleaseVersion(seen) || compareVersions(seen, currentVersion) >= 0)) return []
  return entries.filter(entry => isReleaseVersion(entry.version) && entry.highlights.length > 0
    && compareVersions(entry.version, currentVersion) <= 0 && (seen === null || compareVersions(entry.version, seen) > 0))
    .sort((a, b) => compareVersions(b.version, a.version)).slice(0, 3)
}

/** Manual review is limited to the latest release supported by the installed version. */
export function selectLatestWhatsNew(currentVersion: string, entries: readonly WhatsNewEntry[] = WHATS_NEW): WhatsNewEntry[] {
  return selectWhatsNew(null, currentVersion, entries).slice(0, 1)
}

// Newest release first; the owner confirms version and date before publishing.
export const WHATS_NEW: readonly WhatsNewEntry[] = [{
  version: '0.17.0',
  date: '2027-01-01',
  highlights: [
    { icon: 'bell', title: { ar: 'اربط خمسات لتعود تنبيهاته', en: 'Link Khamsat to get its alerts back' }, body: { ar: 'أصبح خمسات يعرض الطلبات للأعضاء المسجلين فقط. افتح الإعدادات ← المتابعة، واضغط «ربط خمسات»، وسجّل دخولك مرة واحدة.', en: 'Khamsat now shows requests to signed-in members only. Open Settings → Watching, press “Link Khamsat”, and sign in once.' } },
    { icon: 'info', title: { ar: 'الربط اختياري والدخول على جهازك', en: 'Optional, and kept on your device' }, body: { ar: 'يقرأ راصد قائمة الطلبات فقط، ولا يقرأ كلمة السر. اقرأ التنبيه الخاص بشروط خمسات قبل الموافقة، ويمكنك فصل الحساب في أي وقت.', en: 'RASED reads the requests list only, never your password. Read the note about Khamsat’s terms before you agree. You can unlink at any time.' } }
  ]
}, {
  version: '0.16.2',
  date: '2026-12-23',
  highlights: [
    { icon: 'bell', title: { ar: 'رصد خمسات يعمل من جديد', en: 'Khamsat monitoring works again' }, body: { ar: 'نقل خمسات طلبات الخدمات إلى صفحة جديدة فتوقف رصدها. أصبح راصد يقرأ الصفحة الجديدة، وتعود تنبيهات الطلبات الجديدة وحدها بعد التحديث.', en: 'Khamsat moved its service requests to a new page, which stopped monitoring. RASED now reads the new page, and alerts for new requests come back by themselves after the update.' } },
    { icon: 'external', title: { ar: 'روابط خمسات الجديدة', en: 'New Khamsat links' }, body: { ar: 'يفتح راصد طلبات خمسات بروابطها الجديدة من القائمة ومن التنبيه.', en: 'RASED opens Khamsat requests with their new links, from the list and from alerts.' } }
  ]
}, {
  version: '0.16.1',
  date: '2026-12-12',
  highlights: [
    { icon: 'bell', title: { ar: 'رصد خمسات يعمل من جديد', en: 'Khamsat monitoring works again' }, body: { ar: 'غيّر خمسات شكل صفحة «طلبات الخدمات غير الموجودة» فتوقف رصدها. أصبح راصد يقرأ الشكل الجديد، وتعود تنبيهات طلبات خمسات الجديدة وحدها بعد التحديث.', en: 'Khamsat redesigned its service requests page, which stopped monitoring. RASED now reads the new page, and alerts for new Khamsat requests come back by themselves after the update.' } },
    { icon: 'info', title: { ar: 'لن تصلك طلبات قديمة', en: 'No old requests' }, body: { ar: 'ينبّهك راصد للطلبات الجديدة فقط، لا لطلب قديم عاد لأعلى القائمة بسبب تعليق جديد.', en: 'RASED alerts you only to new requests, not to an old request that moved back to the top because of a new comment.' } }
  ]
}, {
  version: '0.16.0',
  date: '2026-12-10',
  highlights: [
    { icon: 'info', title: { ar: 'مشروع لمرة واحدة أو عقد متجدد', en: 'One-time project or recurring contract' }, body: { ar: 'يبيّن راصد نوع مشروع مستقل: مبلغ ثابت أو عقد يتجدد كل أسبوع أو شهر أو 3 أشهر، مع سعر الفترة. صفِّ المشاريع والتنبيهات حسب النوع.', en: 'RASED shows each Mostaql project’s type: a fixed amount, or a contract that renews every week, month or 3 months, with the price per period. Filter projects and alerts by type.' } },
    { icon: 'edit', title: { ar: 'عروض للعقود المتجددة', en: 'Proposals for recurring contracts' }, body: { ar: 'يكتب مساعد العروض ما ستنجزه في كل فترة، ويضع التقديم السريع سعر فترة واحدة. راجع العرض وقدّمه بنفسك.', en: 'The Proposal Assistant describes what you will deliver each period, and Quick Apply enters the price for one period. Review it and submit it yourself.' } },
    { icon: 'globe', title: { ar: 'التقديم السريع على Edge وBrave', en: 'Quick Apply in Edge and Brave' }, body: { ar: 'اختر متصفحك من الإعدادات ← التقديم السريع. إذا طلب منك راصد إعادة تحميل الإضافة بعد التحديث، فافعل ذلك مرة واحدة.', en: 'Choose your browser in Settings → Quick Apply. If RASED asks you to reload the extension after the update, do it once.' } },
    { icon: 'external', title: { ar: 'مساعد العروض يتبع إعدادات Proxy', en: 'The Proposal Assistant follows your proxy' }, body: { ar: 'يتبع مساعد العروض الآن إعدادات Proxy وVPN في Windows، مثل الرصد.', en: 'The Proposal Assistant now follows your Windows proxy and VPN settings, like monitoring does.' } }
  ]
}, {
  version: '0.15.0',
  date: '2026-12-04',
  highlights: [
    { icon: 'globe', title: { ar: 'التقديم السريع على Mac وLinux', en: 'Quick Apply on Mac and Linux' }, body: { ar: 'يملأ راصد نموذج العرض على مستقل ونفذلي في Google Chrome فقط. راجع العرض وأرسله بنفسك.', en: 'RASED fills in the proposal form on Mostaql and Nafezly in Google Chrome only. Review it and submit it yourself.' } },
    { icon: 'external', title: { ar: 'تركيب إضافة Chrome خطوة بخطوة', en: 'Step-by-step Chrome setup' }, body: { ar: 'افتح «التقديم السريع» في الإعدادات. يرشدك راصد خلال خمس خطوات ويضع علامة ✓ عند اكتمال الخطوات التي يتحقق منها.', en: 'Open Quick Apply in Settings. RASED walks you through five steps and shows a check mark for the steps it can verify.' } },
    { icon: 'info', title: { ar: 'جولة تعريفية في راصد', en: 'A welcome tour of RASED' }, body: { ar: 'تعرّف على أماكن البحث والتنبيهات والميزات الأخرى. يمكنك إعادة الجولة من الإعدادات في أي وقت.', en: 'Find your way to search, alerts and other features. Replay the tour from Settings anytime.' } }
  ]
}, {
  version: '0.14.0',
  date: '2026-11-28',
  highlights: [
    { icon: 'globe', title: { ar: 'راصد على Mac و Linux', en: 'RASED on Mac and Linux' }, body: { ar: 'نسخة تجريبية لأجهزة Mac و Linux. كل المزايا تعمل عليها، ما عدا التقديم السريع المتاح على Windows فقط حاليًا.', en: 'A beta for Mac and Linux. Every feature works there except Quick Apply, which stays Windows-only for now.' } },
    { icon: 'download', title: { ar: 'التحديث أسهل على كل جهاز', en: 'Easy updates on every computer' }, body: { ar: 'على Windows يتم التحديث من داخل البرنامج كالمعتاد. على Mac و Linux يخبرك راصد بالتحديث ويساعدك تثبّته.', en: 'On Windows, update inside the app as usual. On Mac and Linux, RASED tells you about updates and helps you install them.' } },
    { icon: 'info', title: { ar: 'تابع راصد على تليجرام', en: 'Follow RASED on Telegram' }, body: { ar: 'أخبار الإصدارات في القناة، والأسئلة والاقتراحات في الجروب. الروابط هنا وفي «حول راصد».', en: 'Release news in the channel; questions and suggestions in the group. Links are here and in About.' } },
    { icon: 'edit', title: { ar: 'خصوصية محدّثة', en: 'Updated privacy' }, body: { ar: 'الإحصائيات تشمل الآن نوع جهازك (Windows أو Mac أو Linux) ونوع المعالج، دون أي بيانات شخصية. ستُطلب موافقتك من جديد.', en: 'Analytics now include your computer type (Windows, Mac or Linux) and processor type, with no personal data. You will be asked to accept again.' } }
  ]
}, {
  version: '0.12.1',
  date: '2026-11-20',
  highlights: [
    { icon: 'eye', title: { ar: 'متابعة مستقل تعمل الآن', en: 'Mostaql watch now works' }, body: { ar: 'في 0.12.0 لم تكن متابعة مشاريع مستقل تفحص أي صفحة، فلم تصل تنبيهاتها. أُصلح ذلك، والمشاريع التي تتابعها تكمل وحدها بعد التحديث.', en: 'In 0.12.0, watched Mostaql projects were never checked, so their alerts never came. This is fixed, and projects you already watch continue on their own after the update.' } },
    { icon: 'globe', title: { ar: 'يتبع إعدادات Proxy', en: 'Follows your proxy settings' }, body: { ar: 'يتبع الرصد وجلب التفاصيل ومتابعة المشاريع الآن إعدادات Proxy في Windows مثل متصفحك، بما فيها VPN بوضع «System proxy»، بدل تجاهلها وانتهاء المهلة في كل المصادر.', en: 'Monitoring, project details and project watch now follow the Windows proxy settings like your browser, including VPNs in system-proxy mode, instead of ignoring them and timing out on every source.' } }
  ]
}, {
  version: '0.12.0',
  date: '2026-11-15',
  highlights: [
    { icon: 'bell', title: { ar: 'تابع مشاريعك', en: 'Watch your projects' }, body: { ar: 'اضغط «متابعة» على مشروع في مستقل أو نفذلي أو كاف، وسينبّهك راصد عند بدء التواصل على مستقل أو دخول المشروع التنفيذ أو إغلاقه.', en: 'Press Watch on a Mostaql, Nafezly or KAF project to be told when contacts start on Mostaql, or when it moves to in progress or closes.' } },
    { icon: 'eye', title: { ar: 'شاشة متابعة المشاريع', en: 'Watched projects screen' }, body: { ar: 'حتى 10 مشاريع لكل منصة، والباقي ينتظر مكانًا أو يبدّل مشروعًا. اختيار «قدّمت» يبدأ المتابعة تلقائيًا ما لم توقفها بنفسك، والرصد الأساسي له الأولوية دائمًا.', en: 'Up to 10 projects per platform; the rest wait for a slot or swap one. Marking a project Submitted starts watching it unless you stopped it yourself; primary monitoring always comes first.' } },
    { icon: 'edit', title: { ar: 'خصوصية وشروط محدّثة', en: 'Updated privacy and terms' }, body: { ar: 'تحديث 2026-11-15 يشرح متابعة المشاريع وما يُرسل عنها في الإحصائيات؛ ستُطلب موافقتك على الإفصاح المحدّث.', en: 'The 2026-11-15 update explains project watch and what analytics it sends; you will be asked to accept the updated disclosure.' } }
  ]
}, {
  version: '0.11.0',
  date: '2026-10-23',
  highlights: [
    { icon: 'external', title: { ar: 'التقديم السريع بضغطة واحدة', en: 'Quick Apply in one click' }, body: { ar: 'جهّز القالب المحفوظ في Chrome لمستقل ونفذلي، ثم راجع وأرسل بنفسك.', en: 'Prepare your saved template in Chrome for Mostaql or Nafezly; review and submit yourself.' } },
    { icon: 'edit', title: { ar: 'مساعد العروض على نفذلي وكاف', en: 'Proposal Assistant on Nafezly and KAF' }, body: { ar: 'اكتب المسودة بالمساعد على مستقل ونفذلي وكاف. على كاف انسخ العرض وقدّمه بنفسك؛ التجهيز بضغطة واحدة في Chrome يبقى لمستقل ونفذلي فقط.', en: 'Draft with the Assistant on Mostaql, Nafezly and KAF. On KAF, copy the proposal and submit it yourself; one-click Chrome preparation stays Mostaql/Nafezly only.' } },
    { icon: 'bookmark', title: { ar: 'مسودتك محفوظة وتحت تحكمك', en: 'Your draft stays in your control' }, body: { ar: 'احفظ تعديلات المساعد وجهّزها مباشرة؛ تابع الكتابة أو ألغها، وتبقى المسودة عند تعذّر التجهيز.', en: 'Save Assistant edits and prepare directly; follow or cancel writing, and keep drafts if preparation fails.' } },
    { icon: 'bookmark', title: { ar: 'ملفات مهنية متعددة', en: 'Multiple freelancer profiles' }, body: { ar: 'احفظ حتى 10 ملفات وقوالبها، واختر الافتراضي للتقديم السريع أو ملفًا آخر للتوليد اليدوي.', en: 'Save up to 10 profiles and templates, choose your Quick Apply default, or select another for manual generation.' } },
    { icon: 'eye', title: { ar: 'توضيح الخصوصية والموافقة', en: 'Clearer privacy and consent' }, body: { ar: 'شروط وخصوصية محدثة؛ موافقة المساعد منفصلة ولا تنتقل مع التصدير أو النسخ الاحتياطية.', en: 'Updated terms and privacy; Assistant consent stays separate and is excluded from exports and backups.' } }
  ]
}]
