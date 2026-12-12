# راصد 0.16.1 · RASED 0.16.1

**إصدار إصلاح: رصد طلبات خمسات بيشتغل تاني.**

## التحميل

اضغط على رابط جهازك، وسيبدأ التحميل مباشرة:

| جهازك | رابط التحميل | طريقة التثبيت |
|---|---|---|
| **Windows** | **[⬇️ تحميل لـ Windows](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-Setup-0.16.1.exe)** | افتح الملف واتبع الخطوات |
| **Mac** | **[⬇️ تحميل للماك](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-0.16.1-mac.dmg)** | [خطوات التثبيت على الماك](https://github.com/deved234/rased/blob/v0.16.1/docs/INSTALL_MACOS.md) |
| **Linux** | **[⬇️ ملف deb لـ Ubuntu وMint](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-0.16.1-linux-amd64.deb)** · [AppImage لباقي الأنظمة](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-0.16.1-linux-x86_64.AppImage) | [خطوات التثبيت على Linux](https://github.com/deved234/rased/blob/v0.16.1/docs/INSTALL_LINUX.md) |

**عندك راصد بالفعل؟** افتح **الإعدادات ← تحديثات راصد** واضغط «تحميل التحديث». مش محتاج تعمل أي حاجة تانية: رصد خمسات بيرجع يشتغل لوحده.

قيم التحقق من الملفات (SHA256) موجودة في ملف `SHA256SUMS.txt` مع الإصدار.

## الإصلاح

- **رصد خمسات بيشتغل تاني.** يوم 11 ديسمبر 2026 خمسات غيّر شكل صفحة «طلبات الخدمات غير الموجودة»، فبقى راصد مش عارف يقرا الطلبات وكل محاولة رصد كانت بتفشل. دلوقتي راصد بيقرا الشكل الجديد.
- **مفيش تنبيهات على طلبات قديمة.** الصفحة الجديدة بتعرض تاريخين جنب كل طلب: تاريخ النشر وتاريخ آخر تعليق. راصد بيعتمد على تاريخ النشر بس، فمش هينبّهك على طلب قديم رجع لأول القائمة علشان حد علّق عليه.
- الطلبات اللي اتنشرت وقت ما الرصد كان واقف بتظهر في قائمة المشاريع، والتنبيه بيكون بس على اللي اتنشر في آخر نص ساعة.

## البيانات والخصوصية

- مفيش تغيير في قاعدة البيانات، و0.16.0 يقدر يفتحها عادي.
- مفيش تغيير في الخصوصية أو الإحصائيات (`2026-11-27-v6`)، ومش هيطلب منك موافقة جديدة.
- راصد لسه بيقرا صفحة خمسات العامة بس، من غير حساب ولا كوكيز.

---

## What's new (English)

**A fix release: Khamsat request monitoring works again.**

### Downloads

| System | Download | How to install |
|---|---|---|
| **Windows** | **[⬇️ Download for Windows](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-Setup-0.16.1.exe)** | Open the file and follow the steps |
| **Mac** | **[⬇️ Download for Mac](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-0.16.1-mac.dmg)** | [Install on Mac](https://github.com/deved234/rased/blob/v0.16.1/docs/INSTALL_MACOS.md) |
| **Linux** | **[⬇️ deb for Ubuntu and Mint](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-0.16.1-linux-amd64.deb)** · [AppImage for other systems](https://github.com/deved234/rased/releases/download/v0.16.1/RASED-0.16.1-linux-x86_64.AppImage) | [Install on Linux](https://github.com/deved234/rased/blob/v0.16.1/docs/INSTALL_LINUX.md) |

**Already using RASED?** Open **Settings → RASED updates** and click "Download update". Nothing else to do: Khamsat monitoring resumes by itself.

SHA256 checksums for every file are in `SHA256SUMS.txt` on the release page.

### Fix

- **Khamsat monitoring works again.** On 11 December 2026 Khamsat redesigned its service requests page, so RASED could not read the requests and every scan failed. RASED now reads the new page.
- **No alerts for old requests.** The new page shows two dates next to each request: when it was posted and the latest comment. RASED uses only the posting date, so an old request that returns to the top because of a new comment does not alert you.
- Requests posted while monitoring was stopped appear in the project list; only those posted in the last half hour alert you.

### Data and privacy

- No database change; 0.16.0 can still open the database.
- No privacy or analytics change (`2026-11-27-v6`); you are not asked to accept again.
- RASED still reads only Khamsat's public page, with no account or cookies.

[Privacy](../PRIVACY.md) · [Terms](../TERMS.md) · [Updates](UPDATES.md) · [Changelog](../CHANGELOG.md)
