import { Archive, BookOpen, CircleHelp, FileText, ShieldCheck } from 'lucide-react';

// Long-form content for src/pages/InfoPages.jsx (Terms of Service, Privacy
// Policy, FAQ, Sources & Rights). This lives in its own file rather than the
// flat STRINGS dictionary in src/lib/i18n.js, because it is paragraph-level
// legal/FAQ content, not short UI chrome — cramming it into i18n.js would
// bloat that file and break its established pattern.
//
// PAGES_AR is the original Arabic content, unchanged. PAGES_EN is its
// English translation, written to the same structure (icon, eyebrow, title,
// description, notice, faq, sections[].title/paragraphs/bullets/links).
// `icon` and `links[].href` are identical between the two — only `label`
// fields on links, and every prose field, are translated.

const PAGES_AR = {
  '/terms': {
    icon: FileText,
    eyebrow: 'استخدام واضح ومسؤول',
    title: 'شروط الاستخدام',
    description: 'توضح هذه الشروط قواعد استخدام My Zord وحدود مسؤولية التطبيق والمصادر الخارجية.',
    notice: 'باستخدامك My Zord، فأنت توافق على هذه الشروط. إذا لم توافق عليها، فتوقف عن استخدام التطبيق.',
    sections: [
      {
        title: '١. ما يقدمه التطبيق',
        paragraphs: [
          'My Zord أداة لتنظيم مكتبتك الشخصية ومتابعة الأنمي والمانجا والمانهوا، واكتشاف معلومات الأعمال والفصول والحلقات من مصادر خارجية. قد تختلف الميزات والمصادر المتاحة بحسب الجهاز والمنطقة وحالة الخدمة.',
          'لا يملك التطبيق حقوق الأعمال أو المواد المعروضة من مزودي البيانات أو خدمات الاستضافة الخارجية، ولا يعني ظهور مادة أو رابط أن My Zord يملكها أو يتبناها.',
        ],
      },
      {
        title: '٢. الحساب والمكتبة',
        bullets: [
          'قد تحتاج إلى حساب لبعض الميزات. أدخل معلومات صحيحة، وحافظ على سرية كلمة المرور ووسائل تسجيل الدخول.',
          'أنت مسؤول عن النشاط الذي يجري من خلال حسابك وعن مراجعة بيانات مكتبتك ونسخها احتياطياً.',
          'تتيح الإعدادات تصدير نسخة من بياناتك وحذف الحساب. حذف بيانات الجهاز وحده لا يحذف بالضرورة نسخة الحساب السحابية.',
        ],
      },
      {
        title: '٣. الاستخدام المقبول',
        bullets: [
          'استخدم التطبيق بما يتفق مع القوانين المطبقة وشروط الخدمات التي تتصل بها.',
          'لا تحاول تعطيل التطبيق أو تجاوز ضوابطه، أو الوصول غير المصرح به إلى حسابات أو أنظمة أو بيانات الغير.',
          'لا تستخدم التطبيق لنشر أو طلب مواد تنتهك حقوق الآخرين أو للإضرار بهم.',
        ],
      },
      {
        title: '٤. البيانات والروابط الخارجية',
        paragraphs: [
          'تعتمد بعض المعلومات والروابط أو المشغلات على أطراف خارجية، ومنها AniList وJikan وMangaDex ومواقع تشغيل مرتبطة بالمحتوى. قد تتغير هذه الخدمات أو تتوقف، وتخضع زيارتها لشروطها وسياسات الخصوصية الخاصة بها.',
          'عند فتح رابط خارجي أو تشغيل مادة مقدمة من طرف آخر، قد يتصل جهازك بذلك الطرف مباشرة. لا يتحكم My Zord في محتوى المواقع الخارجية أو توافرها أو ممارساتها.',
        ],
      },
      {
        title: '٥. التوافر وإخلاء المسؤولية',
        paragraphs: [
          'يُقدَّم التطبيق كما هو وبحسب التوافر. قد تحدث أخطاء أو انقطاعات أو تغييرات، ولا نضمن دقة البيانات الوصفية أو اكتمالها أو استمرار أي ميزة أو مصدر.',
          'إلى الحد الذي يسمح به القانون، لا يتحمل مشغلو التطبيق مسؤولية الخسائر الناشئة عن تعطل خدمة خارجية أو اعتمادك على معلومات غير مكتملة. لا تحد هذه الشروط من أي حق لا يجوز استبعاده قانوناً.',
        ],
      },
      {
        title: '٦. التغييرات والتواصل',
        paragraphs: [
          'قد تُحدَّث هذه الشروط عند تغير التطبيق أو متطلباته. يظهر تاريخ آخر تحديث أعلى الصفحة؛ ويُعد استمرارك في الاستخدام بعد التحديث قبولاً للشروط المعدلة.',
          'للاستفسارات أو الاعتراضات المتعلقة بهذه الشروط، تواصل معنا عبر صفحة التواصل.',
        ],
      },
    ],
  },
  '/privacy': {
    icon: ShieldCheck,
    eyebrow: 'بياناتك وكيفية التعامل معها',
    title: 'سياسة الخصوصية',
    description: 'ملخص عملي للبيانات التي يستخدمها My Zord، ومكان تخزينها، والخيارات المتاحة لك.',
    notice: 'تصف هذه الصفحة سلوك التطبيق كما هو مبني حالياً. وقد تنطبق أيضاً سياسات مزودي تسجيل الدخول والمصادر الخارجية.',
    sections: [
      {
        title: '١. البيانات التي يستخدمها التطبيق',
        bullets: [
          'الحساب: البريد الإلكتروني ومعرّف الحساب، وقد يتضمن الملف الاسم أو الصورة إذا وفرتهما.',
          'محتوى المكتبة: الأعمال المحفوظة وحالتها وتقييمها وملاحظاتك والمفضلة وتقدم المشاهدة أو القراءة.',
          'التفضيلات: إعدادات العرض والقارئ والإشعارات وغيرها من الخيارات التي تختارها.',
          'بيانات تقنية على الجهاز: جلسة تسجيل الدخول، وذاكرة مؤقتة وبيانات محلية لازمة لتشغيل الميزات أو تذكر تفضيلاتك.',
        ],
      },
      {
        title: '٢. لماذا تُستخدم',
        paragraphs: [
          'تُستخدم هذه البيانات لتسجيل الدخول، وعرض مكتبتك ومزامنتها عند استخدام حساب، واستعادة تقدمك وتفضيلاتك، وتشغيل الميزات التي تطلبها. تُطلب صلاحية الإشعارات من المتصفح عند الحاجة إلى التنبيهات، ويمكنك رفضها أو تغييرها من إعدادات جهازك.',
        ],
      },
      {
        title: '٣. التخزين والتحكم',
        paragraphs: [
          'تُحفظ بيانات الحساب والمكتبة المرتبطة به في خدمات My Zord الخلفية، ويحتفظ التطبيق بنسخ مؤقتة أو محلية على جهازك لتحسين الاستجابة ودعم الاستخدام دون اتصال. قد تُحفظ إعدادات الجهاز وسجل النشاط محلياً في المتصفح.',
          'يمكنك تعديل عناصر المكتبة أو حذفها، وتصدير بياناتك أو استيراد نسخة احتياطية من الإعدادات. يتوفر حذف الحساب من إعدادات الحساب. تسجيل الخروج أو مسح ذاكرة المتصفح قد يزيل النسخة المحلية ولا يعني وحده حذف بيانات الحساب من الخدمة.',
        ],
      },
      {
        title: '٤. الخدمات الخارجية',
        paragraphs: [
          'يستعلم التطبيق من خدمات مستقلة لعرض البيانات أو المحتوى، ومنها AniList وJikan وMangaDex، ويستخدم Supabase لإدارة الحساب والبيانات السحابية، وقد يستخدم Firebase للإشعارات. فتح روابط أو مشغلات خارجية يرسل طلباً إلى مزودها.',
          'قد تتلقى هذه الخدمات بيانات تقنية مثل عنوان الشبكة ومعلومات المتصفح وفقاً لطريقة الاتصال بها وسياساتها. لا يدير My Zord سياسات الاحتفاظ أو الخصوصية الخاصة بهذه الجهات؛ راجع مواقعها الرسمية لمعرفة التفاصيل.',
        ],
      },
      {
        title: '٥. حماية بياناتك',
        paragraphs: [
          'اتخذ احتياطات معقولة لحماية حسابك وجهازك، ولا تشارك كلمة المرور. لا توجد وسيلة نقل أو تخزين إلكترونية مضمونة بالكامل؛ لذلك لا يمكن الوعد بأمان مطلق.',
          'للاستفسار عن بياناتك أو الإبلاغ عن مشكلة خصوصية، راسلنا عبر صفحة التواصل واذكر البريد المرتبط بالحساب عند الحاجة.',
        ],
      },
      {
        title: '٦. التحديثات',
        paragraphs: [
          'قد تتغير هذه السياسة عند إضافة ميزات أو مزودي خدمة. سنحدّث تاريخ الصفحة عند تعديلها، وننصح بمراجعتها من وقت لآخر.',
        ],
      },
    ],
  },
  '/help': {
    icon: CircleHelp,
    eyebrow: 'إجابات سريعة',
    title: 'الأسئلة الشائعة',
    faq: true,
    description: 'اضغط على السؤال لعرض إجابته. كل سؤال مستقل عن الآخر.',
    sections: [
      {
        title: 'كيف أحفظ أعمالي؟',
        paragraphs: [
          'أضف العمل إلى المكتبة واختر حالته. سجّل الدخول لمزامنة مكتبتك بين جلسات الحساب؛ أما بعض التفضيلات والبيانات المؤقتة فتظل محفوظة في متصفح جهازك.',
        ],
      },
      {
        title: 'هل أستطيع نقل مكتبتي أو حذفها؟',
        paragraphs: [
          'افتح الإعدادات ثم قسم البيانات لتصدير نسخة احتياطية أو استيرادها. لإزالة بيانات الحساب، استخدم خيار حذف الحساب في قسم الحساب، واقرأ التنبيه الذي يظهر قبل تأكيد الإجراء.',
        ],
      },
      {
        title: 'لماذا لا يعمل رابط حلقة أو فصل؟',
        paragraphs: [
          'قد يكون المصدر الخارجي غير متاح أو غيّر رابطه أو فرض قيوداً إقليمية. جرّب مصدراً آخر إن كان متاحاً، أو أرسل لنا اسم العمل ورقم الحلقة أو الفصل وصفحة حدوث المشكلة.',
        ],
      },
      {
        title: 'هل يستضيف My Zord الحلقات والفصول؟',
        paragraphs: [
          'لا يرفع التطبيق ملفات الأعمال ولا يملك حقوقها. بعض بيانات الفصول أو الصور ومشغلات الفيديو تأتي من خدمات خارجية، وقد تُعرض داخل التطبيق أو تفتح في موقع المزود. حقوق المواد تبقى لأصحابها ومصادرها.',
        ],
      },
      {
        title: 'كيف أتحكم بالإشعارات؟',
        paragraphs: [
          'يمكنك تغيير تفضيلات التنبيه من إعدادات الإشعارات في التطبيق، كما يمكنك منع الإشعارات أو إيقافها من إعدادات المتصفح أو الجهاز.',
        ],
      },
      {
        title: 'لماذا لا تظهر بعض الفصول أو لا توجد فصول عربية؟',
        paragraphs: [
          'يعرض My Zord الفصول القابلة للقراءة فقط، وهي التي تتيحها MangaDex. الترجمة العربية متوفرة لعدد محدود من الأعمال لأن الفصول تُرفع من فِرق الترجمة المتطوعة؛ والأعمال المرخّصة رسمياً مثل بعض السلاسل الشهيرة قد تُسحب فصولها من المصدر فلا يمكن عرضها.',
        ],
      },
      {
        title: 'كيف أغيّر لغة الفصول؟',
        paragraphs: ['من الإعدادات ← القراءة. اللغة تُطبّق على القارئ وعلى قوائم الفصول في كل الأعمال.'],
      },
      {
        title: 'كيف أحدد عدة أعمال دفعة واحدة؟',
        paragraphs: ['اضغط مطولاً على أي عمل، ثم استمر بالضغط ثانية إضافية ليبدأ وضع التحديد المتعدد، وبعدها المس بقية الأعمال لتحديدها وغيّر حالتها أو احذفها معاً.'],
      },
      {
        title: 'من أين تأتي الأخبار؟',
        paragraphs: ['تُجمع من مصادر أخبار الأنمي والمانجا الرسمية والموثوقة وتُلخَّص بالعربية، وتُحدَّث كل ثلاث ساعات. يظهر مع كل خبر رابط العمل داخل التطبيق ورابط المصدر الأصلي.'],
      },
      {
        title: 'هل تصلني إشعارات عن أعمالي؟',
        paragraphs: ['نعم: الحلقات والفصول الجديدة، وأخبار الأعمال الموجودة في مكتبتك أو المرتبطة بها. فعّل الإشعارات من الإعدادات ← الإشعارات.'],
      },
      {
        title: 'كيف أتواصل مع فريق التطبيق؟',
        paragraphs: [
          'افتح صفحة «تواصل معنا» وأرسل وصفاً واضحاً للاقتراح أو المشكلة. عند الإبلاغ عن خلل، أضف اسم العمل والخطوات التي اتبعتها ونوع جهازك إن أمكن.',
        ],
      },
    ],
  },
  '/sources': {
    icon: BookOpen,
    eyebrow: 'البيانات والملكية',
    title: 'المصادر والحقوق',
    description: 'تعريف بمصادر البيانات الخارجية واحترام حقوق أصحاب الأعمال.',
    sections: [
      {
        title: 'مصادر البيانات',
        paragraphs: [
          'قد يستعين My Zord بـ AniList وJikan لبيانات الأنمي والمانجا والشخصيات، وبـ MangaDex لبيانات الفصول والصور المتاحة عبر خدمته. قد تختلف البيانات أو تتأخر أو لا تظهر لبعض الأعمال.',
        ],
        links: [
          { label: 'AniList', href: 'https://anilist.co' },
          { label: 'Jikan API', href: 'https://jikan.moe' },
          { label: 'MangaDex', href: 'https://mangadex.org' },
        ],
      },
      {
        title: 'حقوق الأعمال',
        paragraphs: [
          'الأسماء والصور والملخصات والفصول والحلقات ومواد الترويج ملك لأصحاب حقوقها أو لمصادرها الأصلية. لا يعني عرض بيانات عمل في My Zord نقل ملكيته أو منح ترخيص لإعادة استخدامه.',
          'يعمل My Zord كأداة فهرسة ومتابعة، ولا يدّعي التمثيل الرسمي لأي ناشر أو استوديو أو منصة مذكورة. تخضع المواد والروابط الخارجية لشروط مزوديها.',
        ],
      },
      {
        title: 'طلب تصحيح أو إزالة',
        paragraphs: [
          'إذا كنت صاحب حق وترى أن رابطاً أو مادة معروضة تحتاج إلى مراجعة، تواصل معنا مع رابط الصفحة وتفاصيل العمل وما يثبت صلتك بالطلب. سنراجع البلاغ ونتخذ الإجراء المناسب ضمن نطاق سيطرتنا.',
        ],
      },
    ],
  },
};

