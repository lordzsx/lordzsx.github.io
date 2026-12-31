import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, ExternalLink, Gamepad2, Globe, Maximize2, Share2, X } from 'lucide-react';
import NewsWorkCard from '@/components/NewsWorkCard';
import LoadFailed from '@/components/media/LoadFailed';
import NewsPicture, { usePicture } from '@/components/news/NewsPicture';
import { NewsRow, NewsTopic, TrailerButton, workPath } from '@/components/news/NewsCard';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { getNewsOfficialUrl } from '@/lib/trailer';
import { articleKey } from '@/lib/whatsappFormat';
import { newsAgo, newsDate, newsHeadline, newsSummary, relatedNews } from '@/lib/news';
import { markNewsRead, useNews } from '@/lib/newsFeed';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

/** The picture alone on the screen. A tap enlarges it, another returns it. */
function Viewer({ src, onClose }) {
  const { t } = useLang();
  const [zoom, setZoom] = useState(false);
  useBodyScrollLock(true);
  useBackClose(true, onClose);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div data-zord-overlay role="dialog" aria-modal="true" aria-label={t('newsArticle.picture')} className="news-viewer" data-zoom={zoom || undefined}>
      <img src={src} alt="" referrerPolicy="no-referrer" onClick={() => setZoom((z) => !z)} />
      <button type="button" autoFocus onClick={onClose} aria-label={t('newsArticle.closePicture')}
        className="fixed end-3 grid h-12 w-12 place-items-center rounded-full bg-black/70 text-white" style={{ top: 'calc(var(--safe-top) + 10px)' }}><X size={22} /></button>
    </div>, document.body);
}

function Story({ article: a, all }) {
  const { t, lang } = useLang();
  const picture = usePicture(a);
  const [viewing, setViewing] = useState(false);
  const official = getNewsOfficialUrl(a);
  const game = a.category === 'ألعاب';
  const paragraphs = newsSummary(a, lang).split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const related = relatedNews(all, a);

  return (
    <article className="mx-auto max-w-3xl px-4 pb-10 sm:px-6">
      <div className="relative mt-3">
        <NewsPicture as="button" type="button" article={a} picture={picture} frame={picture.ratio} eager className="news-hero"
          onClick={() => setViewing(true)} aria-label={t('newsArticle.enlarge')} />
      </div>
      <button type="button" onClick={() => setViewing(true)} className="mt-1 flex min-h-10 items-center gap-1.5 text-[12.5px] font-bold text-muted-foreground"><Maximize2 size={14} />{t('newsArticle.enlarge')}</button>

      <div className="mt-2"><NewsTopic article={a} /></div>
      <h1 className="mt-2 text-[23px] font-black leading-[1.55] text-foreground lg:text-[32px]" dir="auto">{newsHeadline(a, lang)}</h1>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        <span className="font-bold text-foreground/75" dir="ltr">{a.source_name}</span>
        <time dateTime={a.published_at}>{newsDate(a.published_at, lang, true)}</time>
        <span>{newsAgo(a.published_at, lang)}</span>
      </p>

      <div className="mt-5 space-y-4">
        {paragraphs.map((p, i) => <p key={i} className="text-[16px] leading-[2] text-foreground/90" dir="auto">{p}</p>)}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <TrailerButton article={a} main />
        <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="news-act" data-main={!a.trailer?.id || undefined}><ExternalLink size={15} />{t('newsArticle.readSource')}</a>
        {official && <a href={official} target="_blank" rel="noopener noreferrer" className="news-act">{game ? <Gamepad2 size={15} /> : <Globe size={15} />}{t(game ? 'newsArticle.officialGame' : 'newsArticle.official')}</a>}
        {a.work?.malId && <Link to={workPath(a.work)} className="news-act"><BookOpen size={15} />{t('news.workPage')}</Link>}
      </div>

      {a.work?.malId && <NewsWorkCard key={`${a.work.type}:${a.work.malId}`} work={a.work} />}

      {related.length > 0 && (
        <section className="mt-9">
          <h2 className="section-title mb-1">{t('newsArticle.related')}</h2>
          <div className="divide-y divide-border">{related.map((r) => <NewsRow key={r.source_url} article={r} />)}</div>
        </section>
      )}
      {viewing && <Viewer src={a.image_url} onClose={() => setViewing(false)} />}
    </article>
  );
}

/** One news story at its own address, the page every news alert opens. */
export default function NewsArticle() {
  const { key } = useParams();
  const navigate = useNavigate();
  const { t, dir, lang } = useLang();
  const { articles, loading, failed, reload } = useNews();
  const article = articles.find((a) => articleKey(a) === key);

  useEffect(() => { window.scrollTo(0, 0); }, [key]);
  useEffect(() => {
    if (!article) return;
    markNewsRead(key);
    document.title = `${newsHeadline(article, lang)} | My Zord`;
  }, [article, key, lang]);
  // An alert can be newer than the news saved on this device.
  const [checked, setChecked] = useState('');
  useEffect(() => {
    if (!article && checked !== key) reload().then(() => setChecked(key));
  }, [article, checked, key, reload]);

  const share = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: newsHeadline(article, lang), url }); else await navigator.clipboard.writeText(url); } catch { /* cancelled */ }
  };
  // Opened from an alert there is no page behind this one.
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/news', { replace: true }));
  const waiting = !article && (loading || checked !== key);

  return (
    <div className="min-h-dvh bg-background pb-24" dir={dir}>
      <div className="sticky top-0 z-30 border-b lg:top-[var(--header-offset)] lg:border-0 lg:bg-transparent lg:pointer-events-none border-border/60 bg-background/95" style={{ paddingTop: 'var(--safe-top)' }}>
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-2 sm:px-4">
          <button type="button" onClick={back} aria-label={t('newsArticle.back')} className="grid h-11 w-11 place-items-center text-foreground lg:invisible"><ArrowRight size={22} /></button>
          <Link to="/news" className="flex min-h-11 items-center px-3 text-[15px] font-black text-foreground lg:hidden">{t('newsArticle.news')}</Link>
          <button type="button" onClick={share} disabled={!article} aria-label={t('newsArticle.share')} className="grid h-11 w-11 place-items-center text-foreground/80 disabled:opacity-30 lg:pointer-events-auto lg:rounded-xl lg:border lg:border-border lg:bg-background/90"><Share2 size={19} /></button>
        </div>
      </div>
      {article && <Story key={key} article={article} all={articles} />}
      {waiting && (
        <div role="status" aria-busy="true" className="mx-auto max-w-3xl px-4 pt-3 sm:px-6">
          <span className="block aspect-video rounded-xl shimmer" />
          <span className="mt-6 block h-7 w-11/12 rounded-md shimmer" /><span className="mt-3 block h-7 w-2/3 rounded-md shimmer" /><span className="mt-6 block h-4 w-full rounded shimmer" />
        </div>
      )}
      {!article && !waiting && failed && <LoadFailed id={`news:${key}`} message={t('list.loadFailed')} onRetry={reload} onBack={() => navigate('/news')} backLabel={t('newsArticle.allNews')} />}
      {!article && !waiting && !failed && (
        <div className="px-6 py-24 text-center">
          <p className="text-sm text-muted-foreground">{t('newsArticle.noLongerAvailable')}</p>
          <button type="button" onClick={() => navigate('/news')} className="mt-4 min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground">{t('newsArticle.allNews')}</button>
        </div>
      )}
    </div>
  );
}
