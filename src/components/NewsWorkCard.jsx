import { useEffect, useState } from 'react';
import { isNotStarted } from '@/lib/smartStatus';
import WorkVolume from '@/components/media/WorkVolume';
import { useNavigate } from 'react-router-dom';
import { Calendar, User, Building2, Layers, BookOpen, ArrowLeft, Link2 } from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { isBlocked } from '@/lib/contentFilter';
import { onlyAllowed } from '@/lib/adultCheck';
import { getSynopsisAr } from '@/lib/synopsisAr';
import { getDisplayTitle } from '@/lib/titleSystem';
import { typeLabelAr } from '@/lib/workKind';
import { useLang } from '@/lib/i18n';

// Jikan release-status value -> display label (pure display mapping, never
// compared against anything; the Jikan string itself stays the lookup key).
function statusLabel(status, t) {
  const map = {
    'Finished Airing': t('newsWorkCard.status.finishedAiring'),
    'Currently Airing': t('newsWorkCard.status.currentlyAiring'),
    'Not yet aired': t('newsWorkCard.status.notYetAired'),
    Finished: t('newsWorkCard.status.finished'),
    Publishing: t('newsWorkCard.status.publishing'),
    'Not yet published': t('newsWorkCard.status.notYetPublished'),
    'On Hiatus': t('newsWorkCard.status.onHiatus'),
    Discontinued: t('newsWorkCard.status.discontinued'),
  };
  return map[status] || status;
}
// Jikan season value -> display label (pure display mapping).
function seasonLabel(season, t) {
  const map = {
    winter: t('newsWorkCard.season.winter'),
    spring: t('newsWorkCard.season.spring'),
    summer: t('newsWorkCard.season.summer'),
    fall: t('newsWorkCard.season.fall'),
  };
  return map[season] || season;
}

function fmtDate(iso, lang) {
  if (!iso) return null;
  try { return new Date(iso).toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return null; }
}

