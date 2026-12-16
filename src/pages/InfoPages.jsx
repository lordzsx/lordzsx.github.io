import { Link, useLocation } from 'react-router-dom';
import CommunityLinks from '@/components/community/CommunityLinks';
import { useEffect } from 'react';
import { Archive, BookOpen, CheckCircle2, CircleHelp, ExternalLink, FileText,
  Info, Mail, ShieldCheck, Sparkles,
} from 'lucide-react';
import { APP_RELEASE_DATE, APP_VERSION } from '@/lib/releaseNotes';

const UPDATED_AT = '٨ ديسمبر ٢٠٢٦';

const PAGES = {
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

const PAGE_LINKS = [
  { href: '#about', label: 'عن التطبيق', icon: Info },
  { href: '#terms', label: 'شروط الاستخدام', icon: FileText },
  { href: '#privacy', label: 'الخصوصية', icon: ShieldCheck },
  { href: '#help', label: 'الأسئلة الشائعة', icon: CircleHelp },
  { href: '#sources', label: 'المصادر والحقوق', icon: BookOpen },
  { href: '#contact', label: 'تواصل معنا', icon: Mail },
];

const CONTACT_EMAIL = 'myzord.team@gmail.com';

export default function InfoPages() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir="rtl">
      <div className="max-w-3xl mx-auto px-5 pt-8">
        <header className="relative overflow-hidden rounded-3xl border border-primary/20 bg-card p-5 sm:p-7">
          <div className="absolute -left-12 -top-16 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground mb-4">
              <Info size={15} className="text-primary" />
              <span>معلومات التطبيق والسياسات</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-foreground leading-tight">
              كل ما يخص <span className="text-primary">My Zord</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              نبذة عن التطبيق، شروط الاستخدام، الخصوصية، المساعدة، ومصادر البيانات في صفحة واحدة.
            </p>
            <p className="mt-4 text-[10px] font-bold text-muted-foreground/70">
              آخر تحديث: {UPDATED_AT}
            </p>
          </div>
        </header>

        <nav aria-label="أقسام معلومات التطبيق" className="sticky top-header-safe z-20 -mx-5 px-5 py-2.5 mt-2 flex gap-2 overflow-x-auto scrollbar-hide bg-background/90 backdrop-blur">
          {PAGE_LINKS.map(({ href, label, icon: LinkIcon, external }) => {
            const className = "flex-shrink-0 flex items-center gap-1.5 rounded-full border border-border/40 bg-card px-3.5 h-9 text-[11px] font-bold text-white/75 hover:text-white hover:border-primary/40 transition-colors";
            return external ? (
              <Link key={href} to={href} className={className}>
                <LinkIcon size={14} className="shrink-0 text-primary" />
                <span>{label}</span>
              </Link>
            ) : (
              <a key={href} href={href} className={className}>
                <LinkIcon size={14} className="shrink-0 text-primary" />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>

        <section id="about" className="scroll-mt-24 mt-4 rounded-2xl border border-border/40 bg-card p-5">
          <div className="flex items-center gap-3">
            <img decoding="async" src="/my-zord-logo-160.jpg" alt="" className="h-12 w-12 rounded-xl" />
            <div>
              <h2 className="text-sm font-black text-foreground">عن My Zord</h2>
              <p className="mt-1 text-[10px] font-bold text-muted-foreground">الإصدار {APP_VERSION} · {APP_RELEASE_DATE}</p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-7 text-muted-foreground">
            My Zord أرشيف شخصي للأنمي والمانجا والمانهوا، يجمع مكتبتك وتقدمك ومفضلاتك في مكان واحد.
            يمكنك تنظيم الأعمال بحسب حالتها، واكتشاف المواسم والإصدارات، والعودة إلى موضع القراءة أو المشاهدة.
          </p>
          <p className="mt-3 text-xs leading-7 text-muted-foreground">
            تُجلب بيانات الأعمال والفصول وبعض موادها من خدمات خارجية، وقد يتغير توافرها أو دقتها.
            التطبيق أداة مستقلة للمتابعة؛ حقوق الأعمال تبقى لأصحابها ومصادرها.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {[
              { icon: Sparkles, title: 'مكتبة منظمة', text: 'تابع الحالة والتقدم والمفضلة' },
              { icon: ShieldCheck, title: 'خيارات للبيانات', text: 'إدارة الحساب والنسخ الاحتياطية' },
              { icon: Archive, title: 'سجل متابعة', text: 'ارجع إلى ما بدأت مشاهدته أو قراءته' },
            ].map(({ icon: FeatureIcon, title, text }) => (
              <div key={title} className="rounded-xl border border-border/30 bg-muted/15 p-3">
                <FeatureIcon size={15} className="text-primary" />
                <p className="mt-2 text-[11px] font-black text-foreground">{title}</p>
                <p className="mt-1 text-[10px] leading-5 text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-3 space-y-3">
          {Object.entries(PAGES).map(([path, page]) => {
            const Icon = page.icon;
            const id = path.slice(1);
            return (
              <section key={path} id={id} className="scroll-mt-24 rounded-2xl border border-border/40 bg-card p-5">
                <div className="flex items-start gap-3">
                  <Icon size={16} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <h2 className="text-base font-black text-foreground">{page.title}</h2>
                    <p className="mt-1 text-[11px] leading-6 text-muted-foreground">{page.description}</p>
                  </div>
                </div>
                {page.notice && (
                  <div className="mt-4 flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-primary" />
                    <p className="text-[11px] leading-6 text-foreground/80">{page.notice}</p>
                  </div>
                )}
                <div className="mt-4 space-y-4">
                  {page.faq ? page.sections.map((section) => (
                    <details key={section.title} className="group rounded-xl border border-border/40 bg-muted/10 open:border-primary/30">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-black text-foreground">
                        <span>{section.title}</span>
                        <span className="text-primary transition-transform group-open:rotate-45 text-base leading-none">+</span>
                      </summary>
                      <div className="px-4 pb-4">
                        {section.paragraphs?.map((paragraph) => (
                          <p key={paragraph} className="text-xs leading-7 text-muted-foreground">{paragraph}</p>
                        ))}
                      </div>
                    </details>
                  )) : page.sections.map((section) => (
                    <div key={section.title} className="border-t border-border/30 pt-4 first:border-0 first:pt-0">
                      <h3 className="text-xs font-black text-foreground">{section.title}</h3>
                      {section.paragraphs?.map((paragraph) => (
                        <p key={paragraph} className="mt-2 text-xs leading-7 text-muted-foreground">{paragraph}</p>
                      ))}
                      {section.bullets && (
                        <ul className="mt-2 space-y-2 pr-4 text-xs leading-6 text-muted-foreground list-disc marker:text-primary">
                          {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                      )}
                      {section.links && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {section.links.map((link) => (
                            <a
                              key={link.href}
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-border/50 bg-muted/20 px-3 py-2 text-[11px] font-bold text-foreground hover:border-primary/40"
                              dir="ltr"
                            >
                              <ExternalLink size={12} className="text-primary" />
                              {link.label}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <section id="contact" className="scroll-mt-24 mt-3 rounded-2xl border border-primary/25 bg-card p-5">
          <div className="flex items-start gap-3">
            <Mail size={16} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <h2 className="text-base font-black text-foreground">تواصل معنا</h2>
              <p className="mt-1 text-[11px] leading-6 text-muted-foreground">للاقتراحات أو الإبلاغ عن مشكلة في التطبيق أو في بيانات عمل. لا ترسل كلمة مرورك أو أي معلومات حساسة.</p>
            </div>
          </div>
          <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('My Zord — رسالة من المستخدم')}`}
            className="mt-4 flex items-center gap-3 rounded-xl border border-border/40 bg-muted/15 p-4 active:scale-[0.99] transition-transform">
            <span className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center flex-shrink-0"><Mail size={17} className="text-primary" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold text-muted-foreground">البريد الإلكتروني</span>
              <span className="block text-sm font-black text-foreground truncate" dir="ltr" style={{ textAlign: 'right' }}>{CONTACT_EMAIL}</span>
            </span>
          </a>
          <p className="mt-3 text-[11px] leading-6 text-muted-foreground">مدة الرد عادةً ٢٤ إلى ٤٨ ساعة. اذكر اسم العمل أو رابط صفحته عند الإبلاغ عن مشكلة.</p>
          <div className="mt-4"><CommunityLinks /></div>
        </section>
      </div>
    </div>
  );
}
