# الخصوصية

2026-12-31 · RASED · david atef

## شرط إحصائيات الاستخدام

في البناء المهيأ فقط، تقبل صراحة من شاشة البدء إرسال إحصائيات محدودة إلى PostHog US Cloud. المشاركة مغلقة قبل القبول. القبول شرط لتشغيل الرصد والتنبيهات والميزات في هذه النسخة؛ عند الرفض يمكنك الخروج وتبقى بياناتك المحلية محفوظة. تشمل معرّف تثبيت عشوائيًا، الإصدار واللغة ومعلومات عامة عن الجهاز (عائلة نظام التشغيل ورقم إصداره الرئيسي، مثل Windows 11 أو macOS 15، ونوع المعالج x64 أو arm64)، ونشاطًا يوميًا وملخصات رصد وهل استُخدمت كل ميزة في راصد وهل نجحت أو فشلت (من غير أي محتوى)، وملخصات متابعة المشاريع: عدد المشاريع المتابَعة والمنتظرة في فئات تقريبية، ونجاح أو تعثر فحوصها، ونوع التغيير الذي رُصد ونتيجة إشعاره، ومن أين بدأت المتابعة وسبب انتهائها. لا تشمل اسمك أو محتوى المشاريع أو روابطها أو هوية المشروع أو صاحبه أو أعداد العروض والتواصلات، أو عروضك وملاحظاتك أو كلمات البحث أو مفاتيح API أو جلسات المتصفح. لا تسجيل شاشة أو autocapture أو تقارير انهيار خام. لن يجمع راصد أي نوع بيانات خارج هذا الوصف من غير ما يطلب موافقتك من جديد. يصل IP إلى مزود الشبكة أثناء الاتصال؛ يطلب راصد عدم استخدامه في GeoIP ويشترط استبعاده من أحداث المشروع المخزنة. يظل المزود طرفًا سحابيًا، راجع https://posthog.com/privacy .

## الاحتفاظ وإيقاف الإحصائيات وطلب الحذف

لا يحدد راصد مدة انتهاء أو حذفًا دوريًا لبيانات الإحصائيات التي سبق إرسالها؛ تُحتفظ إلى أن يطلب المستخدم حذفها، مع مراعاة سياسات التخزين والحذف لدى PostHog ومتطلبات القانون المطبقة. هذا لا يضمن تخزينًا أبديًا أو إتاحة دائمة، ولا يلغي حقوق المستخدم أو التزامات الحذف القانونية. تُراجع طلبات الحذف وتُنفذ إداريًا ويُتحقق من اكتمال المعالجة غير اللحظية لدى المزود. الصف المحلي مستقل ومحدود بسبعة أيام و1000 حدث أو 2 MiB من المحتوى، وقد تسقط بيانات عند الانقطاع أو تجاوز الحصة؛ هذا حد للمؤجل محليًا ولا يحدد مدة الاحتفاظ البعيد. إيقاف المشاركة يلغي النقل ويمسح المؤجل، ولا ينفذ تلقائيًا طلب حذف لما وصل للخادم سابقًا. المعرّف يبقى محليًا لدعم طلب الحذف ولا يدخل النسخ المحمولة أو تصدير الإعدادات. انسخ مرجعك من الإعدادات وتواصل بنفسك عبر واتساب 01201780258 / https://wa.me/201201780258 لطلب حذف بياناتك السابقة؛ لا يرسل فتح الرابط مرجعك تلقائيًا ولا يثبت اكتمال الحذف. احفظ المعرّف وأوقف المشاركة قبل طلب الحذف لتجنب إرسال أحداث جديدة أثناء معالجته؛ وبعد اكتماله انسَ المعرّف محليًا قبل أي مشاركة جديدة. نسيان المعرّف محليًا مختلف عن حذف الخادم. عدادات تنزيل GitHub بيانات مجمعة عامة، ولا تثبت أسماء أو عدد مستخدمين فريدًا.

## حالة التحقق من حذف الإحصائيات

