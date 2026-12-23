# راصد 0.16.2 · RASED 0.16.2

**إصدار إصلاح: رصد طلبات خمسات بيشتغل تاني.**

## التحميل

اضغط على رابط جهازك، وسيبدأ التحميل مباشرة:

| جهازك | رابط التحميل | طريقة التثبيت |
|---|---|---|
| **Windows** | **[⬇️ تحميل لـ Windows](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-Setup-0.16.2.exe)** | افتح الملف واتبع الخطوات |
| **Mac** | **[⬇️ تحميل للماك](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-0.16.2-mac.dmg)** | [خطوات التثبيت على الماك](https://github.com/deved234/rased/blob/v0.16.2/docs/INSTALL_MACOS.md) |
| **Linux** | **[⬇️ ملف deb لـ Ubuntu وMint](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-0.16.2-linux-amd64.deb)** · [AppImage لباقي الأنظمة](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-0.16.2-linux-x86_64.AppImage) | [خطوات التثبيت على Linux](https://github.com/deved234/rased/blob/v0.16.2/docs/INSTALL_LINUX.md) |

**عندك راصد بالفعل؟** افتح **الإعدادات ← تحديثات راصد** واضغط «تحميل التحديث». مش محتاج تعمل أي حاجة تانية: رصد خمسات بيرجع يشتغل لوحده.

قيم التحقق من الملفات (SHA256) موجودة في ملف `SHA256SUMS.txt` مع الإصدار.

## الإصلاح

- **رصد خمسات بيشتغل تاني.** خمسات نقل طلبات الخدمات لصفحة جديدة وغيّر شكلها وروابطها، فبقت كل محاولة رصد بتفشل. دلوقتي راصد بيقرا الصفحة الجديدة.
- **الروابط الجديدة بتفتح** من قائمة المشاريع ومن التنبيه.
- **القراءة بقت أقل حساسية للتغييرات.** لو خمسات غيّر أسماء العناصر جوه الصفحة، الأغلب إن الرصد هيكمّل. لكن لو غيّر الصفحة كلها، هنحتاج تحديث جديد.

راصد بيقرا أول صفحة من الطلبات بس (حوالي 20 طلب). فالطلبات الأقدم من كده اللي اتنشرت والرصد واقف مش هتظهر، والتنبيه بيكون على اللي اتنشر في آخر نص ساعة.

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
| **Windows** | **[⬇️ Download for Windows](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-Setup-0.16.2.exe)** | Open the file and follow the steps |
| **Mac** | **[⬇️ Download for Mac](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-0.16.2-mac.dmg)** | [Install on Mac](https://github.com/deved234/rased/blob/v0.16.2/docs/INSTALL_MACOS.md) |
| **Linux** | **[⬇️ deb for Ubuntu and Mint](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-0.16.2-linux-amd64.deb)** · [AppImage for other systems](https://github.com/deved234/rased/releases/download/v0.16.2/RASED-0.16.2-linux-x86_64.AppImage) | [Install on Linux](https://github.com/deved234/rased/blob/v0.16.2/docs/INSTALL_LINUX.md) |

**Already using RASED?** Open **Settings → RASED updates** and click "Download update". Nothing else to do: Khamsat monitoring resumes by itself.

SHA256 checksums for every file are in `SHA256SUMS.txt` on the release page.

### Fix

- **Khamsat monitoring works again.** Khamsat moved its service requests to a new page with a new layout and links, so every scan failed. RASED now reads the new page.
- **New links open** from the project list and from alerts.
- **Reading is less sensitive to changes.** If Khamsat renames elements on the page, monitoring will most likely continue. A full redesign would still need an update.

RASED reads only the first page of requests (about 20). Older requests posted while monitoring was stopped will not appear, and only those posted in the last half hour alert you.

### Data and privacy

- No database change; 0.16.0 can still open the database.
- No privacy or analytics change (`2026-11-27-v6`); you are not asked to accept again.
- RASED still reads only Khamsat's public page, with no account or cookies.

[Privacy](../PRIVACY.md) · [Terms](../TERMS.md) · [Updates](UPDATES.md) · [Changelog](../CHANGELOG.md)
