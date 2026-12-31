import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Clapperboard, Info, Pause, Play, Plus, Star } from 'lucide-react';
import Cover from '@/components/media/Cover';
import TrailerModal from '@/components/TrailerModal';
import { useLang } from '@/lib/i18n';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { typeLabelAr } from '@/lib/workKind';
import { releasedEpisodeCount } from '@/lib/episodeCount';
import { cachedSynopsisAr, getSynopsisAr } from '@/lib/synopsisAr';
import { libraryKey, useLibraryIndex } from '@/lib/libraryMarks';
import { libraryLabel } from '@/components/media/LibraryMark';
import { openQuickActions } from '@/lib/quickActions';
import { prefetchDetail } from '@/lib/prefetch';
import { isNotStarted } from '@/lib/smartStatus';
import { nextAiring } from '@/lib/featured';
import './featured-shelf.css';

const SEASON_KEY = { winter: 'season.winter', spring: 'season.spring', summer: 'season.summer', fall: 'season.fall' };

function facts(it, t, lang) {
  const season = SEASON_KEY[String(it.season || '').toLowerCase()];
  const total = Number(it.episodes) || 0;
  const released = releasedEpisodeCount(it);
  const episodes = released && total && released < total
    ? t('home.episodesOfTotal', { released, total })
    : total ? t('home.episodesCount', { n: total }) : '';
  return [
    it.type || it.format ? typeLabelAr(it, lang) : '',
    [season ? t(season) : '', it.year].filter(Boolean).join(' '),
    episodes,
    it.studios?.[0]?.name || '',
  ].filter(Boolean);
}

/**
 * The featured works, standing on a shelf: every book shows its spine and the
 * chosen one is pulled out to face the reader. The band under the open cover
 * fills up until the next book takes its place.
 */
