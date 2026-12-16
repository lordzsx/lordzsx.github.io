import { useState, useEffect, useRef } from 'react';
import { jikanGet } from '@/lib/jikan';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import LibraryContextMenu from './LibraryContextMenu';
import { filterItems } from '@/lib/contentFilter';

const TARGET = 8;

// Throttled Jikan fetcher: max 2 req/sec to avoid 429
const queue = [];
let running = false;
function jikanFetch(url) {
  return new Promise((resolve, reject) => {
    queue.push({ url, resolve, reject });
    if (!running) processQueue();
  });
}
function processQueue() {
  if (queue.length === 0) { running = false; return; }
  running = true;
  const { url, resolve, reject } = queue.shift();
  fetch(url)
    .then(r => r.json())
    .then(resolve)
    .catch(reject)
    .finally(() => setTimeout(processQueue, 550));
}

// Fetch cover images for a list of {mal_id, title} entries
async function enrichWithImages(entries, type) {
  const results = [];
  for (const entry of entries) {
    try {
      const json = await jikanGet(`/${entry.type === 'manga' ? 'manga' : 'anime'}/${entry.mal_id}`);
      results.push({ ...entry, ...json.data });
    } catch {
      results.push(entry);
    }
  }
  return filterItems(results);
}

function ContentCard({ item, type, onClick }) {
  const img = item.images?.jpg?.large_image_url || item.images?.jpg?.image_url || item.image_url;
  return (
    <LibraryContextMenu
      malId={item.mal_id}
      title={item.title || item.name}
      imageUrl={img}
      score={item.score}
      section={type === 'manga' ? 'manga' : 'anime'}
    >
      <motion.div
        whileTap={{ scale: 0.95 }}
        onClick={onClick}
        className="flex-shrink-0 w-32 cursor-pointer"
      >
        <div className="aspect-[3/4] rounded-xl overflow-hidden bg-[#1c1c1c] relative mb-2">
          {img ? (
            <img decoding="async" src={img} alt={item.title || item.name} className="w-full h-full object-cover" loading="lazy" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-[#1a1a1a]">
              <Loader2 size={14} className="text-white/20 animate-spin" />
            </div>
          )}
          {item.type && (
            <div className="absolute top-1.5 right-1.5 bg-black/75 rounded px-1.5 py-0.5">
              <span className="text-[8px] font-bold text-white/80">{item.type}</span>
            </div>
          )}
          {item.score && (
            <div className="absolute bottom-1.5 left-1.5 bg-black/75 rounded px-1.5 py-0.5">
              <span className="text-[8px] font-bold text-yellow-400">★ {item.score}</span>
            </div>
          )}
        </div>
        <p className="text-[10px] font-bold text-white/70 line-clamp-2 leading-tight text-right px-0.5">
          {item.title || item.name}
        </p>
      </motion.div>
    </LibraryContextMenu>
  );
}

function Row({ title, items, type, onNavigate, loading }) {
  if (loading) return (
    <div>
      <p className="text-sm font-bold text-foreground mb-3">| {title}</p>
      <div className="flex gap-3 overflow-x-hidden">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="flex-shrink-0 w-32">
            <div className="aspect-[3/4] rounded-xl bg-[#1c1c1c] animate-pulse" />
            <div className="h-2.5 bg-[#1c1c1c] rounded mt-2 animate-pulse w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
  if (!items || items.length === 0) return null;
  return (
    <div>
      <p className="text-sm font-bold text-foreground mb-3">| {title}</p>
      <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        {items.map((entry, i) => (
          <ContentCard
            key={`${entry.mal_id}-${i}`}
            item={entry}
            type={type}
            onClick={() => onNavigate(entry.mal_id)}
          />
        ))}
      </div>
    </div>
  );
}

export default function RelatedSections({ malId, type, relations, genres }) {
  const navigate = useNavigate();
  const [recommendations, setRecommendations] = useState([]);
  const [loadingRec, setLoadingRec] = useState(true);
  const [enrichedSeasons, setEnrichedSeasons] = useState([]);
  const [enrichedRelated, setEnrichedRelated] = useState([]);
  const [loadingSeasons, setLoadingSeasons] = useState(false);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const prevMalId = useRef(null);

  // Raw relation entries (no images yet)
  const rawSeasons = (relations || [])
    .filter(r =>
      r.relation === 'Sequel' || r.relation === 'Prequel' ||
      r.relation === 'Alternative version' || r.relation === 'Side story'
    )
    .flatMap(r => r.entry || [])
    .filter(e => e.type === (type === 'manga' ? 'manga' : 'anime'))
    .slice(0, 10);

  const rawRelated = (relations || [])
    .filter(r =>
      r.relation !== 'Sequel' && r.relation !== 'Prequel' &&
      r.relation !== 'Alternative version' && r.relation !== 'Side story'
    )
    .flatMap(r => (r.entry || []).map(e => ({ ...e, relation: r.relation })))
    .filter(e => e.type === (type === 'manga' ? 'manga' : 'anime'))
    .slice(0, 10);

  // Enrich seasons with images when relations load
  useEffect(() => {
    if (rawSeasons.length === 0) { setEnrichedSeasons([]); return; }
    setLoadingSeasons(true);
    enrichWithImages(rawSeasons, type).then(data => {
      setEnrichedSeasons(data);
      setLoadingSeasons(false);
    });
  }, [relations?.length, type]);

  // Enrich related with images when relations load
  useEffect(() => {
    if (rawRelated.length === 0) { setEnrichedRelated([]); return; }
    setLoadingRelated(true);
    enrichWithImages(rawRelated, type).then(data => {
      setEnrichedRelated(data);
      setLoadingRelated(false);
    });
  }, [relations?.length, type]);

  // Recommendations with fallback
  useEffect(() => {
    if (!malId) return;
    setLoadingRec(true);
    setRecommendations([]);
    prevMalId.current = malId;

    const currentMalId = malId;

    const primaryFetch = jikanGet(`/${type}/${malId}/recommendations`)
      .then(json => (json.data || []).map(r => r.entry))
      .catch(() => []);

    primaryFetch.then(async (primary) => {
      if (prevMalId.current !== currentMalId) return;

      const seen = new Set([String(malId)]);
      const deduped = primary.filter(e => {
        if (seen.has(String(e.mal_id))) return false;
        seen.add(String(e.mal_id));
        return true;
      });

      if (deduped.length >= TARGET) {
        setRecommendations(deduped.slice(0, TARGET));
        setLoadingRec(false);
        return;
      }

      // Fallback: genre-based
      const genreIds = (genres || []).map(g => g.mal_id).slice(0, 2);
      let fallback = [];
      if (genreIds.length > 0) {
        try {
          const res = await fetch(`https://api.jikan.moe/v4/${type}?genres=${genreIds.join(',')}&order_by=members&sort=desc&limit=25`);
          const json = await res.json();
          fallback = (json.data || []).filter(e => {
            if (seen.has(String(e.mal_id))) return false;
            seen.add(String(e.mal_id));
            return true;
          });
        } catch {}
      }

      // Fallback: top-rated
      if (deduped.length + fallback.length < TARGET) {
        try {
          const res = await fetch(`https://api.jikan.moe/v4/top/${type}?limit=25`);
          const json = await res.json();
          const extra = (json.data || []).filter(e => {
            if (seen.has(String(e.mal_id))) return false;
            seen.add(String(e.mal_id));
            return true;
          });
          fallback = [...fallback, ...extra];
        } catch {}
      }

      if (prevMalId.current !== currentMalId) return;
      setRecommendations(filterItems([...deduped, ...fallback]).slice(0, TARGET));
      setLoadingRec(false);
    });
  }, [malId, type]);

  const goTo = (id) => navigate(`/discover/${type}/${id}`);

  return (
    <div className="space-y-7 pb-4" dir="rtl">
      {/* Other Seasons */}
      {(loadingSeasons || rawSeasons.length > 0) && (
        <Row
          title="المواسم الأخرى"
          items={enrichedSeasons}
          type={type}
          onNavigate={goTo}
          loading={loadingSeasons}
        />
      )}

      {/* Related */}
      {(loadingRelated || rawRelated.length > 0) && (
        <Row
          title="متعلق"
          items={enrichedRelated}
          type={type}
          onNavigate={goTo}
          loading={loadingRelated}
        />
      )}

      {/* You May Also Like — always */}
      <div>
        <p className="text-sm font-bold text-foreground mb-3">| قد يعجبك أيضاً</p>
        {loadingRec ? (
          <div className="flex gap-3 overflow-x-hidden">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex-shrink-0 w-32">
                <div className="aspect-[3/4] rounded-xl bg-[#1c1c1c] animate-pulse" />
                <div className="h-2.5 bg-[#1c1c1c] rounded mt-2 animate-pulse w-3/4" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            {recommendations.map((item, i) => (
              <ContentCard
                key={`rec-${item.mal_id}-${i}`}
                item={item}
                type={type}
                onClick={() => goTo(item.mal_id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}