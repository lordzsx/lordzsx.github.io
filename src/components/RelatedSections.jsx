import { useState, useEffect, useRef } from 'react';
import { jikanGet } from '@/lib/jikan';
import HomeRow from '@/components/HomeRow';
import { filterItems } from '@/lib/contentFilter';
import { onlyAllowed } from '@/lib/adultCheck';
import { useLang } from '@/lib/i18n';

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
  // An entry whose details did not load has only a name: ask about its id.
  return onlyAllowed(results, type === 'manga' ? 'manga' : 'anime');
}

export default function RelatedSections({ malId, type, relations, genres }) {
  const { t, dir } = useLang();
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
      r.relation !== 'Alternative version' && r.relation !== 'Side story' &&
      // MAL's own "Character" and "Other" relations mostly link unrelated
      // crossover cameos / same-studio promos, not an actually-connected
      // work -- keeping them here is what made this row show works with
      // no real connection to the one being viewed.
      r.relation !== 'Character' && r.relation !== 'Other'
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
      const unique = primary.filter(e => {
        if (!e || seen.has(String(e.mal_id))) return false;
        seen.add(String(e.mal_id));
        return true;
      });
      // MAL recommendations are names only, so their age rating is looked up.
      const deduped = await onlyAllowed(unique.slice(0, TARGET * 3), type === 'manga' ? 'manga' : 'anime');
      if (prevMalId.current !== currentMalId) return;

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

  return (
    <div className="space-y-1" dir={dir}>
      {/* Other Seasons — same card everywhere (library badge, quick actions) */}
      {(loadingSeasons || rawSeasons.length > 0) && (
        <HomeRow
          title={t('relatedSections.otherSeasons')}
          items={enrichedSeasons}
          section={type}
          loading={loadingSeasons}
        />
      )}

      {/* Related */}
      {(loadingRelated || rawRelated.length > 0) && (
        <HomeRow
          title={t('relatedSections.related')}
          items={enrichedRelated}
          section={type}
          loading={loadingRelated}
        />
      )}

      {/* You May Also Like — always shown */}
      <HomeRow
        title={t('relatedSections.youMayAlsoLike')}
        items={recommendations}
        section={type}
        loading={loadingRec}
      />
    </div>
  );
}