/** Kunaiu-style "about the work" card shown under an anime/manga news article. */
export default function NewsWorkCard({ work }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [d, setD] = useState(null);
  const [ar, setAr] = useState(null);
  const [rels, setRels] = useState([]);
  const type = work.type === 'manga' ? 'manga' : 'anime';

  useEffect(() => {
    let on = true;
    setRels([]);
    jikanGet(`/${type}/${work.malId}/full`).then(j => {
      if (!on) return;
      setD(j?.data || null);
      const related = (Array.isArray(j?.data?.relations) ? j.data.relations : [])
        .flatMap(r => (r.entry || []).map(e => ({ ...e, relation: r.relation })));
      onlyAllowed(related, (e) => (e.type === 'manga' ? 'manga' : 'anime')).then(list => { if (on) setRels(list); }).catch(() => {});
    }).catch(() => {});
    getSynopsisAr(type, work.malId).then(t => { if (on && t) setAr(t); }).catch(() => {});
    return () => { on = false; };
  }, [type, work.malId]);

  const go = (t, id) => navigate(`/discover/${t}/${id}`);
  if (isBlocked({ mal_id: work.malId, title: work.title, ...d, section: type })) return null;
  if (!d) {
    return (
      <button onClick={() => go(type, work.malId)} className="slip mt-8 !flex h-14 items-center justify-between gap-3 px-4">
        <span className="text-sm font-black text-primary truncate" dir="auto">{work.title}</span>
        <ArrowLeft size={16} className="text-white/50" />
      </button>
    );
  }

  const isAnime = type === 'anime';
  const cover = d.images?.jpg?.large_image_url || d.images?.jpg?.image_url;
  const start = fmtDate(isAnime ? d.aired?.from : d.published?.from, lang);
  const end = fmtDate(isAnime ? d.aired?.to : d.published?.to, lang);
  const maker = isAnime ? (d.studios || []).map(s => s.name).join('، ') : (d.authors || []).map(s => s.name.replace(/,\s*/, ' ')).join('، ');
  const count = isAnime ? d.episodes : d.chapters;
  const pick = (names) => rels.filter(e => names.includes(e.relation));
  const prequels = pick(['Prequel']);
  const sequels = pick(['Sequel']);
  const parent = pick(['Parent story', 'Alternative version', 'Adaptation']);
  const syn = (ar || d.synopsis || '').replace(/\[Written by MAL Rewrite\]/g, '').trim();

  const facts = [
    [Calendar, t('newsWorkCard.fact.startedOn'), start ? `${start}${d.season && d.year && isAnime ? ` (${seasonLabel(d.season, t)} ${d.year})` : ''}` : null],
    [Calendar, t('newsWorkCard.fact.endedOn'), end],
    [isAnime ? Building2 : User, isAnime ? t('newsWorkCard.fact.studio') : t('newsWorkCard.fact.author'), maker],
    [Layers, isAnime ? t('newsWorkCard.fact.episodeCount') : t('newsWorkCard.fact.chapterCount'), count ? String(count) : null],
    [BookOpen, t('newsWorkCard.fact.status'), statusLabel(d.status, t), isNotStarted(d)],
  ].filter(f => f[2]);

  const RelRow = ({ label, list }) => list.length ? (
    <div className="flex items-start gap-2 text-[12px]">
      <Link2 size={13} className="text-primary mt-0.5 flex-shrink-0" />
      <span className="text-white/60">{label}:</span>
      <span className="flex flex-wrap gap-x-2 gap-y-1">
        {list.slice(0, 4).map(e => (
          <button key={`${e.type}${e.mal_id}`} onClick={() => go(e.type === 'manga' ? 'manga' : 'anime', e.mal_id)} className="text-primary font-bold underline underline-offset-4" dir="auto">{e.name}</button>
        ))}
      </span>
    </div>
  ) : null;

  return (
    <section className="slip mt-8">
      <div className="flex gap-3.5 p-4">
        {cover && <WorkVolume section={type} workId={work.malId} className="w-28 flex-shrink-0 self-start" image={cover} title={d.title} tab={typeLabelAr(d, lang)} score={d.score} soon={isNotStarted(d)} />}
        <div className="min-w-0 flex-1">
          <p className="text-[11.5px] font-bold text-primary mb-0.5">{isAnime ? t('newsWorkCard.aboutAnime') : t('newsWorkCard.aboutManga')}</p>
          <h3 className="text-[17px] font-black text-foreground leading-snug" dir="auto">{getDisplayTitle(d)}</h3>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {(d.genres || []).slice(0, 5).map(g => <span key={g.mal_id} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/[0.07] text-white/70">{g.name}</span>)}
          </div>
        </div>
      </div>

      {(prequels.length > 0 || parent.length > 0 || sequels.length > 0) && (
        <div className="px-4 pb-3 space-y-1.5">
          <RelRow label={prequels.length ? t('newsWorkCard.relation.prequelOf') : t('newsWorkCard.relation.relatedTo')} list={prequels.length ? prequels : parent} />
          <RelRow label={t('newsWorkCard.relation.followedBySequel')} list={sequels} />
        </div>
      )}

      {facts.length > 0 && (
        <dl className="px-4 pb-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
          {facts.map(([Icon, k, v, soon]) => (
            <div key={k} className={`flex items-start gap-2 ${String(v).length > 28 ? 'col-span-2' : ''}`}>
              <Icon size={13} className="text-white/40 mt-0.5 flex-shrink-0" />
              <div className="min-w-0"><dt className="text-[10px] text-white/40">{k}</dt><dd className={`text-[12px] font-bold ${soon ? 'soon-text' : 'text-white/90'}`} dir="auto">{v}</dd></div>
            </div>
          ))}
        </dl>
      )}

      {syn && (
        <div className="px-4 pb-4">
          <p className="text-[10px] font-bold text-white/40 mb-1">{t('newsWorkCard.story')}</p>
          <p className="text-[12.5px] leading-[1.9] text-white/75 line-clamp-6" dir="auto">{syn}</p>
        </div>
      )}

      <button onClick={() => go(type, work.malId)} className="w-full h-12 flex items-center justify-center gap-2 border-t border-white/[0.06] text-[13px] font-black text-primary active:bg-white/[0.03]">
        {t('newsWorkCard.openWorkPage')} <ArrowLeft size={15} />
      </button>
    </section>
  );
}
