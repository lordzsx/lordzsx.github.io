import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Loader2, PlayCircle } from 'lucide-react';
import TrailerModal from '@/components/TrailerModal';
import NewsPicture, { usePicture } from './NewsPicture';
import ZordSeam from './ZordSeam';
import { useLang } from '@/lib/i18n';
import { articlePath, topicLabel } from '@/lib/newsAlerts';
import { newsAgo, newsHeadline, newsSummary } from '@/lib/news';
import { getNewsTrailer } from '@/lib/trailer';

export const CAT_COLOR = { 'أنمي': '#8B5CF6', 'مانغا': '#DC143C', 'أفلام': '#F59E0B', 'ألعاب': '#22C55E' };

export const workPath = (work) => `/discover/${work.type === 'manga' ? 'manga' : 'anime'}/${work.malId}`;

/** Plays an article's trailer inside the app. Shown only when one is attached. */
export function TrailerButton({ article, main = false }) {
  const { t, lang } = useLang();
  const [state, setState] = useState({ busy: false, id: null, open: false });
  if (!article.trailer?.id) return null;
  const play = async () => {
    if (state.busy) return;
    if (state.id) { setState({ ...state, open: true }); return; }
    setState({ ...state, busy: true });
    const found = await getNewsTrailer(article);
    setState({ busy: false, id: found?.youtubeId || null, open: !!found?.youtubeId });
  };
  return (
    <>
      <button type="button" className="news-act" data-main={main || undefined} onClick={play}>
        {state.busy ? <Loader2 size={15} className="animate-spin" /> : <PlayCircle size={15} />}{t('news.watchTrailer')}
      </button>
      <TrailerModal open={state.open} onClose={() => setState({ ...state, open: false })} youtubeId={state.id} title={newsHeadline(article, lang)} />
    </>
  );
}

export function NewsTopic({ article }) {
  const { lang } = useLang();
  return <span className="news-topic" style={/** @type {any} */ ({ '--topic': CAT_COLOR[article.category] })}>{topicLabel(article, lang)}</span>;
}

function Byline({ article, className = '' }) {
  const { lang } = useLang();
  return (
    <p className={`flex min-w-0 flex-wrap items-center gap-x-2.5 text-[12px] text-muted-foreground ${className}`}>
      <span className="font-bold text-foreground/70" dir="ltr">{article.source_name}</span>
      <time dateTime={article.published_at}>{newsAgo(article.published_at, lang)}</time>
    </p>
  );
}

/** A story in the grid. A poster stands beside the words, a photo above them. */
export default function NewsCard({ article: a, read = false, lead = false }) {
  const { t, lang } = useLang();
  const picture = usePicture(a);
  const summary = newsSummary(a, lang);
  return (
    <article className={`slip ${lead ? 'news-lead' : 'news-card'}`} data-tall={(!lead && picture.tall) || undefined}>
      <div className={lead ? 'min-w-0' : 'contents'}>
        <NewsPicture article={a} picture={picture} eager={lead} frame={lead ? picture.ratio : undefined} />
        {lead && <ZordSeam />}
      </div>
      <div className={`news-text ${lead ? 'lg:justify-center lg:!p-8' : ''}`}>
        <NewsTopic article={a} />
        <h2 className={`${lead ? 'mt-2 text-[21px] leading-[1.5] lg:text-[28px]' : `mt-1.5 text-[15px] leading-[1.65] ${picture.tall ? 'line-clamp-4' : 'line-clamp-3'}`} font-black ${read ? 'text-foreground/60' : 'text-foreground'}`} dir="auto">
          <Link to={articlePath(a)} className="news-link">{newsHeadline(a, lang)}</Link>
        </h2>
        {summary && <p className={`mt-1.5 text-muted-foreground ${lead ? 'text-[14px] leading-[1.85] line-clamp-4' : 'text-[13px] leading-[1.75] line-clamp-2'}`} dir="auto">{summary}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          <Byline article={a} className="me-auto" />
          <TrailerButton article={a} main={lead} />
          {lead && a.work?.malId && <Link to={workPath(a.work)} className="news-act"><BookOpen size={15} />{t('news.workPage')}</Link>}
        </div>
      </div>
    </article>
  );
}

/** One line: small whole picture, headline, source and time. */
export function NewsRow({ article: a }) {
  const { lang } = useLang();
  const picture = usePicture(a);
  return (
    <article className="news-row">
      <NewsPicture article={a} picture={picture} />
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-bold leading-[1.6] text-foreground line-clamp-2" dir="auto"><Link to={articlePath(a)} className="news-link">{newsHeadline(a, lang)}</Link></h3>
        <Byline article={a} className="mt-1" />
      </div>
    </article>
  );
}