التحقق النهائي من اكتمال حذف الأحداث لدى PostHog لم يكتمل بعد. يمكنك طلب الحذف؛ لن نؤكد اكتماله قبل التحقق من المزود، وقد تتأخر المعالجة. يمكن سحب الموافقة في أي وقت؛ يتوقف الرصد والاستخدام وتعود شاشة القبول أو الخروج.

## اتصالات كاف

عند تفعيل كاف يتصل جهازك مباشرة بـ kafiil.com لقراءة قائمة المشاريع العامة، وبصفحة المشروع عند طلب التفاصيل أو أثناء متابعته، دون ملفات تعريف ارتباط أو تسجيل دخول. يستقبل الموقع عنوان IP وبيانات الطلب. تُخزّن العناوين والمقتطفات والميزانية والمهارات وحالة المنصة والتفاصيل والمدة والوقت الخام محليًا. لا تُرسل بيانات كاف إلى إضافة التقديم السريع. عند طلب مسودة يدويًا تُرسل بيانات المشروع العامة والملف المهني إلى مزود الذكاء الاصطناعي المختار بعد المعاينة والموافقة. يمكنك تعطيل رصده وتنبيهاته مستقلاً.

## متابعة المشاريع

عند ضغط «متابعة» على مشروع من مستقل أو نفذلي أو كاف، أو اختيار «قدّمت» إذا كان هناك مكان، يطلب جهازك صفحة المشروع العامة مباشرة من المنصة بشكل دوري، دون تسجيل دخول أو ملفات تعريف ارتباط. الفحوص بالتناوب: فحص واحد كل 10 ثوانٍ على الأقل لكل منصة، وقد يتبع الفحص تحويلًا داخل نفس الموقع حتى 3 مرات، وحتى 10 مشاريع لكل منصة، وتقل إلى كل 10 دقائق للمشروع الذي لم تتغير حالته أو تواصلاته منذ يوم، وتتوقف المتابعة تلقائيًا بعد 14 يومًا أو عند إغلاق المشروع أو حذفه أو إلغائك لها. الرصد الأساسي للمشاريع الجديدة له الأولوية دائمًا؛ وعند حظر المنصة للطلب أو ظهور تحدي حماية تتوقف المتابعة 30 دقيقة على الأقل وتُطبق تهدئة المنصة. يُقرأ من الصفحة: حالة المشروع وعدد العروض، وفي مستقل عدد المشاريع المفتوحة وقيد التنفيذ عند صاحب المشروع و«التواصلات الجارية». تُحفظ هذه القيم محليًا فقط. تستقبل المنصة عنوان IP ووقت الطلب وبيانات الاتصال. لا تعمل المتابعة بعد الخروج من راصد، أما إغلاق النافذة فيبقيه افتراضيًا يعمل في Tray، ولا تشمل خمسات.

## قالب التقديم السريع وإزالة الجلسات القديمة

نص العرض ونسبة السعر والأيام الإضافية محفوظة محليًا، والتصدير الاختياري يحتوي النص. أُزيل المتصفح الداخلي وتسجيل الدخول داخله. عند بدء هذه النسخة يحاول راصد حذف مجلدي جلسات المتصفح الداخلي السابقين فقط وإبطال تذاكر تقديمه القديمة؛ يسجل التشخيص إذا فشل الحذف لإعادة المحاولة عند تشغيل لاحق. لا يحذف جلسات متصفحك أو مشاريعك أو إعداداتك. تقرأ إضافة راصد في Google Chrome أو Microsoft Edge أو Brave نموذج المشروع المطلوب في بروفايل تختاره وتعبئه بناءً على قالبك، دون إرسال العرض. يرسل راصد عنوان المشروع ومعرّفه والقالب أو المسودة المحفوظة وإعدادات السعر والمدة إلى الإضافة عبر Native Messaging وملف ربط محلي مستقل. على Windows يسجّل راصد برنامجه المساعد لدى Chrome وEdge وBrave في سجلّ المستخدم، وعلى Mac وLinux يضع ملفًا صغيرًا في مجلد إعدادات كل متصفح منها، وعند إزالة هذا التسجيل لا يحذف إلا الإدخالات الخاصة به. تخبر الإضافة راصد بنوع المتصفح الذي تعمل فيه ليرسل التجهيز إلى المتصفح الذي اخترته؛ تبقى هذه المعلومة على جهازك. رموز الربط محفوظة في جهازك: الرمز في تخزين الإضافة المحلي وبصمته في قاعدة راصد؛ سر النقل في مجلد محمي للمستخدم. لا تُصدّر مفاتيح الربط مع الإعدادات. الإلغاء لا يزيل تسجيل دخولك في المتصفح. السجل المحلي يتضمن معرّفات حالات التجهيز، دون نص القالب أو كلمات المرور.

