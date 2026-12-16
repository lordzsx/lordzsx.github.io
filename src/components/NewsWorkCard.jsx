import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, User, Building2, Layers, Star, BookOpen, Tv, ArrowLeft, Link2 } from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { getSynopsisAr } from '@/lib/synopsisAr';
import { getDisplayTitle } from '@/lib/titleSystem';
import { typeLabelAr } from '@/lib/workKind';

const STATUS_AR = {
  'Finished Airing': 'مكتمل', 'Currently Airing': 'يُعرض حالياً', 'Not yet aired': 'لم يُعرض بعد',
  Finished: 'مكتمل', Publishing: 'مستمر', 'Not yet published': 'لم يصدر بعد', 'On Hiatus': 'متوقف مؤقتاً', Discontinued: 'متوقف',
};
const SEASON_AR = { winter: 'الشتاء', spring: 'الربيع', summer: 'الصيف', fall: 'الخريف' };

function fmtDate(iso) {
  if (!iso) return null;
  try { return new Date(iso).toLocaleDateString('ar', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return null; }
}

/** Kunaiu-style "about the work" card shown under an anime/manga news article. */
export default function NewsWorkCard({ work }) {
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [ar, setAr] = useState(null);
  const type = work.type === 'manga' ? 'manga' : 'anime';

  useEffect(() => {
    let on = true;
    jikanGet(`/${type}/${work.malId}/full`).then(j => { if (on) setD(j?.data || null); }).catch(() => {});
    getSynopsisAr(type, work.malId).then(t => { if (on && t) setAr(t); }).catch(() => {});
    return () => { on = false; };
  }, [type, work.malId]);

  const go = (t, id) => navigate(`/discover/${t}/${id}`);
  if (!d) {
    return (
      <button onClick={() => go(type, work.malId)} className="mt-8 w-full flex items-center justify-between gap-3 rounded-2xl bg-[#13161b] border border-white/[0.08] px-4 h-14">
        <span className="text-sm font-black text-emerald-400 truncate" dir="auto">{work.title}</span>
        <ArrowLeft size={16} className="text-white/50" />
      </button>
    );
  }

  const isAnime = type === 'anime';
  const cover = d.images?.jpg?.large_image_url || d.images?.jpg?.image_url;
  const start = fmtDate(isAnime ? d.aired?.from : d.published?.from);
  const end = fmtDate(isAnime ? d.aired?.to : d.published?.to);
  const maker = isAnime ? (d.studios || []).map(s => s.name).join('، ') : (d.authors || []).map(s => s.name.replace(/,\s*/, ' ')).join('، ');
  const count = isAnime ? d.episodes : d.chapters;
  const rels = Array.isArray(d.relations) ? d.relations : [];
  const pick = (names) => rels.filter(r => names.includes(r.relation)).flatMap(r => r.entry.map(e => ({ ...e, relation: r.relation })));
  const prequels = pick(['Prequel']);
  const sequels = pick(['Sequel']);
  const parent = pick(['Parent story', 'Alternative version', 'Adaptation']);
  const syn = (ar || d.synopsis || '').replace(/\[Written by MAL Rewrite\]/g, '').trim();

  const facts = [
    [Tv, isAnime ? 'النوع' : 'النوع', typeLabelAr(d)],
    [Calendar, 'بدأ في', start ? `${start}${d.season && d.year && isAnime ? ` (${SEASON_AR[d.season] || d.season} ${d.year})` : ''}` : null],
    [Calendar, 'انتهى في', end],
    [isAnime ? Building2 : User, isAnime ? 'الاستوديو' : 'المؤلف', maker],
    [Layers, isAnime ? 'عدد الحلقات' : 'عدد الفصول', count ? String(count) : null],
    [BookOpen, 'الحالة', STATUS_AR[d.status] || d.status],
    [Star, 'التقييم', d.score ? String(d.score) : null],
  ].filter(f => f[2]);

  const RelRow = ({ label, list }) => list.length ? (
    <div className="flex items-start gap-2 text-[12px]">
      <Link2 size={13} className="text-emerald-400 mt-0.5 flex-shrink-0" />
      <span className="text-white/60">{label}:</span>
      <span className="flex flex-wrap gap-x-2 gap-y-1">
        {list.slice(0, 4).map(e => (
          <button key={`${e.type}${e.mal_id}`} onClick={() => go(e.type === 'manga' ? 'manga' : 'anime', e.mal_id)} className="text-emerald-400 font-bold underline underline-offset-4" dir="auto">{e.name}</button>
        ))}
      </span>
    </div>
  ) : null;

  return (
    <section className="mt-8 rounded-3xl bg-[#13161b] border border-white/[0.08] overflow-hidden">
      <div className="flex gap-3.5 p-4">
        {cover && <img decoding="async" src={cover} alt="" loading="lazy" className="w-24 aspect-[2/3] rounded-xl object-cover flex-shrink-0" />}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold text-emerald-400 mb-1">عن {isAnime ? 'الأنمي' : 'المانجا'}</p>
          <h3 className="text-[15px] font-black text-white leading-snug" dir="auto">{getDisplayTitle(d)}</h3>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {(d.genres || []).slice(0, 5).map(g => <span key={g.mal_id} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/[0.07] text-white/70">{g.name}</span>)}
          </div>
        </div>
      </div>

      {(prequels.length > 0 || parent.length > 0 || sequels.length > 0) && (
        <div className="px-4 pb-3 space-y-1.5">
          <RelRow label={prequels.length ? 'تكملة لـ' : 'مرتبط بـ'} list={prequels.length ? prequels : parent} />
          <RelRow label="تليه تكملة" list={sequels} />
        </div>
      )}

      {facts.length > 0 && (
        <dl className="px-4 pb-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
          {facts.map(([Icon, k, v]) => (
            <div key={k} className={`flex items-start gap-2 ${String(v).length > 28 ? 'col-span-2' : ''}`}>
              <Icon size={13} className="text-white/40 mt-0.5 flex-shrink-0" />
              <div className="min-w-0"><dt className="text-[10px] text-white/40">{k}</dt><dd className="text-[12px] font-bold text-white/90" dir="auto">{v}</dd></div>
            </div>
          ))}
        </dl>
      )}

      {syn && (
        <div className="px-4 pb-4">
          <p className="text-[10px] font-bold text-white/40 mb-1">القصة</p>
          <p className="text-[12.5px] leading-[1.9] text-white/75 line-clamp-6" dir="auto">{syn}</p>
        </div>
      )}

      <button onClick={() => go(type, work.malId)} className="w-full h-12 flex items-center justify-center gap-2 border-t border-white/[0.06] text-[13px] font-black text-emerald-400 active:bg-white/[0.03]">
        فتح صفحة العمل <ArrowLeft size={15} />
      </button>
    </section>
  );
}
