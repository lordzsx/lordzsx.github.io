// Arabic story summaries: device cache → shared server cache → translate once.
import { appLang } from './i18n';
import { supabase } from '@/api/base44Client';

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;
const key = (type, id) => `synopsis_ar_${type}_${id}`;
const inflight = new Map();

export function cachedSynopsisAr(type, id) {
  if (appLang() === 'en') return null;
  try { return localStorage.getItem(key(type, id)) || null; } catch { return null; }
}

export function getSynopsisAr(type, id) {
  if (appLang() === 'en') return Promise.resolve(null);
  const t = type === 'manga' ? 'manga' : type === 'character' ? 'character' : 'anime';
  const k = key(t, id);
  const hit = cachedSynopsisAr(t, id);
  if (hit) return Promise.resolve(hit);
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => {
    // 1) shared cache (readable by everyone, instant)
    try {
      const r = await fetch(`${URL}/rest/v1/synopsis_ar?media_type=eq.${t}&mal_id=eq.${Number(id) || 0}&select=text_ar`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
      const rows = r.ok ? await r.json() : [];
      if (rows?.[0]?.text_ar) { try { localStorage.setItem(k, rows[0].text_ar); } catch { /* full */ } return rows[0].text_ar; }
    } catch { /* fall through */ }
    // 2) ask the server to translate it once for everyone
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const r = await fetch(`${URL}/functions/v1/translate-synopsis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ type: t, malId: Number(id) }),
    });
    if (!r.ok) return null;
    const { text } = await r.json();
    if (text) { try { localStorage.setItem(k, text); } catch { /* full */ } }
    return text || null;
  })().finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}