## ما يبقى على جهازك

تُحفظ المشاريع والمقتطفات والوصف المجلوب، حالة القراءة والمحفوظات والملاحظات والفلاتر والإعدادات والسجل التشخيصي محليًا في SQLite ومجلد بيانات التطبيق. لا يحتاج الرصد حساب راصد أو خادمًا خاصًا، ولا تُرفع قاعدة المشاريع أو السجل التشخيصي تلقائيًا للمطور. إحصائيات الاستخدام المنفصلة المشروطة بالقبول موضحة أعلاه.

## ربط حساب خمسات

ربط خمسات اختياري ومتوقف حتى توافق عليه، لأن خمسات أصبح يعرض قائمة الطلبات للأعضاء المسجلين فقط. عند الربط يفتح راصد نافذة منفصلة من Google Chrome أو Microsoft Edge أو Brave المثبت على جهازك، بملف خاص براصد، وتسجّل دخولك فيها بنفسك. بعدها يشغّل راصد هذا المتصفح في الخلفية دون نافذة أثناء الرصد (وقد تظهر نافذة متصغّرة على بعض الأجهزة) ويفتح صفحة قائمة الطلبات كل دقيقة تقريبًا بحسابك، ويقرأ محتوى هذه الصفحة وحدها. لا يقرأ راصد كلمة السر أو ملفات تعريف الارتباط، ولا يقدّم أو يرد، ولا يلمس ملف متصفحك العادي. يُحفظ تسجيل الدخول على جهازك فقط داخل مجلد بيانات راصد، بحماية المتصفح نفسه، ولا يدخل في النسخ الاحتياطية أو تصدير الإعدادات أو الإحصائيات؛ ومن يستطيع استخدام حسابك على الجهاز قد يصل إليه. يرى خمسات زياراتك كحساب مسجل، وقد يتصل المتصفح بشركته حسب سياستها، وتطبق سياسة Google إذا سجلت بحسابها. إذا طلب خمسات تسجيل الدخول أو أوقف الوصول يتوقف راصد حتى تتصرف أنت. شروط خمسات تذكر استخدام برامج للمنصة ضمن أسباب إيقاف الحساب، والقرار والمسؤولية لك. «فصل خمسات» يوقف القراءة ويمسح هذا الملف من جهازك، ولا ينهي جلساتك الأخرى في خمسات.

## الاتصالات الخارجية

يتصل جهازك مباشرة بمستقل لجلب RSS وصفحات التفاصيل عند الحاجة، وبصفحة طلبات الخدمات غير الموجودة في خمسات، وبخلاصة RSS العامة لنفذلي عند تفعيل رصده وصفحات مشاريعه العامة عند طلب الميزانية والمدة من المعاينة أو التفاصيل. تُحفظ بيانات البطاقة مؤقتًا محليًا لتقليل الطلبات وتحترم الإيقاف والتهدئة. قد يرى كل موقع ومزود الشبكة عنوان IP ووقت الطلب وبيانات الاتصال وUser-Agent. فتح رابط طلب أو مشروع أو GitHub أو LinkedIn أو Telegram (t.me) يشغّل متصفحك وتطبق سياسات تلك المواقع. لا يقرأ راصد جلسة متصفحك العادي أو كلمات مرور المنصات. رصد مستقل ونفذلي وكاف لا يحتاج تسجيل دخول، ورصد خمسات يحتاج ربط حسابك كما هو موضح في «ربط حساب خمسات»؛ وصف نفذلي الكامل الوارد في RSS يُحفظ محليًا. ويطلب صفحات المشاريع التي تتابعها دوريًا كما هو موضح في «متابعة المشاريع».

