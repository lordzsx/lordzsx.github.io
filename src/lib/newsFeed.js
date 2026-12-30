// The news feed, loaded once for every page that shows news.
import { useCallback, useEffect, useState } from 'react';
import { isBlockedStorageItem } from './contentFilter';
import { scoped } from './accountScope';

const CACHE_KEY = 'zord_news_cache';
const READ_KEY = () => scoped('zord_news_read');
const RECHECK_MS = 5 * 60 * 1000;

let feed = null; // { updated, articles }
let loadedAt = 0;

const headlineId = (a) => String(a.headline || '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** Newest first, without hidden subjects, pictureless items or repeats. */
function tidy(data) {
  const seen = new Set();
  const articles = (data?.articles || [])
    .filter((a) => a?.source_url && a.image_url && !isBlockedStorageItem({
      title: `${a.headline} ${a.headline_en || ''}`, genre: `${a.summary} ${a.summary_en || ''}`,
    }))
    .sort((a, b) => (Date.parse(b.published_at) || 0) - (Date.parse(a.published_at) || 0))
    .filter((a) => {
      const id = headlineId(a);
      if (id && seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  return { updated: data?.last_checked || data?.last_updated || null, articles };
}

export async function loadNews() {
  const r = await fetch(`/data/news.json?v=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`news ${r.status}`);
  const data = await r.json();
  feed = tidy(data);
  loadedAt = Date.now();
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* full */ }
  return feed;
}

function savedNews() {
  if (feed) return feed;
  try { feed = tidy(JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null')); } catch { feed = null; }
  if (!feed?.articles.length) feed = null;
  return feed;
}

/** { articles, updated, loading, failed, reload } — cached news shows at once. */
export function useNews() {
  const [data, setData] = useState(savedNews);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try { setData(await loadNews()); return true; } catch { setFailed(true); return false; } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (Date.now() - loadedAt > RECHECK_MS) reload(); }, [reload]);
  return { articles: data?.articles || [], updated: data?.updated || null, ready: !!data, loading, failed, reload };
}

export function readNewsKeys() {
  try { return new Set(JSON.parse(localStorage.getItem(READ_KEY()) || '[]')); } catch { return new Set(); }
}

export function markNewsRead(key) {
  const keys = readNewsKeys();
  if (keys.has(key)) return;
  try { localStorage.setItem(READ_KEY(), JSON.stringify([...keys, key].slice(-800))); } catch { /* full */ }
}
