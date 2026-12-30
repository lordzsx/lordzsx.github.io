/**
 * Newest chapter numbers from the server (table chapter_latest). The push-check
 * function keeps it current for every library work, whether the app is open or not.
 */
import { supabase } from '@/api/base44Client';

const FRESH_MS = 5 * 60 * 1000;
let cached = { signature: '', at: 0, rows: new Map() };

/** Map of library key -> { number, risenAt }. Empty when the server has no answer. */
export async function latestChapters(keys = []) {
  const wanted = [...new Set(keys.map(String))].sort();
  const signature = wanted.join('|');
  if (signature === cached.signature && Date.now() - cached.at < FRESH_MS) return cached.rows;
  const rows = new Map();
  for (let i = 0; i < wanted.length; i += 150) {
    const { data, error } = await supabase.from('chapter_latest')
      .select('work_key,number,risen_at').in('work_key', wanted.slice(i, i + 150));
    if (error) { cached = { signature, at: Date.now(), rows: new Map() }; return cached.rows; }
    for (const row of data || []) rows.set(row.work_key, { number: Number(row.number) || 0, risenAt: Date.parse(row.risen_at || '') || 0 });
  }
  cached = { signature, at: Date.now(), rows };
  return rows;
}