## مساعد العروض وGemini وOpenAI وClaude

الاختيار يشمل Gemini من Google وOpenAI وClaude من Anthropic مباشرة. في المسار اليدوي بعد المعاينة والموافقة وضغط توليد، يرسل جهازك للشركة المختارة عنوان مشروع مستقل أو نفذلي أو كاف ووصفه المتاح وتصنيفه ومهاراته وميزانيته، مع تعليمات توضح اكتمال الوصف، وملفك المهني وملاحظات هذا العرض الاختيارية. وبموافقة دائمة اختيارية قابلة للسحب للمزوّد والموديل والمفتاح الحاليين، ترسل نقرة التقديم السريع بمساعد العروض البيانات العامة نفسها والملف المهني بلا معاينة وبلا ملاحظات إذا لم توجد مسودة محفوظة. تُعاد استخدام المسودة المحفوظة دون طلب AI؛ المراجعة والتقديم بيدك على المنصة (التجهيز في المتصفح لمستقل ونفذلي فقط). تُلغى الموافقة عند تغيير المزوّد أو الموديل النشط أو حفظ/حذف مفتاح أو استيراد الإعدادات أو استعادة نسخة؛ ولا تدخل في التصدير أو النسخ الاحتياطي. لا تُرسل ملاحظتك الشخصية على المشروع أو مشاريع أخرى أو مسودات سابقة تلقائيًا. تعود مسودة وافتراضات وأسئلة، وتُحفظ محليًا في SQLite مع اسم الموفر والموديل ويمكن تعديلها وحذفها. لا تبديل تلقائي للشركة عند الفشل. لا توليد أثناء الرصد أو التشغيل أو فتح المشروع. قد تستقبل الشركة IP وبيانات الاتصال والمدخلات والمخرجات؛ شارك ما أنت مخول بمشاركته فقط. يستخدم التوليد اليدوي الملف المهني الذي تختاره، ويستخدم التوليد بالموافقة الدائمة ملفك الافتراضي.

## كيفية تعامل Google مع بيانات Gemini

وفق شروط Gemini API، تستخدم Google مدخلات ومخرجات الخدمات غير المدفوعة لتحسين منتجاتها وتقنياتها، وقد يطلع عليها مراجعون بشريون؛ وتنصح Google بعدم إرسال معلومات حساسة أو سرية أو شخصية عبرها. في الخدمات المدفوعة المرتبطة بحساب فوترة نشط لا تستخدم Google المدخلات والمخرجات لتحسين منتجاتها، لكنها تحتفظ بسجلات محدودة لمنع إساءة الاستخدام. توجد استثناءات وقيود إقليمية، ومنها ترتيبات مختلفة للمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا. راجع الشروط السارية على حسابك قبل الاستخدام: https://ai.google.dev/gemini-api/terms .

## مفاتيح API والتكلفة والتحقق

كل مستخدم يضع مفتاحه لكل شركة؛ لا مفتاح مشترك. المفاتيح مستقلة ومشفرة بمخزن النظام المحمي (حماية Windows على Windows، وسلسلة المفاتيح Keychain على macOS، وخدمة الأسرار GNOME Keyring/KWallet على Linux عبر safeStorage من Electron) في ملفات خارج SQLite والتصدير والسجلات، ويمكن حذف مفتاح واحد من الإعدادات. نقل Gemini القديم يتحقق من النسخة الجديدة قبل حذف الأصل، والحذف يزيل كلا المسارين. التشفير لا يحمي من برامج تعمل بنفس حسابك على هذا الجهاز. حفظ المفتاح ليس إثباتًا لصلاحيته. تحديث الموديلات بطلبك يرسل المفتاح للمصادقة وبيانات الاتصال، دون بيانات مشاريعك؛ تُحفظ القائمة وتاريخها محليًا. اختبار التوليد بطلبك يرسل بيانات وهمية فقط ويستهلك حصة أو رصيدًا محتملًا. تُحفظ حالة آخر نجاح مرتبطة بالمفتاح والموديل محليًا، ولا تعني ضمان الإتاحة مستقبلًا. لا إعادة محاولة مدفوعة تلقائية؛ التكلفة والحصص بحسب الشركة وحسابك.

