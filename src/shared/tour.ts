import type { AppSettings } from './types.js'

export const TOUR_VERSION = 1

export const TOUR_STOPS = [
  {
    id: 'sources', route: { name: 'projects' }, target: '[data-tour="sources"]',
    ar: { title: 'فرصك في مكان واحد', body: 'تصفّح فرص مستقل ونفذلي وخمسات وكاف. اختر منصة من أعلى القائمة أو اعرض الفرص كلها.' },
    en: { title: 'Your opportunities in one place', body: 'Browse opportunities from Mostaql, Nafezly, Khamsat, and KAF. Pick a platform above the list or see them all.' }
  },
  {
    id: 'search', route: { name: 'projects' }, target: '[data-tour="search"]',
    ar: { title: 'اعثر على ما يناسبك', body: 'اضغط {shortcut} للانتقال إلى البحث. استخدم زر الفلاتر لتضييق النتائج.' },
    en: { title: 'Find what fits', body: 'Press {shortcut} to jump to search. Use the Filters button to narrow down your results.' }
  },
  {
    id: 'preview', route: { name: 'projects' }, target: '[data-tour="preview"]',
    ar: { title: 'ألقِ نظرة على الفرصة', body: 'اضغط «معاينة» لقراءة نبذة عن الفرصة. افتح التفاصيل من المعاينة لتعرف المزيد.' },
    en: { title: 'Take a closer look', body: 'Select Preview for a quick look at an opportunity. Open its details from the preview to see more.' }
  },
  {
    id: 'organize', route: { name: 'projects' }, target: '[data-tour="save"]',
    ar: { title: 'رتّب فرصك', body: 'احفظ الفرص التي تهمّك لتعود إليها. في التفاصيل يمكنك اختيار حالة مثل «مهتم» أو «قدّمت عرضًا» وكتابة ملاحظات خاصة بك.' },
    en: { title: 'Organize your opportunities', body: 'Save opportunities to come back to them. In the details, you can mark them as interested or submitted and write private notes.' }
  },
  {
    id: 'watch', route: { name: 'watching' }, target: '[data-tour="watch"]',
    ar: { title: 'تابع المشاريع التي تهمّك', body: 'اضغط «متابعة» على مشروع لمتابعة تغيّراته. ستجده هنا في قائمة المشاريع التي تتابعها.' },
    en: { title: 'Keep an eye on projects', body: 'Select Watch on a project to follow changes. You’ll find it here in your Watching list.' }
  },
  {
    id: 'alerts', route: { name: 'filters' }, target: '[data-tour="filters"]',
    ar: { title: 'فلاتر محفوظة وتنبيهات', body: 'احفظ الفلاتر التي تستخدمها كثيرًا. من إعدادات التنبيهات، اختر الفرص التي تريد أن يصلك عنها تنبيه على سطح المكتب.' },
    en: { title: 'Saved filters and alerts', body: 'Save filters you use often. In notification settings, choose which opportunities you want desktop alerts for.' }
  },
  {
    id: 'monitoring', route: { name: 'settings', section: 'watching' }, target: '[data-tour="monitoring"]',
    ar: { title: 'تحكّم في رصد المنصات', body: 'اختر المنصات التي تريد رصدها. يمكنك الاطّلاع على حالة الرصد وإيقافه مؤقتًا لكل منصة على حدة.' },
    en: { title: 'Manage platform monitoring', body: 'Choose which platforms to monitor. You can check each platform’s status and pause it separately.' }
  },
  {
    id: 'assistant', route: { name: 'settings', section: 'ai' }, target: '[data-tour="assistant"]',
    ar: { title: 'مساعدة في كتابة العروض', body: 'يمكن لمساعد العروض إعداد مسودة تراجعها وتعدّلها. استخدامه اختياري ويتطلّب مفتاحك الخاص من خدمة الذكاء الاصطناعي.' },
    en: { title: 'Help writing proposals', body: 'Proposal Assistant can write a draft for you to review and edit. It’s optional and uses your own key from an AI service.' }
  },
  {
    id: 'quick-apply', route: { name: 'settings', section: 'quick' }, target: '[data-tour="quick-apply"]',
    ar: { title: 'التقديم السريع', body: 'تملأ إضافة المتصفح نموذج العرض على مستقل ونفذلي. راجع العرض وأرسله بنفسك حين تكون جاهزًا.' },
    en: { title: 'Quick Apply', body: 'The browser extension fills in your proposal on Mostaql and Nafezly. Review it and submit it yourself when you’re ready.' }
  },
  {
    id: 'backups', route: { name: 'settings', section: 'data' }, target: '[data-tour="backups"]',
    ar: { title: 'نافذة صغيرة ونسخ احتياطية', body: 'افتح النافذة الصغيرة من إعدادات المظهر لتبقى أحدث الفرص أمامك. هنا يمكنك حفظ نسخة احتياطية أو استعادتها.' },
    en: { title: 'Mini window and backups', body: 'Open the mini window from Appearance settings to keep recent opportunities in view. Here you can make or restore a backup.' }
  },
  {
    id: 'community', route: { name: 'settings', section: 'about' }, target: '[data-tour="community"]',
    ar: { title: 'أهلًا بك في مجتمع راصد', body: 'تابع أخبار راصد في قناة تليجرام، أو اطرح أسئلتك في المجموعة. ستجد الرابطين في قسم «عن راصد».' },
    en: { title: 'Welcome to the RASED community', body: 'Follow RASED news in the Telegram channel or ask questions in the group. Both links are in About.' }
  }
] as const

export type TourStop = typeof TOUR_STOPS[number]

export function shouldOfferTour(settings: Pick<AppSettings, 'ui'>, whatsNewPending: boolean, otherDialogOpen: boolean): boolean {
  return (settings.ui.tourSeen ?? 0) < TOUR_VERSION && !whatsNewPending && !otherDialogOpen
}

export function tourStops(watchEnabled: boolean): readonly TourStop[] {
  return watchEnabled ? TOUR_STOPS : TOUR_STOPS.filter(stop => stop.id !== 'watch')
}

export function tourArrowDirection(key: string, rtl: boolean): -1 | 0 | 1 {
  if (key === 'ArrowLeft') return rtl ? 1 : -1
  if (key === 'ArrowRight') return rtl ? -1 : 1
  return 0
}