export default function FeaturedShelf({ items }) {
  const navigate = useNavigate();
  const { t, lang, dir } = useLang();
  const library = useLibraryIndex();
  const [idx, setIdx] = useState(0);
  const [stopped, setStopped] = useState(() => (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.classList.contains('reduce-motion')
  ));
  const [held, setHeld] = useState(false);
  const [visible, setVisible] = useState(true);
  const [trailer, setTrailer] = useState(null);
  const [arabic, setArabic] = useState({});
  const ref = useRef(null);
  const artRef = useRef(null);
  const touch = useRef(null);

  const count = items.length;
  const current = Math.min(idx, Math.max(0, count - 1));
  const it = items[current];
  const running = !stopped && !held && visible && !trailer && count > 1;

  const go = useCallback((step) => setIdx((i) => (i + step + count) % count), [count]);

  // Off screen or in a background tab the shelf stands still.
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let seen = true;
    const update = () => setVisible(seen && document.visibilityState === 'visible');
    const io = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; update(); }, { threshold: 0.3 });
    io.observe(el);
    document.addEventListener('visibilitychange', update);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, [count > 0]);

  // The open cover is the largest thing on screen; the rows below wait for it.
  useLayoutEffect(() => { artRef.current?.setAttribute('fetchpriority', 'high'); }, [it?.mal_id]);

  const id = it?.mal_id;
  useEffect(() => {
    if (!id || lang !== 'ar' || arabic[id]) return;
    const cached = cachedSynopsisAr('anime', id);
    if (cached) { setArabic((m) => ({ ...m, [id]: cached })); return; }
    getSynopsisAr('anime', id).then((text) => { if (text) setArabic((m) => ({ ...m, [id]: text })); }).catch(() => {});
  }, [id, lang]);

  const line = useMemo(() => (it ? facts(it, t, lang) : []), [it, lang]);

  if (!it) {
    return (
      <section className="fs fs--loading" aria-hidden="true">
        <div className="fs-in">
          <div className="fs-books">
            {Array.from({ length: 7 }, (_, i) => <span key={i} className="fs-book" data-open={i === 0 ? '' : undefined}><span className="shimmer absolute inset-0" /></span>)}
          </div>
          <div className="fs-text">
            <span className="block h-9 w-3/4 rounded shimmer" />
            <span className="mt-4 block h-3 w-1/2 rounded shimmer" />
            <span className="mt-6 block h-12 w-full max-w-sm rounded-xl shimmer" />
          </div>
        </div>
      </section>
    );
  }

  const title = getDisplayTitle(it);
  const backdrop = it.banner_image || getBestImage(it.images);
  const synopsis = arabic[id] || it.synopsis;
  const entry = library.get(libraryKey('anime', id));
  const next = nextAiring(it);
  const path = `/discover/anime/${id}`;
  const open = (state) => navigate(path, state ? { state } : undefined);
  const size = title.length > 60 ? 'fs-title fs-title--long' : title.length > 28 ? 'fs-title fs-title--mid' : 'fs-title';

  const onTouchEnd = (event) => {
    const start = touch.current;
    touch.current = null;
    setHeld(false);
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    // The shelf runs in the reading direction, so the finger pushes the books along it.
    go((dx > 0) === (dir === 'rtl') ? 1 : -1);
  };

  return (
    <section
      ref={ref}
      dir={dir}
      className="fs"
      aria-roledescription={t('home.carousel')}
      aria-label={t('home.carousel')}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }}
      onBlur={() => setHeld(false)}
    >
      <div className="fs-back" aria-hidden="true">
        <img key={backdrop} src={backdrop} alt="" decoding="async" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} data-banner={it.banner_image ? '' : undefined} />
      </div>

      <div className="fs-in">
        <div
          className="fs-books"
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; setHeld(true); }}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => { touch.current = null; setHeld(false); }}
        >
          {items.map((book, i) => {
            const active = i === current;
            const name = getDisplayTitle(book);
            return (
              <button
                key={book.mal_id}
                type="button"
                className="fs-book"
                data-open={active ? '' : undefined}
                data-cover-source={active ? '' : undefined}
                aria-current={active ? 'true' : undefined}
                aria-label={active ? `${t('home.details')}: ${name}` : name}
                onPointerDown={() => { if (active) prefetchDetail('anime', book.mal_id, book); }}
                onClick={() => (active ? open() : setIdx(i))}
              >
                <Cover ref={active ? artRef : undefined} src={getBestImage(book.images)} workId={book.mal_id} title={name} draggable={false} />
                <span className="fs-spine" aria-hidden="true"><span dir="auto">{name}</span></span>
                {active ? (
                  <span className="fs-band">
                    {count > 1 ? (
                      <span
                        key={`${book.mal_id}:${stopped}`}
                        className="fs-band-fill"
                        data-stopped={stopped ? '' : undefined}
                        style={{ animationPlayState: running ? 'running' : 'paused' }}
                        onAnimationEnd={() => go(1)}
                      />
                    ) : null}
                    <span>{t('home.trendingRank', { n: book.trendingRank })}</span>
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="fs-text" key={id}>
          <h2 className={size} dir="auto" onClick={() => open()}>{title}</h2>
          <p className="fs-facts">
            {it.score ? <span data-score className="fs-score" dir="ltr"><Star size={13} fill="currentColor" />{Number(it.score).toFixed(1)}</span> : null}
            {line.map((fact) => <bdi key={fact}>{fact}</bdi>)}
          </p>
          {next ? <p className={isNotStarted(it) ? 'fs-next soon-text' : 'fs-next'}>{t(`home.nextIn.${next.unit}`, { episode: next.episode, n: next.n })}</p> : null}
          {synopsis ? <p className="fs-synopsis" dir="auto">{synopsis}</p> : null}

          <div className="fs-actions">
            <button type="button" className="fs-main" onClick={() => open({ autoTab: 'episodes' })}>
              <Play size={17} fill="currentColor" /> {entry ? t('home.continue') : t('home.startWatching')}
            </button>
            <button type="button" className="fs-side" onClick={() => openQuickActions(it, 'anime')} style={entry ? { '--mark': entry.color } : undefined} data-marked={entry ? '' : undefined}>
              {entry ? <Check size={17} /> : <Plus size={17} />} {entry ? libraryLabel(entry, lang, t) : t('home.addToLibrary')}
            </button>
            {it.trailer?.youtube_id ? (
              <button type="button" className="fs-side fs-icon" aria-label={t('home.trailer')} title={t('home.trailer')} onClick={() => setTrailer({ id: it.trailer.youtube_id, title })}>
                <Clapperboard size={18} />
              </button>
            ) : null}
            <button type="button" className="fs-side fs-icon fs-more" aria-label={t('home.details')} title={t('home.details')} onClick={() => open()}>
              <Info size={18} />
            </button>
            {count > 1 ? (
              <button type="button" className="fs-side fs-icon fs-stop" aria-pressed={stopped} aria-label={t(stopped ? 'home.shelfPlay' : 'home.shelfPause')} title={t(stopped ? 'home.shelfPlay' : 'home.shelfPause')} onClick={() => setStopped((v) => !v)}>
                {stopped ? <Play size={16} /> : <Pause size={16} />}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <TrailerModal open={!!trailer} onClose={() => setTrailer(null)} youtubeId={trailer?.id} title={trailer?.title} />
    </section>
  );
}