## بيانات OpenAI وAnthropic

سياسات API تختلف عن تطبيقات المحادثة الاستهلاكية، وتعتمد خيارات الاحتفاظ على حسابك والموديل والاتفاقية. يطلب راصد من OpenAI عدم تخزين Response عبر store:false، لكن ذلك لا يلغي بالضرورة سجلات مكافحة الإساءة. راجع: https://developers.openai.com/api/docs/guides/your-data . تحتفظ Anthropic ببيانات API وفق سياستها التجارية مع استثناءات للسلامة والقانون وبعض الموديلات والاتفاقيات؛ لا يعد راصد بانعدام الاحتفاظ: https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data .

## تحديثات البرنامج

تتحقق النسخ المجمّعة تلقائيًا عند التشغيل وكل 6 ساعات من GitHub ومضيفي ملفات الإصدارات، وباختيارك فقط تُحمّل التحديث. قد تستقبل هذه الخدمات عنوان IP ومعلومات الاتصال والطلب؛ لا تُرسل قاعدة المشاريع أو الملاحظات أو الفلاتر. يُحفظ ملف التحديث في ذاكرة تخزين مؤقت محلية. على Windows وLinux بصيغة AppImage يثبّت التحديث بطلبك ويعيد تشغيل التطبيق. على macOS يُحمّل التحديث وتُتحقق بصمته، ثم «فتح المثبّت» يغلق راصد ويفتح ملف dmg لتسحب راصد إلى Applications. على Linux بصيغة deb يكتفي راصد بالتنبيه ويفتح صفحة الإصدار على GitHub لتثبّت حزمة deb الجديدة بنفسك. لا يحدث التثبيت بمجرد إغلاق التطبيق.

## أمان التخزين والإشعارات

قاعدة البيانات والنسخ الاحتياطية ليست مشفرة على مستوى التطبيق. من يستطيع الوصول إلى حسابك على هذا الجهاز أو ملفاتك قد يقرأها. قد تظهر عناوين المشاريع في إشعارات النظام وسجل الإشعارات؛ يمكنك تعطيل التنبيهات والصوت أو استخدام عدم الإزعاج. لا تضع كلمات مرور أو معلومات حساسة في الملاحظات.

## الحذف والنسخ الاحتياطية

من الإعدادات → البيانات تستطيع إنشاء نسخة محلية كاملة للمشاريع والتفاصيل والملاحظات ومسودات العروض والإعدادات وكل ملفاتك المهنية وقوالب التقديم السريع الخاصة بها واختيارات الموديلات، واستعادتها بعد معاينة وتأكيد وإعادة تشغيل. يمكن تفعيل نسخ يومية أو أسبوعية أثناء تشغيل راصد مع عدد نسخ محفوظة محدود. الملفات غير مشفرة، ولا تتضمن مفاتيح API أو جلسات المتصفح أو رموز ربط الإضافة؛ تظل هذه الأسرار على جهازها الأصلي. الاستعادة تستبدل البيانات وتُنشئ نسخة رجوع قبل التغيير، ولا تعيد إرسال التنبيهات القديمة أو العروض. حذف السجل يحافظ على المحفوظات والملاحظات ومسودات العروض وحالات الاهتمام/التقديم وينشئ نسخة قبل الحذف. إزالة البرنامج لا تحذف بياناته ونسخه تلقائيًا؛ أغلقه من Tray واحذف الملفات بنفسك إذا لم تعد تحتاجها. النسخ التي تحفظها خارج مجلد البيانات وسجل إشعارات النظام خارج تحكم التطبيق.

## المشاركة الاختيارية

