import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Share2, Newspaper, Loader2 } from 'lucide-react';
import NewsWorkCard from '@/components/NewsWorkCard';
import { isBlockedStorageItem } from '@/lib/contentFilter';
import { articleKey, timeAgo, CAT_COLOR, NEWS_CACHE_KEY } from './News';
import { useLang } from '../lib/i18n';

/** Quick-facts block for news not tied to an anime/manga in the app (games, films, industry…). */
function NewsFacts({ a, paragraphs, color }) {
  const { t } = useLang();
  const points = paragraphs.join(' ').split(/(?<=[.!؟?])\s+/).map(x => x.trim()).filter(x => x.length > 25).slice(0, 4);
  if (points.length < 2) return null;
  return (
    <section className="mt-8 rounded-3xl bg-[#13161b] border border-white/[0.08] p-4">
      <p className="text-[10px] font-bold mb-3" style={{ color }}>{t('newsArticle.highlights')}{a.category ? ` • ${a.category}` : ''}</p>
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
      return found && !isBlockedStorageItem({ title: found.headline, genre: found.summary }) ? found : null;
    } catch { return null; }
  });
  const [state, setState] = useState(a ? 'ok' : 'loading');
  const [imgOk, setImgOk] = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (a) return;
    fetch(`/data/news.json?v=${Date.now()}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        try { sessionStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(j)); } catch { /* full */ }
        const found = (j?.articles || []).find(x => articleKey(x) === key);
        const visible = found && !isBlockedStorageItem({ title: found.headline, genre: found.summary }) ? found : null;
        setA(visible);
        setState(visible ? 'ok' : 'missing');
      })
      .catch(() => setState('missing'));
  }, [key]);  

  const share = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: a?.headline, url }); else await navigator.clipboard.writeText(url); } catch { /* cancelled */ }
  };

  const color = CAT_COLOR[a?.category] || '#8B5CF6';
  const paragraphs = String(a?.summary || '').split(/\n+/).map(p => p.trim()).filter(Boolean);

  return (
    <div className="min-h-dvh pb-28 bg-black" dir={dir}>
      <div className="sticky top-0 z-30 flex items-center justify-between px-3 h-14 bg-black/90 backdrop-blur" style={{ paddingTop: 'var(--safe-top)' }}>
        <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/news'))} aria-label={t('newsArticle.back')} className="w-10 h-10 flex items-center justify-center text-white"><ArrowRight size={22} /></button>
        <span className="flex items-center gap-2 text-white font-black"><Newspaper size={16} className="text-primary" /> {t('newsArticle.news')}</span>
        <button onClick={share} aria-label={t('newsArticle.share')} className="w-10 h-10 flex items-center justify-center text-white/80"><Share2 size={19} /></button>
      </div>

      {state === 'loading' && <div className="flex justify-center py-24"><Loader2 className="animate-spin text-white/40" /></div>}
      {state === 'missing' && (
        <div className="text-center py-24 px-6">
          <p className="text-white/70 text-sm">{t('newsArticle.noLongerAvailable')}</p>
          <button onClick={() => navigate('/news')} className="mt-4 px-4 h-10 rounded-xl bg-white/10 text-white text-xs font-bold">{t('newsArticle.allNews')}</button>
        </div>
      )}

      {state === 'ok' && a && (
        <article className="max-w-2xl mx-auto px-5">
          <h1 className="text-center text-[18px] font-bold text-white leading-[1.7] mt-4" dir="auto">{a.headline}</h1>

          <div className="flex items-center gap-3 mt-6">
            <span className="w-12 h-12 rounded-full flex items-center justify-center text-white font-black text-lg flex-shrink-0" style={{ background: `${color}33`, color }}>
              {(a.source_name || 'M').charAt(0)}
            </span>
            <span className="min-w-0">
              <span className="block text-white font-bold text-sm truncate">{a.source_name || 'My Zord'}</span>
              <span className="block text-white/45 text-xs">{timeAgo(a.published_at, t, lang)}{a.category ? ` • ${a.category}` : ''}</span>
            </span>
          </div>

          {a.image_url && imgOk && (
            <div className="w-full rounded-2xl mt-6 bg-black/20 overflow-hidden" style={{ aspectRatio: '16/9' }}>
              <img decoding="async" src={a.image_url} alt="" referrerPolicy="no-referrer" onError={() => setImgOk(false)} className="w-full h-full object-contain" />
            </div>
          )}

          <div className="mt-6 space-y-4">
            {paragraphs.map((p, i) => <p key={i} className="text-[13.5px] leading-[1.95] text-white/85 text-justify" dir="auto">{p}</p>)}
          </div>

          {a.work?.malId && <NewsWorkCard work={a.work} />}
          {!a.work?.malId && <NewsFacts a={a} paragraphs={paragraphs} color={color} />}
          {a.source_url && (
            <p className="mt-8 text-sm text-white/60">{t('newsArticle.source')} <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline underline-offset-4">{a.source_name || t('newsArticle.articleLink')}</a></p>
          )}
        </article>
      )}
    </div>
  );
}
