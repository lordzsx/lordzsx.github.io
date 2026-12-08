import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';

// Official streaming / reading platforms for a work (from AniList, by MAL id).
const cache = new Map();

export default function WhereToWatch({ malId, isAnime }) {
  const key = `${isAnime ? 'a' : 'm'}${malId}`;
  const [links, setLinks] = useState(() => cache.get(key) || null);
  const [loading, setLoading] = useState(() => !cache.has(key));
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!malId) return undefined;
    if (cache.has(key) && retry === 0) {
      setLinks(cache.get(key));
      setLoading(false);
      setError(false);
      return undefined;
    }
    setLinks(cache.get(key) || null);
    setLoading(true);
    setError(false);
    let alive = true;
    const query = `{ Media(idMal:${Number(malId)}, type:${isAnime ? 'ANIME' : 'MANGA'}){ externalLinks{ id url site type language icon color } } }`;
    fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query }),
    })
      .then(async response => {
        if (!response.ok) throw new Error(`AniList HTTP ${response.status}`);
        return response.json();
      })
      .then(j => {
        if (j?.errors?.length) throw new Error(j.errors[0]?.message || 'AniList request failed');
        const list = (j?.data?.Media?.externalLinks || []).filter(l => l.type === 'STREAMING' && /^https?:\/\//i.test(l.url || ''));
        cache.set(key, list);
        if (alive) setLinks(list);
      })
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [key, malId, isAnime, retry]);

  const linksView = links?.map(l => (
    <a key={l.id} href={l.url} target="_blank" rel="noreferrer"
      className="flex items-center gap-2 rounded-xl bg-[#1a1a1a] border border-white/10 px-3 py-2 text-xs font-bold text-white">
      {l.icon && <img src={l.icon} alt="" className="w-4 h-4 rounded" style={{ background: l.color || 'transparent' }} />}
      {l.site}{l.language ? <span className="text-white/40">({l.language})</span> : null}
      <ExternalLink size={12} className="text-white/40" />
    </a>
  ));

  return (
    <div>
      <p className="text-xs font-bold text-red-400 mb-3">{isAnime ? 'أين تشاهده رسمياً' : 'أين تقرأه رسمياً'}</p>
      {isAnime && (
        <p className="mb-2 text-[10px] text-muted-foreground">
          روابط السلسلة لا تؤكد توفر الدبلجة أو الترجمة العربية لكل حلقة.
        </p>
      )}
      {loading && !links ? (
        <p className="text-xs text-muted-foreground">جارٍ جلب المنصات المتاحة…</p>
      ) : error && !links?.length ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>تعذّر تحميل المنصات الآن.</span>
          <button onClick={() => setRetry(value => value + 1)} className="font-bold text-primary">إعادة المحاولة</button>
        </div>
      ) : error ? (
        <div>
          <p className="mb-2 text-[10px] text-amber-200/80">تعذّر التحقق من التحديث؛ هذه آخر الروابط المحفوظة.</p>
          <div className="flex flex-wrap gap-2">{linksView}</div>
        </div>
      ) : links?.length === 0 ? (
        <p className="text-xs text-muted-foreground">لا توجد منصات رسمية مسجّلة لهذا العمل بعد.</p>
      ) : links?.length > 0 ? (
        <div className="flex flex-wrap gap-2">{linksView}</div>
      ) : null}
      {loading && links?.length > 0 && <p className="mt-2 text-[10px] text-muted-foreground/60">جارٍ التحقق من آخر تحديث…</p>}
    </div>
  );
}
