import { useState } from 'react';
import { CheckCircle2, ChevronDown, Loader2, ScanSearch, TriangleAlert } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { TEAM } from '@/lib/siteAgents';
import { counted, plate, quiet, useText } from './ui';

const SECTION = {
  'media-agent': { ar: 'المشغل والحلقات', en: 'Player and episodes' },
  'manga-agent': { ar: 'القارئ والفصول', en: 'Reader and chapters' },
  'catalog-agent': { ar: 'البحث والاكتشاف', en: 'Search and discovery' },
  'data-agent': { ar: 'المكتبة والسجل', en: 'Library and history' },
  'auth-agent': { ar: 'الحسابات والدخول', en: 'Accounts and sign-in' },
  'release-agent': { ar: 'الرئيسية والتحديثات', en: 'Home and updates' },
  'frontend-agent': { ar: 'الواجهة والإعدادات', en: 'Interface and settings' },
};
const FINDING = {
  crash: { ar: 'خطأ يوقف الصفحة', en: 'An error stops the page' },
  blank: { ar: 'الصفحة تبقى فارغة', en: 'The page stays empty' },
  missing_part: { ar: 'جزء من الصفحة لم يُحمّل', en: 'A part of the page did not load' },
  sideways_scroll: { ar: 'المحتوى أعرض من الشاشة', en: 'Content is wider than the screen' },
  slow: { ar: 'تفتح ببطء', en: 'Opens slowly' },
  broken_images: { ar: 'صور لا تظهر', en: 'Pictures do not show' },
};
const VIEW = { phone: { ar: 'الجوال', en: 'phone' }, desktop: { ar: 'الكمبيوتر', en: 'desktop' } };

/** One line from the supervisor about the team itself. */
function supervisor(facts, lang) {
  const en = lang === 'en';
  const list = [
    facts.started > 0 && (en ? `${counted(facts.started, lang, [], ['fault', 'faults'])} sent to the maintenance team` : `أُرسل إلى فريق الصيانة: ${counted(facts.started, lang, ['عطل واحد', 'عطلان', 'أعطال', 'عطلًا'])}`),
    facts.review > 0 && (en ? `${facts.review} waiting for your decision` : `ينتظر قرارك: ${counted(facts.review, lang, ['تعديل واحد', 'تعديلان', 'تعديلات', 'تعديلًا'])}`),
    facts.failed_24h > 0 && (en ? `${facts.failed_24h} did not succeed in the last day` : `لم ينجح خلال يوم: ${counted(facts.failed_24h, lang, ['مهمة واحدة', 'مهمتان', 'مهام', 'مهمة'])}`),
    facts.open_incidents > 0 && (en ? `${facts.open_incidents} open incidents from users` : `بلاغات المستخدمين المفتوحة: ${facts.open_incidents}`),
  ].filter(Boolean);
  return list.length ? list : [en ? 'Nothing needs you.' : 'لا شيء يحتاج إليك.'];
}

function Section({ result }) {
  const { lang } = useLang();
  const k = lang === 'en' ? 'en' : 'ar';
  const [open, setOpen] = useState(false);
  const bad = result.findings.length;
  const head = (
    <>
      {bad ? <TriangleAlert size={16} className="shrink-0 text-amber-300" /> : <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />}
      <span className="min-w-0 flex-1 text-start">
        <span className="block text-[13px] font-bold text-white/90">{SECTION[result.section]?.[k]}</span>
        <span className="block text-[12px] text-white/60">
          {bad ? counted(bad, lang, ['ملاحظة واحدة', 'ملاحظتان', 'ملاحظات', 'ملاحظة'], ['finding', 'findings']) : `${counted(result.pages, lang, ['صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'], ['page', 'pages'])}${k === 'en' ? ', all fine' : ' وكلها سليمة'}`}
        </span>
      </span>
    </>
  );
  if (!bad) return <li className="flex min-h-14 items-center gap-3 px-3.5">{head}</li>;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-14 w-full items-center gap-3 px-3.5">
        {head}<ChevronDown size={15} className={`shrink-0 text-white/50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-2.5 px-3.5 pb-3.5 ps-[42px]">
          {result.findings.map((f, i) => (
            <div key={i} className="text-[12.5px] leading-relaxed text-white/80">
              <p>{FINDING[f.kind]?.[k]} <bdi dir="ltr" className="text-white/60">{f.page}</bdi> <span className="text-white/60">({VIEW[f.view]?.[k]})</span></p>
              <p dir="ltr" className="break-words text-start font-mono text-[11px] text-white/50">{f.detail}</p>
            </div>
          ))}
          <p className="text-[12px] text-white/55">{k === 'en' ? 'In charge: ' : 'المسؤول: '}{TEAM[result.section]?.[k]}</p>
        </div>
      )}
    </li>
  );
}

/** The daily round: a test team per section, and the supervisor over all of them. */
export default function TeamInspection({ team }) {
  const { lang } = useLang();
  const L = useText();
  const { check } = team;
  const [asked, setAsked] = useState(null);
  const running = asked !== null && (check?.created_at || '') === asked;
  const start = async () => {
    const before = check?.created_at || '';
    setAsked(before);
    if (!(await team.checkNow())) setAsked(null);
  };
  return (
    <section aria-labelledby="admin-check">
      <div className="mb-2.5 flex min-h-11 items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="admin-check" className="text-[15px] font-black text-white">{L('فحص أقسام الموقع', 'Inspection of the site')}</h2>
          <p className="text-[12px] text-white/60">
            {check ? `${L('آخر فحص', 'Last')} ${new Date(check.created_at).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}` : L('يعمل كل يوم تلقائيًا', 'Runs by itself every day')}
          </p>
        </div>
        <button type="button" onClick={start} disabled={running} className={quiet}>
          {running ? <Loader2 size={14} className="animate-spin" /> : <ScanSearch size={14} />}{running ? L('جارٍ الفحص', 'Inspecting') : L('افحص الآن', 'Inspect now')}
        </button>
      </div>
      <div className={plate}>
        {check ? (
          <>
            <div className="border-b border-white/[0.09] px-3.5 py-3">
              <p className="text-[13px] font-black text-white/90">{L('الفريق المشرف', 'The supervisor')}</p>
              {supervisor(check.facts || {}, lang).map((line) => <p key={line} className="text-[12.5px] leading-relaxed text-white/70">{line}</p>)}
            </div>
            <ul className="divide-y divide-white/[0.06]">{check.results.map((r) => <Section key={r.section} result={r} />)}</ul>
          </>
        ) : (
          <p className="px-4 py-6 text-[13px] leading-relaxed text-white/70">
            {L('لكل قسم فريق تجربة يفتح صفحاته على الجوال والكمبيوتر، ويرسل ما يجده إلى فريق الصيانة. اضغط «افحص الآن» لأول فحص، ويستغرق بضع دقائق.', 'Each section has a test team that opens its pages on phone and desktop and sends what it finds to maintenance. Press Inspect now for the first round, which takes a few minutes.')}
          </p>
        )}
      </div>
    </section>
  );
}