تصدير الإعدادات والنسخ الاحتياطي أو إرسال لقطة شاشة أو سجل للدعم يتم باختيارك. ملف الإعدادات يتضمن كل ملفاتك المهنية وقوالب التقديم السريع الخاصة بها والفلاتر واختيارات الموديلات؛ النسخة الكاملة تتضمن أيضًا مشاريعك وملاحظاتك ومسوداتك. هذه الملفات غير مشفرة وقد تكشف بيانات شخصية ومسارات محلية؛ راجعها قبل المشاركة ولا ترسل نسخة كاملة في بلاغ GitHub عام.

---

# Privacy

2026-12-31 · RASED · david atef

## Required usage analytics acceptance

Only a configured build can send limited usage analytics to PostHog US Cloud after explicit startup acceptance. Sharing starts off; this distribution requires acceptance to use its features. Declining leaves an exit option and preserves local data. Data includes a random installation identifier, version, language, general device information (operating system family and major version, such as Windows 11 or macOS 15, and processor type, x64 or arm64), daily activity, aggregated monitoring counters and whether each RASED feature was used and whether it succeeded or failed (never its content), and project-watch summaries: bucketed counts of watched and waiting projects, check success or failure, the kind of change detected and its notification result, where watching started and why it ended. No name, project content or links, project or client identity, offer or contact numbers, proposals, notes, searches, API keys or browser sessions. No screen recording, autocapture or raw crash dumps. RASED will not collect any category of data outside this description without asking for your acceptance again. Network infrastructure receives the connecting IP; RASED suppresses GeoIP and requires client IP discard in stored project events. The provider is a cloud third party: https://posthog.com/privacy .

## Analytics retention, withdrawal and deletion requests

RASED sets no scheduled expiry or periodic deletion for previously sent analytics; they are retained until the user requests deletion, subject to PostHog storage/deletion policies and applicable legal requirements. This does not guarantee perpetual storage or availability, waive user rights, or remove legal deletion obligations. Deletion requests are reviewed and performed administratively, with verification of asynchronous provider completion. The separate local queue is limited to seven days and 1000 events or 2 MiB of content; offline periods and quota limits can cause losses. These local pending-data limits do not set server retention. Stopping sharing cancels sending and clears pending data, but does not automatically request deletion of previously received server events. The local reference remains available for deletion requests and is excluded from portable backups/settings. Copy it in Settings and contact the developer yourself on WhatsApp +20 120 178 0258 / https://wa.me/201201780258 to request deletion. Opening WhatsApp does not transmit the reference automatically or prove deletion completion. Save the reference and stop sharing before requesting deletion to avoid new events while it is processed; after completion, forget the local reference before enrolling again. Forgetting the local reference is distinct from server deletion. GitHub download counters are aggregate public data, not user identities or unique-user counts.

## Analytics deletion verification status

End-to-end verification of completed event deletion at PostHog is still pending. You can request deletion; completion will not be confirmed before provider verification, and processing may be delayed. Acceptance can be withdrawn at any time; monitoring and use stop and the accept-or-exit screen returns.

## KAF connections

When enabled, your device contacts kafiil.com directly for public project listings, requested detail pages and pages of projects you watch, without cookies or sign-in. The site receives your IP and request metadata. Titles, excerpts, budgets, skills, platform status, details, duration and raw times are stored locally. KAF data is not sent to the Quick Apply extension. When you request a draft manually, the public project data and freelancer profile are sent to your selected AI provider after preview and approval. Monitoring and alerts can be disabled independently.

## Project watch

When you press Watch on a Mostaql, Nafezly or KAF project, or choose Submitted while a slot is free, your device periodically requests that project's public page directly from the platform, without sign-in or cookies. Checks rotate: at most one check every 10 seconds per platform, and a check may follow up to 3 redirects within the same site, up to 10 projects per platform, slowing to every 10 minutes for a project whose status and contacts have not changed for a day. Watching stops automatically after 14 days, or when the project closes, disappears or you cancel it. New-project monitoring always has priority; if the platform blocks a request or shows a protection challenge, watching pauses for at least 30 minutes and the platform cooldown applies. RASED reads the project status and offer count and, on Mostaql, the client's open and in-progress project counts and "ongoing conversations". These values are stored locally only. The platform receives your IP address, request timing and connection metadata. Watching stops when you quit RASED; closing the window keeps it running in the tray by default. It does not cover Khamsat.

