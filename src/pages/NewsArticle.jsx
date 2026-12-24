import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Share2, Newspaper, Loader2, PlayCircle, ExternalLink, Gamepad2 } from 'lucide-react';
import NewsWorkCard from '@/components/NewsWorkCard';
import TrailerModal from '@/components/TrailerModal';
import ZordSeam from '@/components/news/ZordSeam';
import { getNewsTrailer, getNewsOfficialUrl, isPromoNews } from '@/lib/trailer';
import { newsHeadline, newsSummary, newsCategoryLabel } from '@/lib/news';
import { isBlockedStorageItem } from '@/lib/contentFilter';
import { articleKey, timeAgo, CAT_COLOR, NEWS_CACHE_KEY } from './News';
import { useLang } from '../lib/i18n';
import LoadFailed from '@/components/media/LoadFailed';

/** Quick-facts block for news not tied to an anime/manga in the app (games, films, industry…). */
function NewsFacts({ a, paragraphs, color }) {
  const { t, lang } = useLang();
  const points = paragraphs.join(' ').split(/(?<=[.!؟?])\s+/).map(x => x.trim()).filter(x => x.length > 25).slice(0, 4);
  if (points.length < 2) return null;
  return (
    <section className="mt-8 rounded-3xl bg-[#13161b] border border-white/[0.08] p-4">
      <p className="text-[10px] font-bold mb-3" style={{ color }}>{t('newsArticle.highlights')}{a.category ? ` • ${newsCategoryLabel(a.category, lang)}` : ''}</p>
      <ul className="space-y-2.5">
        {points.map((p, i) => (
          <li key={i} className="flex gap-2.5 text-[12.5px] leading-[1.8] text-white/80" dir="auto">
            <span className="mt-2 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: color }} />{p}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One news article inside the app (title, source, time, image, story, source link). */
export default function NewsArticle() {
  const { key } = useParams();
  const navigate = useNavigate();
  const { t, dir, lang } = useLang();
  const [a, setA] = useState(() => {
    try {
      const found = (JSON.parse(sessionStorage.getItem(NEWS_CACHE_KEY) || 'null')?.articles || []).find(x => articleKey(x) === key);
      return found && !isBlockedStorageItem({ title: `${found.headline} ${found.headline_en || ''}`, genre: `${found.summary} ${found.summary_en || ''}` }) ? found : null;
    } catch { return null; }
  });
  const [state, setState] = useState(a ? 'ok' : 'loading');
  const [retry, setRetry] = useState(0);
  const [imgOk, setImgOk] = useState(true);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailer, setTrailer] = useState(null);
  const [trailerBusy, setTrailerBusy] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (a) return;
    fetch(`/data/news.json?v=${Date.now()}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        try { sessionStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(j)); } catch { /* full */ }
        const found = (j?.articles || []).find(x => articleKey(x) === key);
        const visible = found && !isBlockedStorageItem({ title: `${found.headline} ${found.headline_en || ''}`, genre: `${found.summary} ${found.summary_en || ''}` }) ? found : null;
        setA(visible);
        setState(visible ? 'ok' : 'missing');
      })
      .catch(() => setState('failed'));
  }, [key, retry]);  

  const share = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: newsHeadline(a, lang), url }); else await navigator.clipboard.writeText(url); } catch { /* cancelled */ }
  };

  const color = CAT_COLOR[a?.category] || '#8B5CF6';
  const headline = newsHeadline(a, lang);
  const summary = newsSummary(a, lang);
  const paragraphs = String(summary || '').split(/\n+/).map(p => p.trim()).filter(Boolean);
  const promo = a ? isPromoNews(a) : false;
  const official = a ? getNewsOfficialUrl(a) : '';

  const playTrailer = async () => {
    if (!a || trailerBusy) return;
    setTrailerBusy(true);
    const found = trailer || await getNewsTrailer(a);
    setTrailerBusy(false);
    if (found?.youtubeId) { setTrailer(found); setTrailerOpen(true); }
  };

  return (
    <div className="min-h-dvh pb-28 bg-black" dir={dir}>
      <div className="sticky top-0 z-30 flex items-center justify-between px-3 h-14 bg-black/95" style={{ paddingTop: 'var(--safe-top)' }}>
        <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/news'))} aria-label={t('newsArticle.back')} className="w-10 h-10 flex items-center justify-center text-white"><ArrowRight size={22} /></button>
        <span className="flex items-center gap-2 text-white font-black"><Newspaper size={16} className="text-primary" /> {t('newsArticle.news')}</span>
        <button onClick={share} aria-label={t('newsArticle.share')} className="w-10 h-10 flex items-center justify-center text-white/80"><Share2 size={19} /></button>
      </div>

      {state === 'loading' && <div role="status" aria-busy="true" className="mx-auto max-w-3xl"><span className="block aspect-video shimmer" /><div className="space-y-3 p-4"><span className="block h-6 w-11/12 rounded-md shimmer" /><span className="block h-6 w-2/3 rounded-md shimmer" /><span className="!mt-6 block h-3 w-full rounded shimmer" /><span className="block h-3 w-[94%] rounded shimmer" /><span className="block h-3 w-4/5 rounded shimmer" /></div></div>}
      {state === 'failed' && <LoadFailed id={`news:${key}`} message={t('list.loadFailed')} onRetry={() => { setState('loading'); setRetry((n) => n + 1); }} onBack={() => navigate('/news')} backLabel={t('newsArticle.allNews')} />}
      {state === 'missing' && (
        <div className="text-center py-24 px-6">
          <p className="text-white/70 text-sm">{t('newsArticle.noLongerAvailable')}</p>
          <button onClick={() => navigate('/news')} className="mt-4 px-4 h-10 rounded-xl bg-white/10 text-white text-xs font-bold">{t('newsArticle.allNews')}</button>
        </div>
      )}

      {state === 'ok' && a && (
        <article className="max-w-2xl mx-auto px-5">
          <h1 className="text-center text-[18px] font-bold text-white leading-[1.7] mt-4" dir="auto">{headline}</h1>

          <div className="flex items-center gap-3 mt-6">
            <span className="w-12 h-12 rounded-full flex items-center justify-center text-white font-black text-lg flex-shrink-0" style={{ background: `${color}33`, color }}>
              {(a.source_name || 'M').charAt(0)}
            </span>
            <span className="min-w-0">
              <span className="block text-white font-bold text-sm truncate">{a.source_name || 'My Zord'}</span>
              <span className="block text-white/45 text-xs">{timeAgo(a.published_at, t, lang)}{a.category ? ` • ${newsCategoryLabel(a.category, lang)}` : ''}</span>
            </span>
          </div>

          {a.image_url && imgOk && (
            <div className="relative w-full rounded-2xl mt-6 bg-card overflow-hidden" style={{ aspectRatio: '16/9' }}>
              <img decoding="async" src={a.image_url} alt="" referrerPolicy="no-referrer" onError={() => setImgOk(false)} className="w-full h-full object-contain" />
              <ZordSeam />
            </div>
          )}

          <div className="mt-6 space-y-4">
            {paragraphs.map((p, i) => <p key={i} className="text-[13.5px] leading-[1.95] text-white/85 text-justify" dir="auto">{p}</p>)}
          </div>

          {promo && (
            <button type="button" onClick={playTrailer}
              className="group mt-6 flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-[#13161b] p-3 text-start transition-colors hover:border-primary/35">
              <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                {trailerBusy ? <Loader2 size={19} className="animate-spin" /> : <PlayCircle size={21} fill="rgba(220,20,60,0.2)" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-black text-white">{lang === 'en' ? 'Watch the trailer inside the app' : 'شاهد العرض الدعائي داخل التطبيق'}</span>
                <span className="mt-0.5 block text-[10.5px] text-white/40">{lang === 'en' ? 'No redirect · YouTube player embedded' : 'بدون مغادرة التطبيق · مشغّل يوتيوب مدمج'}</span>
              </span>
              <PlayCircle size={17} className="flex-shrink-0 text-white/30 group-hover:text-primary" />
            </button>
          )}

          {official && (
            <a href={official} target="_blank" rel="noopener noreferrer"
              className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-[12px] font-black text-emerald-300">
              <span className="flex items-center gap-2">
                {a?.category === 'ألعاب' || a?.category === 'games' ? <Gamepad2 size={15} /> : <ExternalLink size={15} />}
                {a?.category === 'ألعاب' || a?.category === 'games'
                  ? (lang === 'en' ? 'Official game page' : 'الصفحة الرسمية للعبة')
                  : (lang === 'en' ? 'Official website' : 'الموقع الرسمي')}
              </span>
              <ExternalLink size={13} className="opacity-50" />
            </a>
          )}

          {a.work?.malId && <NewsWorkCard work={a.work} />}
          {!a.work?.malId && <NewsFacts a={a} paragraphs={paragraphs} color={color} />}
          {a.source_url && (
            <p className="mt-8 text-sm text-white/60">{t('newsArticle.source')} <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline underline-offset-4">{a.source_name || t('newsArticle.articleLink')}</a></p>
          )}
          <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)} youtubeId={trailer?.youtubeId} title={headline} />
        </article>
      )}
    </div>
  );
}
