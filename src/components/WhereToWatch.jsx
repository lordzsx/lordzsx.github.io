import { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { ExternalLink, Tv, Sparkles, Play, BookOpen } from 'lucide-react';
import { otherSourcesFor } from '../lib/sources';
import OverlayBoundary, { OverlayLoading } from './OverlayBoundary';
import { useBackClose } from '@/hooks/useBackClose';
const SmartSource = lazy(() => import('./SmartSource'));

// Official streaming / reading platforms for a work (from AniList, by MAL id)
// plus one automatic button that picks the best public source for the exact
// chapter or episode and opens only its player/reader inside My Zord.
const cache = new Map();

export default function WhereToWatch({ malId, isAnime, title = '', target = null, imageUrl = '', episodeDuration = 0, preferLang = 'ar', onComplete }) {
  const key = `${isAnime ? 'a' : 'm'}${malId}`;
  const [links, setLinks] = useState(() => cache.get(key) || null);
  const [smartOpen, setSmartOpen] = useState(false);
  useBackClose(smartOpen, () => setSmartOpen(false));
  const others = useMemo(() => otherSourcesFor(isAnime ? 'anime' : 'manga'), [isAnime]);

  useEffect(() => {
    if (!malId || cache.has(key)) return;
    let alive = true;
    const query = `{ Media(idMal:${Number(malId)}, type:${isAnime ? 'ANIME' : 'MANGA'}){ externalLinks{ id url site type language icon color } } }`;
    fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query }),
    })
      .then(r => r.json())
      .then(j => {
        const list = (j?.data?.Media?.externalLinks || []).filter(l => l.type === 'STREAMING' && /^https?:\/\//i.test(l.url || ''));
        cache.set(key, list);
        if (alive) setLinks(list);
      })
      .catch(() => { if (alive) setLinks([]); });
    return () => { alive = false; };
  }, [key, malId, isAnime]);

  if (!links && !others.length) return null;
  const unit = isAnime ? 'الحلقة' : 'الفصل';
  return (
    <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold text-primary mb-3">
        <Tv size={13} /> {isAnime ? 'شاهد الآن' : 'اقرأ الآن'}
      </p>

      {others.length > 0 && (
        <button onClick={() => setSmartOpen(true)}
          className="w-full rounded-xl px-4 py-3 mb-3 flex items-center justify-between gap-3 text-right text-white active:scale-[0.99] transition-transform"
          style={{ background: 'linear-gradient(135deg, rgb(var(--neon-rgb)), rgb(var(--neon-rgb) / 0.75))' }}>
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-black/20 flex items-center justify-center flex-shrink-0">
              {isAnime ? <Play size={16} /> : <BookOpen size={16} />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-black">{isAnime ? 'شاهد الحلقة تلقائياً' : 'اقرأ الفصل تلقائياً'}</span>
              <span className="block text-[10px] text-white/70 mt-0.5">
                {target != null && String(target).trim() !== '' ? `${unit} ${target} • ` : ''}نختار أفضل مصدر متاح
              </span>
            </span>
          </span>
          <Sparkles size={15} className="text-white/80 flex-shrink-0" />
        </button>
      )}

      <p className="flex items-center gap-1.5 text-[10.5px] font-bold text-white/50 mb-2">
        <Tv size={11} /> {isAnime ? 'منصات رسمية' : 'منصات رسمية'}
      </p>
      {links === null ? (
        <div className="flex gap-2">
          <span className="h-9 w-24 rounded-xl bg-white/[0.05] animate-pulse" />
          <span className="h-9 w-20 rounded-xl bg-white/[0.05] animate-pulse" />
        </div>
      ) : links.length === 0 ? (
        <p className="text-xs text-muted-foreground">لا توجد منصات رسمية مسجّلة لهذا العمل بعد.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {links.map(l => (
            <a key={l.id} href={l.url} target="_blank" rel="noreferrer"
              className="flex items-center gap-2 rounded-xl bg-[#1d1d1d] border border-white/10 hover:border-white/25 hover:bg-[#242424] transition-all px-3 py-2 text-xs font-bold text-white">
              {l.icon
                ? <img loading="lazy" decoding="async" src={l.icon} alt="" className="w-4 h-4 rounded" style={{ background: l.color || 'transparent' }} />
                : <Tv size={14} className="text-white/40" />}
              {l.site}{l.language ? <span className="text-white/40 font-medium">({l.language})</span> : null}
              <ExternalLink size={12} className="text-white/40" />
            </a>
          ))}
        </div>
      )}

      {smartOpen && (
        <Suspense fallback={<OverlayLoading onClose={() => setSmartOpen(false)} />}>
          <OverlayBoundary resetKey={`${malId}:${target}`} onClose={() => setSmartOpen(false)}>
            <SmartSource
              open
              auto
              sources={others}
              target={target}
              kind={isAnime ? 'anime' : 'manga'}
              title={title}
              malId={String(malId || '')}
              imageUrl={imageUrl}
              episodeDuration={episodeDuration}
              preferLang={preferLang}
              onComplete={onComplete}
              onClose={() => setSmartOpen(false)}
            />
          </OverlayBoundary>
        </Suspense>
      )}
    </div>
  );
}