## Template and retired browser sessions

Your template, budget position and extra days remain local; optional settings exports include the text. Embedded browsing and sign-in have been removed. On startup this build attempts to delete only the two retired embedded-browser profiles and invalidate their activation tickets. Cleanup failures are diagnosed and retried on a later launch. It does not delete your browser sessions, projects or settings. The RASED extension in Google Chrome, Microsoft Edge or Brave reads and fills the requested project form in your selected profile without submitting it. RASED sends the project URL/ID, template or saved draft and price/duration settings through Native Messaging and a standalone local helper. On Windows, RASED registers its helper with Chrome, Edge and Brave in your user registry, while on macOS and Linux it puts one small file in each of those browsers’ settings folders, and removing this registration deletes only RASED’s own entries. The extension tells RASED which browser it runs in so preparation goes to the browser you chose; this stays on your device. Pairing tokens stay on your device: the extension stores its token locally, RASED stores its hash, and a transport secret lives in a user-protected directory. Settings exports exclude pairing keys. Unpairing does not remove your browser sign-ins. Local preparation history contains state identifiers, never passwords or proposal text.

## Local data

Projects, excerpts, fetched descriptions, read states, bookmarks, notes, filters, settings and diagnostics are stored locally in SQLite and the application data folder. Monitoring requires no RASED account or dedicated backend. The project database and diagnostics are not automatically uploaded to the developer. Separate usage analytics and the configured-distribution acceptance requirement are described above.

## Khamsat account link

Linking Khamsat is optional and off until you agree, because Khamsat now shows its requests list to signed-in members only. When you link, RASED opens a separate window of the Google Chrome, Microsoft Edge or Brave installed on your device, with a profile that belongs to RASED, and you sign in there yourself. While monitoring runs, RASED then runs that browser in the background without a window (a minimized window may appear on some devices), opens the requests list about once a minute with your account, and reads the content of that page only. RASED does not read your password or cookies, does not apply or reply, and does not touch your normal browser profile. The sign-in is stored only on your device, inside the RASED data folder and under the browser’s own protection, and is excluded from backups, settings exports and analytics; someone who can use your account on this device may reach it. Khamsat sees these visits as your signed-in account, the browser may contact its own vendor under that vendor’s policy, and Google’s policy applies if you sign in with Google. If Khamsat asks for sign-in or restricts access, RASED stops until you act. Khamsat’s terms list using software for the platform among reasons for suspending an account; the decision and responsibility are yours. “Unlink Khamsat” stops reading and deletes this profile from your device; it does not end your other Khamsat sessions.

## External connections

Your device contacts Mostaql directly for RSS and detail pages as needed, the Khamsat unavailable-service requests listing, and the public Nafezly RSS feed when each source is enabled. Previewing or opening a Nafezly project may also request its public page for budget and duration. Project-card data is cached locally to reduce requests and honors source pause and cooldowns. Each site and network provider may receive your IP address, request timing, connection metadata and User-Agent. Project, request, GitHub, LinkedIn and Telegram (t.me) links open in your browser and those sites apply their own policies. RASED does not read your normal browser session or platform passwords. Mostaql, Nafezly and KAF monitoring need no login; Khamsat monitoring requires linking your account, as described in "Khamsat account link"; Nafezly descriptions supplied in RSS are stored locally. Pages of projects you watch are also requested periodically, as described in "Project watch".

## Proposal Assistant: Gemini, OpenAI and Claude

