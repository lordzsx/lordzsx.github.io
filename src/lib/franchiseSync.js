import { getSection, addItem, updateItem, addNotification } from './storage';
import { getPref, setPref } from './prefs';
import { getFranchise, franchiseKey } from './anilistWork';
import { isMalWorkId } from './workId';

const FLAG = 'zord_franchise_backfill_v1';
const COVERED = 'zord_franchise_bf_covered';
const LATER = { anime: 'مشاهدة لاحقاً', manga: 'قراءة لاحقاً' };
const FORMAT_AR = { TV: 'مسلسل', TV_SHORT: 'مسلسل قصير', MOVIE: 'فلم', OVA: 'أوفا', ONA: 'أونا', SPECIAL: 'خاصة', MANGA: 'مانجا', NOVEL: 'رواية', ONE_SHOT: 'ون شوت' };
export const ASK_EVENT = 'zord-franchise-ask';
export const FRANCHISE_SCOPE_KEY = 'franchiseAddScope';
export const FRANCHISE_SCOPES = ['both', 'anime', 'manga'];

/** Which library sections the "add the whole series" popup offers. */
export function getFranchiseScope() {
  const saved = getPref(FRANCHISE_SCOPE_KEY, 'both');
  return FRANCHISE_SCOPES.includes(saved) ? saved : 'both';
}
export function setFranchiseScope(scope) {
  const next = FRANCHISE_SCOPES.includes(scope) ? scope : 'both';
  setPref(FRANCHISE_SCOPE_KEY, next);
  return next;
}

/** Ask (via the global popup) whether to add the whole series of a work that was just added. */
export function askFranchise(type, malId, addedStatus) {
  if (!malId) return;
  try { window.dispatchEvent(new CustomEvent(ASK_EVENT, { detail: { type, malId: String(malId), addedStatus } })); } catch { /* ignore */ }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let running = false;

/**
 * ONE-TIME library scan: for every work in the library, adds the missing parts of its
 * franchise (anime parts to the anime section, manga parts to the manga section) and tags all
 * parts with one franchiseId so they sit in a single series card. Resumable: progress is
 * stored, so closing the app mid-way continues on the next launch; the flag is set only
 * when the scan finished.
 */
export async function runFranchiseBackfill() {
  if (running) return;
  try { if (localStorage.getItem(FLAG)) return; } catch { return; }
  running = true;
  let covered;
  try { covered = new Set(JSON.parse(localStorage.getItem(COVERED) || '[]')); } catch { covered = new Set(); }
  const save = () => { try { localStorage.setItem(COVERED, JSON.stringify([...covered])); } catch { /* full */ } };
  let added = 0, fails = 0, completed = true;
  try {
    for (const sec of ['anime', 'manga']) {
      const seeds = getSection(sec).filter(i => i.malId && isMalWorkId(i.malId)).map(i => String(i.malId));
      for (const malId of seeds) {
        const ck = `${sec}:${malId}`;
        if (covered.has(ck)) continue;
        let list;
        try { list = await getFranchise(sec, malId); fails = 0; } catch { fails++; if (fails >= 3) { completed = false; break; } await sleep(1500); continue; }
        if (!list || list.length < 2) { covered.add(ck); save(); await sleep(150); continue; }
        const key = franchiseKey(list);
        for (const e of list) {
          const existing = getSection(e.type).find(i => String(i.malId) === e.malId);
          if (existing) {
            if (existing.franchiseId !== key) updateItem(e.type, existing.id, { franchiseId: key });
          } else {
            addItem(e.type, {
              title: e.title, imageUrl: e.cover || '', status: LATER[e.type], type: FORMAT_AR[e.format] || e.format || '',
              malId: e.malId, franchiseId: key, notes: '', genre: '', isAdult: e.isAdult === true, airingStatus: null,
              releaseDate: e.year ? `${e.year}-01-01` : null,
            });
            added++;
          }
          covered.add(`${e.type}:${e.malId}`);
        }
        save();
        await sleep(350);
      }
      if (!completed) break;
    }
    if (completed) {
      localStorage.setItem(FLAG, String(Date.now()));
      if (added > 0) addNotification({ message: `تم فحص مكتبتك وإضافة ${added} عملاً ناقصاً من سلاسلك (أنمي ومانجا) إلى «لاحقاً».`, path: '/library' });
    }
  } catch { /* resume next launch */ } finally { running = false; }
}
