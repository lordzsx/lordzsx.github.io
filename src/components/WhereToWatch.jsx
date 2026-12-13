import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Tv, Compass } from 'lucide-react';
import { otherSourcesFor } from '../lib/sources';
import SourceBrowser from './SourceBrowser';

// Official streaming / reading platforms for a work (from AniList, by MAL id)
// plus the public sites, opened for this exact work inside SourceBrowser.
const cache = new Map();

export default function WhereToWatch({ malId, isAnime, title = '' }) {
  const key = `${isAnime ? 'a' : 'm'}${malId}`;
  const [links, setLinks] = useState(() => cache.get(key) || null);
  const [sheet, setSheet] = useState(null); // { key, list }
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
  return (
    <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold text-red-400 mb-3">
        <Tv size={13} /> {isAnime ? 'أين تشاهده رسمياً' : 'أين تقرأه رسمياً'}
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
                ? <img src={l.icon} alt="" className="w-4 h-4 rounded" style={{ background: l.color || 'transparent' }} />
                : <Tv size={14} className="text-white/40" />}
              {l.site}{l.language ? <span className="text-white/40 font-medium">({l.language})</span> : null}
              <ExternalLink size={12} className="text-white/40" />
            </a>
          ))}
        </div>
      )}

      {others.length > 0 && (
        <div className="pt-3 mt-3 border-t border-white/[0.07]">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-white/70 mb-2">
            <Compass size={12} /> مواقع أخرى
            <span className="text-[9.5px] font-medium text-white/35">تُفتح داخل التطبيق لهذا العمل تحديداً</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {others.map(s => (
              <button key={s.key} onClick={() => setSheet({ key: s.key, list: others })}
                className="h-7 px-2.5 rounded-full text-[10.5px] font-bold border border-white/10 bg-white/[0.04] text-white/75 hover:border-primary/50 hover:text-primary active:scale-95 transition-all">
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {sheet && (
        <SourceBrowser
          open
          sources={sheet.list}
          initialKey={sheet.key}
          title={title}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