const PAGES_EN = {
  '/terms': {
    icon: FileText,
    eyebrow: 'Clear, responsible use',
    title: 'Terms of Use',
    description: 'These terms explain the rules for using My Zord and the limits of the app\'s responsibility and of external sources.',
    notice: 'By using My Zord, you agree to these terms. If you do not agree, please stop using the app.',
    sections: [
      {
        title: '1. What the app provides',
        paragraphs: [
          'My Zord is a tool for organizing your personal library and tracking anime, manga, and manhwa, and for discovering information about titles, chapters, and episodes from external sources. Available features and sources may vary by device, region, and service status.',
          'The app does not own the rights to the titles or material displayed by data providers or external hosting services, and the appearance of material or a link does not mean My Zord owns or endorses it.',
        ],
      },
      {
        title: '2. Account and library',
        bullets: [
          'Some features may require an account. Provide accurate information, and keep your password and sign-in credentials confidential.',
          'You are responsible for activity that occurs through your account and for reviewing and backing up your library data.',
          'Settings let you export a copy of your data and delete your account. Deleting device data alone does not necessarily delete the cloud copy of your account.',
        ],
      },
      {
        title: '3. Acceptable use',
        bullets: [
          'Use the app in accordance with applicable laws and the terms of the services it connects to.',
          'Do not attempt to disrupt the app or bypass its controls, or gain unauthorized access to others\' accounts, systems, or data.',
          'Do not use the app to post or request material that infringes others\' rights or that harms them.',
        ],
      },
      {
        title: '4. Data and external links',
        paragraphs: [
          'Some information, links, or players rely on external parties, including AniList, Jikan, MangaDex, and content-related hosting sites. These services may change or shut down, and visiting them is subject to their own terms and privacy policies.',
          'When you open an external link or play material provided by another party, your device may connect to that party directly. My Zord does not control the content, availability, or practices of external sites.',
        ],
      },
      {
        title: '5. Availability and disclaimer',
        paragraphs: [
          'The app is provided as is and as available. Errors, interruptions, or changes may occur, and we do not guarantee the accuracy or completeness of metadata or the continuation of any feature or source.',
          'To the extent permitted by law, the app\'s operators are not liable for losses arising from an external service\'s disruption or your reliance on incomplete information. These terms do not limit any right that cannot legally be excluded.',
        ],
      },
      {
        title: '6. Changes and contact',
        paragraphs: [
          'These terms may be updated as the app or its requirements change. The last-updated date appears at the top of the page; continuing to use the app after an update constitutes acceptance of the revised terms.',
          'For questions or objections regarding these terms, contact us through the contact page.',
        ],
      },
    ],
  },
  '/privacy': {
    icon: ShieldCheck,
    eyebrow: 'Your data and how it is handled',
    title: 'Privacy Policy',
    description: 'A practical summary of the data My Zord uses, where it is stored, and the choices available to you.',
    notice: 'This page describes the app\'s behavior as currently built. The policies of sign-in providers and external sources may also apply.',
    sections: [
      {
        title: '1. Data the app uses',
        bullets: [
          'Account: your email address and account identifier; your profile may include a name or photo if you provided them.',
          'Library content: saved titles and their status, your ratings, notes, favorites, and watching or reading progress.',
          'Preferences: display, reader, and notification settings, and other options you choose.',
          'Technical data on the device: sign-in session, cache, and local data needed to run features or remember your preferences.',
        ],
      },
      {
        title: '2. Why it is used',
        paragraphs: [
          'This data is used to sign you in, display and sync your library when you use an account, restore your progress and preferences, and run the features you request. Notification permission is requested from the browser when alerts are needed, and you can decline or change it from your device settings.',
        ],
      },
      {
        title: '3. Storage and control',
        paragraphs: [
          'Account data and its associated library are stored on My Zord\'s backend services, and the app keeps temporary or local copies on your device to improve responsiveness and support offline use. Device settings and activity history may be stored locally in the browser.',
          'You can edit or delete library items, and export your data or import a settings backup. Account deletion is available from account settings. Signing out or clearing browser storage may remove the local copy but does not by itself delete account data from the service.',
        ],
      },
      {
        title: '4. External services',
        paragraphs: [
          'The app queries independent services to display data or content, including AniList, Jikan, and MangaDex, uses Supabase to manage the account and cloud data, and may use Firebase for notifications. Opening external links or players sends a request to their provider.',
          'These services may receive technical data such as your network address and browser information, depending on how you connect to them and their own policies. My Zord does not manage these parties\' retention or privacy policies; check their official sites for details.',
        ],
      },
      {
        title: '5. Protecting your data',
        paragraphs: [
          'Take reasonable precautions to protect your account and device, and do not share your password. No method of electronic transmission or storage is completely secure, so absolute security cannot be promised.',
          'To ask about your data or report a privacy issue, message us through the contact page and mention the email linked to your account if needed.',
        ],
      },
      {
        title: '6. Updates',
        paragraphs: [
          'This policy may change as features or service providers are added. We will update the page\'s date when it is revised, and recommend reviewing it from time to time.',
        ],
      },
    ],
  },
  '/help': {
    icon: CircleHelp,
    eyebrow: 'Quick answers',
    title: 'FAQ',
    faq: true,
    description: 'Tap a question to see its answer. Each question stands on its own.',
    sections: [
      {
        title: 'How do I save my titles?',
        paragraphs: [
          'Add the title to your library and choose its status. Sign in to sync your library across account sessions; some preferences and temporary data remain saved in your device\'s browser.',
        ],
      },
      {
        title: 'Can I transfer or delete my library?',
        paragraphs: [
          'Open Settings, then the Data section, to export or import a backup. To remove account data, use the delete-account option in the Account section, and read the warning shown before confirming the action.',
        ],
      },
      {
        title: 'Why doesn\'t an episode or chapter link work?',
        paragraphs: [
          'The external source may be unavailable, may have changed its link, or may impose regional restrictions. Try another source if available, or send us the title\'s name, the episode or chapter number, and the page where the problem occurred.',
        ],
      },
      {
        title: 'Does My Zord host the episodes and chapters?',
        paragraphs: [
          'The app does not upload title files and does not own their rights. Some chapter data, images, and video players come from external services and may be displayed inside the app or opened on the provider\'s site. Rights to the material remain with their owners and sources.',
        ],
      },
      {
        title: 'How do I control notifications?',
        paragraphs: [
          'You can change alert preferences from the app\'s Notifications settings, and you can also block or disable notifications from your browser or device settings.',
        ],
      },
      {
        title: 'Why don\'t some chapters appear, or why are there no Arabic chapters?',
        paragraphs: [
          'My Zord displays only the chapters made readable by MangaDex. Arabic translation is available for a limited number of titles because chapters are uploaded by volunteer translation groups; officially licensed titles, such as some popular series, may have their chapters pulled from the source and so cannot be displayed.',
        ],
      },
      {
        title: 'How do I change the chapter language?',
        paragraphs: ['From Settings → Reading. The language applies to the reader and to the chapter lists across all titles.'],
      },
      {
        title: 'How do I select multiple titles at once?',
        paragraphs: ['Press and hold any title, then keep holding for another moment to start multi-select mode, then tap the other titles to select them and change their status or delete them together.'],
      },
      {
        title: 'Where does the news come from?',
        paragraphs: ['It is gathered from official, trusted anime and manga news sources and summarized in Arabic, updating every three hours. Each news item shows a link to the title inside the app and a link to the original source.'],
      },
      {
        title: 'Do I get notified about my titles?',
        paragraphs: ['Yes: new episodes and chapters, and news about titles in your library or related to them. Enable notifications from Settings → Notifications.'],
      },
      {
        title: 'How do I contact the app team?',
        paragraphs: [
          'Open the "Contact us" page and send a clear description of your suggestion or problem. When reporting a bug, add the title\'s name, the steps you followed, and your device type if possible.',
        ],
      },
    ],
  },
  '/sources': {
    icon: BookOpen,
    eyebrow: 'Data and ownership',
    title: 'Sources & Rights',
    description: 'An overview of external data sources and respect for title owners\' rights.',
    sections: [
      {
        title: 'Data sources',
        paragraphs: [
          'My Zord may draw on AniList and Jikan for anime, manga, and character data, and on MangaDex for chapter and image data available through its service. Data may vary, be delayed, or not appear for some titles.',
        ],
        links: [
          { label: 'AniList', href: 'https://anilist.co' },
          { label: 'Jikan API', href: 'https://jikan.moe' },
          { label: 'MangaDex', href: 'https://mangadex.org' },
        ],
      },
      {
        title: 'Title rights',
        paragraphs: [
          'Names, images, summaries, chapters, episodes, and promotional material belong to their rights holders or original sources. Displaying a title\'s data in My Zord does not transfer its ownership or grant a license to reuse it.',
          'My Zord functions as an indexing and tracking tool, and does not claim to officially represent any publisher, studio, or platform mentioned. External material and links are subject to their providers\' terms.',
        ],
      },
      {
        title: 'Request a correction or removal',
        paragraphs: [
          'If you are a rights holder and believe a displayed link or material needs review, contact us with the page link, the title\'s details, and proof of your connection to the request. We will review the report and take appropriate action within our control.',
        ],
      },
    ],
  },
};

export function getInfoPagesContent(lang) {
  return lang === 'en' ? PAGES_EN : PAGES_AR;
}