Choose Google Gemini, OpenAI or Anthropic Claude directly. For manual requests, after previewing, approving and pressing Generate, your device sends only the selected Mostaql, Nafezly or KAF title, available description, category, skills, budget, instructions indicating description completeness, freelancer profile and optional proposal-specific notes to the selected company. Optional, revocable standing consent for the current provider, model and key allows a Quick Apply with Assistant click to send the same public data and profile without preview or notes when no saved draft exists. Manual generation uses your selected freelancer profile; generation under standing consent uses your default profile. Saved drafts are reused without an AI request; review and submission remain yours on the platform, and browser preparation is Mostaql/Nafezly only. Changing the active provider/model, saving/deleting a key, importing settings or restoring a backup clears this consent; exports and backups exclude it. Private project notes, other projects and previous drafts are excluded. Drafts, assumptions and questions are stored locally in SQLite with provider/model metadata and can be edited or deleted. No automatic provider fallback or generation during monitoring, startup or project opening. The company may receive your IP, connection data, inputs and outputs. Send only content you are authorized to share.

## How Google handles Gemini data

Under the Gemini API terms, Google uses unpaid-service inputs and outputs to improve its products and technologies, and human reviewers may examine them; Google advises against sending sensitive, confidential or personal information through unpaid services. For paid services associated with an active billing account, Google does not use inputs and outputs to improve its products, but retains limited abuse-prevention logs. Regional exceptions and restrictions apply, including different treatment for the EEA, UK and Switzerland. Review the terms applicable to your account: https://ai.google.dev/gemini-api/terms .

## API keys, costs and verification

Use separate personal keys for each provider, encrypted by your system’s protected storage (Windows protection on Windows, Keychain on macOS, or the secret service such as GNOME Keyring/KWallet on Linux via Electron safeStorage) in files outside SQLite, exports and logs. Delete each key in Settings. Legacy Gemini migration verifies its replacement before removing the original; deletion removes both paths. This does not protect against software running as the same user account on this device. Saved does not mean authenticated. Refreshing models explicitly sends authentication and connection data, not projects; catalogs stay local. An explicit generation test sends fictional input and may consume credits or quota. Last-success metadata is local and tied to key/model, not a future access guarantee. No automatic paid retry.

## OpenAI and Anthropic data handling

API policies differ from consumer chat products. Retention depends on account, model and agreement. RASED sets OpenAI store:false to disable response storage, which does not necessarily remove abuse-monitoring logs: https://developers.openai.com/api/docs/guides/your-data . Anthropic applies commercial API retention with safety, legal, model-specific and contractual exceptions; RASED does not promise zero retention: https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data .

## Software updates

Packaged builds automatically contact GitHub and release-asset hosts at startup and every 6 hours to check for updates, and download only on your request. These services may receive your IP and request/connection metadata; projects, notes and filters are not uploaded. Downloads are cached locally. On Windows and the Linux AppImage, installation requires your request and restarts the app. On macOS, the download is checksum-verified; “Open installer” closes RASED and opens the dmg so you can drag RASED into Applications. On the Linux deb package, RASED notifies you and opens the GitHub releases page so you can install the new .deb yourself. Merely quitting does not install an update.

## Storage and notifications

The database and backups have no application-level encryption. Someone with access to your user account on this device or files may read them. Project titles may appear in system notifications and their history. Disable notifications, mute sound or enable DND as needed; do not put passwords or sensitive data in notes.

## Deletion and backups

Settings → Data can create a complete local backup of opportunities, details, notes, proposal drafts, settings, all your freelancer profiles and their Quick Apply templates, and model choices, and restore it after preview, confirmation and restart. Optional daily or weekly copies run while RASED is running with limited retention. Files are unencrypted and exclude API keys, browser sessions and extension pairing tokens; those secrets remain on their original device. Restore replaces data after creating a rollback copy and does not replay old notifications or submissions. History deletion protects bookmarks, notes, drafts and interested/submitted statuses and creates a backup first. Uninstalling does not delete data or backups automatically; quit from the tray and remove files yourself when no longer needed. Copies saved outside the data folder and system notification history are outside the application’s control.

## Optional sharing

Settings export, backup, screenshots and diagnostic sharing are optional. Settings files include all your freelancer profiles and their Quick Apply templates, filters and model choices; complete backups also contain projects, notes and drafts. These files are unencrypted and can disclose personal data and local paths. Review them before sharing and never attach a complete private backup to a public GitHub report.
