import { useLang } from '@/lib/i18n';
import { counted } from './ui';

export const UNIT = {
  'media-agent': { ar: 'المشغل', en: 'Player' },
  'manga-agent': { ar: 'القارئ', en: 'Reader' },
  'catalog-agent': { ar: 'البحث والمصادر', en: 'Search & sources' },
  'data-agent': { ar: 'المكتبة', en: 'Library' },
  'auth-agent': { ar: 'الحسابات', en: 'Accounts' },
  'release-agent': { ar: 'التحديثات', en: 'Updates' },
  'frontend-agent': { ar: 'الواجهة', en: 'Interface' },
};
const TOP = ['media-agent', 'manga-agent', 'catalog-agent'];
const BOTTOM = ['data-agent', 'auth-agent', 'release-agent', 'frontend-agent'];

function unitState(jobs, id) {
  const mine = jobs.filter((j) => j.agent === id);
  const queued = mine.filter((j) => j.status === 'queued').length;
  if (mine.some((j) => j.status === 'running')) return { state: 'running', ar: 'يعمل الآن', en: 'Working' };
  if (mine.some((j) => j.status === 'review')) return { state: 'review', ar: 'ينتظر قرارك', en: 'Needs you' };
  if (queued) return { state: 'queued', ar: `${queued} في الانتظار`, en: `${queued} waiting` };
  if (mine[0]?.status === 'failed') return { state: 'failed', ar: 'لم تنجح آخر مهمة', en: 'Last job failed' };
  return { state: 'idle', ar: 'جاهز', en: 'Ready' };
}

/** The whole team at a glance. Tapping a unit narrows the work list to it. */
export default function TeamFormation({ jobs, waiting, reading, selected, onSelect, onLead }) {
  const { lang, dir } = useLang();
  const k = lang === 'en' ? 'en' : 'ar';
  const unit = (id) => {
    const s = unitState(jobs, id);
    return (
      <button key={id} type="button" dir={dir} className="zf-unit" data-state={s.state} aria-pressed={selected === id} onClick={() => onSelect(selected === id ? '' : id)}>
        <span className="max-w-full text-[12.5px] font-black leading-tight sm:text-[14px]">{UNIT[id][k]}</span>
        <span className="text-[11px] leading-tight text-white/75">{s[k]}</span>
      </button>
    );
  };
  const running = jobs.filter((j) => j.status === 'running').length;
  let lead = k === 'en' ? 'Ready for your request' : 'جاهز لطلبك';
  if (reading) lead = k === 'en' ? 'Reading your request' : 'يقرأ طلبك';
  else if (waiting) lead = counted(waiting, lang, ['قرار واحد ينتظرك', 'قراران ينتظرانك', 'قرارات تنتظرك', 'قرارًا ينتظرك'], ['decision for you', 'decisions for you']);
  else if (running) lead = k === 'en' ? 'The team is working' : 'الفريق يعمل';
  return (
    <div className="zf" role="group" aria-label={k === 'en' ? 'The agent team' : 'فريق الوكلاء'}>
      <div className="zf-row is-top">{TOP.map(unit)}</div>
      <button type="button" dir={dir} className="zf-unit zf-lead" onClick={onLead}>
        <span className="text-[15px] font-black leading-tight sm:text-[19px]">{k === 'en' ? 'Team lead' : 'قائد الفريق'}</span>
        <span className="text-[12px] font-bold leading-tight sm:text-[13px]">{lead}</span>
      </button>
      <div className="zf-row is-bottom">{BOTTOM.map(unit)}</div>
    </div>
  );
}
