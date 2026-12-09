# راصد 0.16.0 · RASED 0.16.0

**راصد بقى يعرف نوع مشروع مستقل (مبلغ ثابت أو عقد متجدد)، والتقديم السريع بقى يشتغل على Edge وBrave كمان.**

## التحميل

اضغط على رابط جهازك، وسيبدأ التحميل مباشرة:

| جهازك | رابط التحميل | طريقة التثبيت |
|---|---|---|
| **Windows** | **[⬇️ تحميل لـ Windows](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-Setup-0.16.0.exe)** | افتح الملف واتبع الخطوات |
| **Mac** | **[⬇️ تحميل للماك](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-0.16.0-mac.dmg)** | [خطوات التثبيت على الماك](https://github.com/deved234/rased/blob/v0.16.0/docs/INSTALL_MACOS.md) |
| **Linux** | **[⬇️ ملف deb لـ Ubuntu وMint](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-0.16.0-linux-amd64.deb)** · [AppImage لباقي الأنظمة](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-0.16.0-linux-x86_64.AppImage) | [خطوات التثبيت على Linux](https://github.com/deved234/rased/blob/v0.16.0/docs/INSTALL_LINUX.md) |

**عندك راصد بالفعل؟** افتح **الإعدادات ← تحديثات راصد** واضغط «تحميل التحديث». لو بتستخدم التقديم السريع، راصد هيحدّث ملفات الإضافة لوحده، وهيطلب منك تضغط **إعادة تحميل** على بطاقة راصد في صفحة إضافات المتصفح مرة واحدة. لحد ما تعمل كده، التقديم السريع هيفضل شغّال على المشاريع بمبلغ ثابت.

قيم التحقق من الملفات (SHA256) موجودة في ملف `SHA256SUMS.txt` مع الإصدار.

## الجديد

- **نوع المشروع في مستقل:** مستقل بقى يكتب على كل مشروع إذا كان «مبلغ ثابت» (مرة واحدة) أو «عقد متجدد» بيتجدد كل أسبوع أو شهر أو 3 أشهر. راصد بيعرض علامة **عقد متجدد**، والميزانية بسعر الفترة (زي `$100 / شهر`)، ومكان المدة بيظهر «يتجدد كل شهر».
- **فلتر «نوع المشروع»:** الكل، أو مبلغ ثابت، أو عقد متجدد. موجود في قائمة المشاريع، والفلاتر المحفوظة، والبحث، وفلتر التنبيهات.
- **مساعد العروض والعقود المتجددة:** بيكتب السعر لكل فترة، ويوضّح اللي هتعمله في كل فترة، من غير مدة تسليم. ده نفس اللي مستقل بيطلبه في عروض العقود المتجددة.
- **التقديم السريع على المشاريع المتجددة:** بيحط سعر فترة واحدة وتفاصيل العرض بس، ومابيلمسش خانة «يتجدد تلقائيا كل». وزي دايمًا، إنت اللي بتراجع العرض وتضغط «تقديم» بنفسك.
- **التقديم السريع على Microsoft Edge وBrave:** اختار متصفحك من **الإعدادات ← التقديم السريع**. «تلقائي» بيمشي مع المتصفح اللي الإضافة متصلة منه. كل متصفح محتاج ربط خاص بيه.
- **مساعد العروض بيتبع الـ Proxy:** بقى يتبع إعدادات Proxy وVPN في Windows زي الرصد، فلو الرصد شغال عندك ورا Proxy، مساعد العروض هيشتغل كمان.

### المشاريع القديمة

المشاريع اللي اتسجّلت قبل التحديث مالهاش نوع لسه. أول ما تفتح مشروع منها، راصد بيجيب تفاصيله من مستقل مرة واحدة ويعرف نوعه. راصد مش بيخمّن النوع أبدًا.

### الخصوصية

- شرح الإحصائيات زي ما هو (`2026-11-27-v6`)، ومفيش أنواع بيانات جديدة.
- لو إنت مشترك في الإحصائيات، راصد بيعدّ استخدام فلتر «نوع المشروع»، ونتيجة التقديم السريع على Edge وBrave (نجح أو لأ)، من غير أي نص أو محتوى مشاريع.
- سياسة الخصوصية بتوضّح إن راصد بيسجّل برنامجه المساعد لدى Chrome وEdge وBrave على جهازك، وإن الإضافة بتقول لراصد هي شغالة في أنهي متصفح. المعلومة دي بتفضل على جهازك.

### الحدود والاختبارات

- التقديم السريع على مستقل ونفذلي بس، وراصد عمره ما بيقدّم العرض بنفسه.
- اتجرّب على Edge حقيقي. Brave ماتجرّبش على جهاز حقيقي، بس اتجرّبت أماكن تسجيله.
- لا تحمل ملفات التثبيت توقيع ناشر معتمد.
- الاختبارات الآلية بتشتغل على Windows وmacOS وUbuntu. وبقى فيه اختبار جديد على Windows بيتأكد إن الإضافة المربوطة بتكمل شغل بعد التحديث من غير ربط من جديد.

---

## What's new (English)

**RASED now knows each Mostaql project's type (fixed amount or recurring contract), and Quick Apply also works in Edge and Brave.**

### Downloads

| System | Download | How to install |
|---|---|---|
| **Windows** | **[⬇️ Download for Windows](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-Setup-0.16.0.exe)** | Open the file and follow the steps |
| **Mac** | **[⬇️ Download for Mac](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-0.16.0-mac.dmg)** | [Install on Mac](https://github.com/deved234/rased/blob/v0.16.0/docs/INSTALL_MACOS.md) |
| **Linux** | **[⬇️ deb for Ubuntu and Mint](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-0.16.0-linux-amd64.deb)** · [AppImage for other systems](https://github.com/deved234/rased/releases/download/v0.16.0/RASED-0.16.0-linux-x86_64.AppImage) | [Install on Linux](https://github.com/deved234/rased/blob/v0.16.0/docs/INSTALL_LINUX.md) |

**Already using RASED?** Open **Settings → RASED updates** and click "Download update". If you use Quick Apply, RASED updates the extension files by itself and asks you once to press **Reload** on the RASED card on your browser's extensions page. Until then, Quick Apply keeps working on fixed-price projects.

SHA256 checksums for every file are in `SHA256SUMS.txt` on the release page.

- **Project type on Mostaql.** Mostaql now marks every project as a fixed amount (one-time) or a recurring contract that renews every week, month or 3 months. RASED shows a **Recurring** tag, the budget per period (for example `$100 / month`), and "Renews monthly" where the duration used to be.
- **Project type filter.** All, fixed amount or recurring, in the project list, saved filters, search and alert filters.
- **Proposals for recurring contracts.** The Proposal Assistant prices each period and describes what you will deliver in each one, with no delivery time, as Mostaql asks for recurring bids.
- **Quick Apply on recurring projects.** It enters the price for one period and the proposal text only, and never touches the "renews every" field. As always, you review the proposal and press Submit yourself.
- **Quick Apply in Microsoft Edge and Brave.** Choose your browser in **Settings → Quick Apply**. Automatic follows the browser the extension connects from. Each browser needs its own pairing.
- **The Proposal Assistant follows your proxy.** It now uses your Windows proxy and VPN settings, like monitoring does.

### Older projects

Projects saved before the update have no type yet. When you open one, RASED fetches its details from Mostaql once to learn the type. RASED never guesses it.

### Privacy

- The analytics disclosure stays the same (`2026-11-27-v6`). There are no new types of data.
- If you participate, RASED counts use of the project type filter and Quick Apply results in Edge and Brave (success or not), with no text or project content.
- The privacy policy explains that RASED registers its helper with Chrome, Edge and Brave on your device, and that the extension tells RASED which browser it runs in. That stays on your device.

### Known limits and validation

- Quick Apply covers Mostaql and Nafezly only, and RASED never submits a proposal for you.
- Tested in a real Microsoft Edge. Brave was not tested on a real installation; only its registration paths are covered.
- The installers still lack a trusted publisher signature.
- Automated checks run on Windows, macOS and Ubuntu. A new Windows check makes sure a paired extension keeps working after an update without pairing again.

[Privacy](../PRIVACY.md) · [Terms](../TERMS.md) · [Quick Apply](QUICK_APPLY.md) · [Updates](UPDATES.md) · [Changelog](../CHANGELOG.md)
