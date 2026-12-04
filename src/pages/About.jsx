import { Link } from 'react-router-dom';
import { Archive, Sparkles, ShieldCheck, Mail, ArrowLeft } from 'lucide-react';

export default function About() {
  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir="rtl">
      <div className="max-w-3xl mx-auto px-5 pt-8">
        <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground/70 mb-5">
          <Archive size={13} className="text-primary" />
          <span>أرشيفك الشخصي</span>
        </div>

        <h1 className="text-3xl font-black text-foreground leading-tight">
          عن <span className="text-primary">My Zord</span>
        </h1>

        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          My Zord هو أرشيف شخصي للأنمي والمانجا، مصمَّم ليعمل كمساحة واحدة تجمع كل ما تتابعه في مكان
          واحد بدل أن تتنقل بين عشرات المواقع والتطبيقات. يبدأ التطبيق بمكتبة منظّمة تقسّم أعمالك إلى
          أنمي ومانجا، وتتيح لك متابعة حالة كل عمل: تشاهد الآن، مكتمل، مشاهدة لاحقاً، معلّق، أو متروك،
          مع التقييم والملاحظات وتاريخ الإضافة. وإلى جانب المكتبة، يوفّر My Zord صفحات للاستكشاف
          والمواسم والجدول الأسبوعي وأحدث الإصدارات، فتصل إلى الحلقات والفصول الجديدة والقادمة بسرعة،
          إضافة إلى إحصائيات واضحة عن ساعات المشاهدة ونسبة الإنجاز وتوزيع الأعمال والأنواع الأكثر
          متابعة، ومجلدات ذكية تجمع أجزاء العمل الواحد (المواسم والأفلام والأوفا) تحت بطاقة واحدة.
        </p>

        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          صُمّم My Zord لمن يتابع الأنمي والمانجا بانتظام ويحتاج أرشيفاً هادئاً وسريعاً: من يريد معرفة
          أين توقّف بالضبط، ما الأعمال التي لم يكملها، وما الحلقات التي صدرت هذا الأسبوع، دون ضجيج أو
          محتوى لا يهمه. واجهة التطبيق عربية بالكامل من اليمين إلى اليسار، وبألوان سوداء عميقة مناسبة
          لشاشات AMOLED لتقليل إجهاد العين واستهلاك البطارية، مع تصميم يعمل بسلاسة على الهاتف والحاسب.
        </p>

        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          يُبنى My Zord ويُدار بشكل مستقل على يد مطوّره، كأداة شخصية أولاً ثم كتطبيق متاح لمن يريد
          أرشيفاً مشابهاً. تُجلب بيانات الأعمال من مصادر عامة مثل MyAnimeList وAniList، بينما تبقى
          مكتبتك وتقييماتك وملاحظاتك محفوظة في حسابك الخاص، ولا تُشارك مع أي طرف آخر.
        </p>

        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          {[
            { icon: Sparkles, title: 'مكتبة ذكية', text: 'مجلدات تلقائية لكل سلسلة وأجزائها' },
            { icon: ShieldCheck, title: 'بياناتك لك', text: 'حساب خاص وقفل PIN اختياري' },
            { icon: Archive, title: 'إحصائيات دقيقة', text: 'تقدمك وساعات مشاهدتك في مكان واحد' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-border/40 bg-card p-4">
              <Icon size={16} className="text-primary" />
              <p className="mt-2 text-xs font-black text-foreground">{title}</p>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-border/40 bg-card p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-black text-foreground">لديك سؤال أو ملاحظة؟</p>
            <p className="mt-1 text-[11px] text-muted-foreground">راسلنا وسنعود إليك في أقرب وقت.</p>
          </div>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-black text-primary-foreground active:scale-95 transition-transform"
          >
            <Mail size={13} /> صفحة التواصل
            <ArrowLeft size={13} />
          </Link>
        </div>

        <p className="mt-6 text-[10px] text-muted-foreground/60 leading-5">
          <ShieldCheck size={11} className="inline ml-1 text-primary" />
          My Zord أرشيف شخصي غير ربحي لعرض بيانات الأعمال ومتابعتها، ولا يستضيف ملفات الفيديو أو الفصول.
        </p>
      </div>
    </div>
  );
}