import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '../../lib/i18n';

const fmtK = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

/** Statistics tab: ratings and lists of this app's own users. */
export default function WorkStats({ type, malId, item }) {
  const { t, dir } = useLang();
  const sourceLabel = t('workStats.myZordUsers');
  const isAnime = type === 'anime';
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let on = true;
    setState('loading');
    const applyStats = (st, scores) => {
      const sum = (...k) => k.reduce((a, x) => a + (st[x] || 0), 0);
      const lists = [['plan', sum('مشاهدة لاحقاً', 'قراءة لاحقاً')], ['completed', sum('مكتمل')], ['current', sum('يشاهد حالياً', 'يقرأ حالياً')], ['paused', sum('معلّق')], ['dropped', sum('متروك')]];
      if (on) { setData({ scores, lists, favorites: null, source: sourceLabel }); setState('ok'); }
    };
    // Library rows hold the public score, so scores are shown only once the
    // server counts the members' own ratings (`own`, see 20261231080000).
    // Non-MAL works use ids such as al:116353 / md:<uuid>, which the
    // numeric-only aggregate RPC cannot take; read the visible rows instead.
    const fromRows = async () => {
      const { data: rows, error } = await supabase
        .from('user_library')
        .select('status')
        .eq('section', type)
        .eq('mal_id', String(malId));
      if (error) throw error;
      const st = {};
      for (const row of rows || []) {
        if (row.status) st[row.status] = (st[row.status] || 0) + 1;
      }
      applyStats(st, Array(10).fill(0));
    };
    (async () => {
      // Statistics of this app's own users (aggregated on the server, no personal data)
      try {
        if (!/^\d+$/.test(String(malId))) { applyStats({}, Array(10).fill(0)); return; }
        const { data: r, error } = await supabase.rpc('work_stats', { p_section: type, p_mal_id: String(malId) });
        if (error) throw error;
        applyStats(r?.status || {}, Array.from({ length: 10 }, (_, k) => (r?.own && Number(r.scores?.[k])) || 0));
      } catch {
        try { await fromRows(); } catch { if (on) setState('error'); }
      }
    })();
    return () => { on = false; };
  }, [type, malId, sourceLabel]);

  if (state === 'loading') return <div role="status" aria-busy="true" className="space-y-4"><span className="block h-24 rounded-2xl shimmer" /><span className="block h-44 rounded-2xl shimmer" /></div>;
  if (state !== 'ok' || !data) return <p className="text-center text-sm text-white/50 py-16">{t('workStats.loadFailed')}</p>;

  const nothing = !data.scores.some(Boolean) && !data.lists.some(l => l[1]);
  const total = data.scores.reduce((a, b) => a + b, 0);
  const avg = total ? data.scores.reduce((a, v, k) => a + v * (k + 1), 0) / total : 0;
  const max = Math.max(1, ...data.scores);
  const listTotal = data.lists.reduce((a, [, v]) => a + (v || 0), 0);
  const LIST = {
    plan: { label: isAnime ? t('workStats.wantToWatch') : t('workStats.wantToRead'), color: '#5ac8fa' },
    completed: { label: isAnime ? t('workStats.watchedIt') : t('workStats.readIt'), color: '#2f8af5' },
    current: { label: isAnime ? t('workStats.watchingNow') : t('workStats.readingNow'), color: '#30c45a' },
    paused: { label: t('workStats.willFinishLater'), color: '#ff9f0a' },
    dropped: { label: isAnime ? t('workStats.stoppedWatching') : t('workStats.stoppedReading'), color: '#ff453a' },
  };
  const avgPos = avg ? ((avg - 1) / 9) * 100 : 0;

  if (nothing) return <p className="text-center text-sm text-white/50 py-16 leading-7">{t('workStats.noUsersYet')}<br />{t('workStats.beFirst')}</p>;
  return (
    <div className="space-y-4" dir={dir}>
      {/* Rating distribution */}
      {total > 0 && <section className="rounded-3xl bg-[#13161b] border border-white/[0.06] p-5">
        <h3 className="text-white text-base font-black mb-5">{t('workStats.ratingDistribution')}</h3>
        <div dir="ltr">
          <div className="flex items-end gap-1.5 h-44 border-b border-white/10 pb-0.5">
            {data.scores.map((v, k) => {
              const h = Math.max(2, (v / max) * 100);
              const top = v === max;
              return (
                <div key={k} className="flex-1 flex flex-col items-center justify-end h-full">
                  <span className={`text-[10px] mb-1 tabular-nums ${top ? 'text-[#5b7cff] font-black' : 'text-white/45'}`}>{fmtK(v)}</span>
                  <div className="w-full rounded-t-md" style={{ height: `${h}%`, background: top ? '#4d6fff' : '#26324f' }} />
                </div>
              );
            })}
          </div>
          <div className="flex gap-1.5 mt-2">
            {data.scores.map((_, k) => <span key={k} className="flex-1 text-center text-xs text-white/55 tabular-nums">{k + 1}</span>)}
          </div>
          {avg > 0 && (
            <div className="relative h-6 mt-1">
              <span className="absolute -translate-x-1/2 text-[11px] font-black text-[#5b7cff] flex flex-col items-center leading-none" style={{ left: `calc(${avgPos}% )` }}>
                <span className="text-[9px]">▲</span>{avg.toFixed(2)}
              </span>
            </div>
          )}
        </div>
        <p className="text-sm text-white/60 mt-2"><b className="text-white text-base">{avg.toFixed(2)}</b> {t('workStats.average')} · {t('workStats.ratingsCount', { n: fmt(total) })}</p>
      </section>}

      {/* User lists */}
      {listTotal > 0 && (
        <section className="rounded-3xl bg-[#13161b] border border-white/[0.06] p-5">
          <h3 className="text-white text-base font-black mb-4">{t('workStats.userLists')} <span className="text-white/45 font-bold text-sm">· {fmt(listTotal)}</span></h3>
          <div className="flex h-3 rounded-full overflow-hidden gap-0.5 mb-5" dir="ltr">
            {[...data.lists].reverse().map(([k, v]) => v ? <div key={k} style={{ width: `${(v / listTotal) * 100}%`, background: LIST[k].color }} /> : null)}
          </div>
          <div className="space-y-3.5">
            {data.lists.map(([k, v]) => (
              <div key={k} className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: LIST[k].color }} />
                <span className="flex-1 text-sm text-white/80">{LIST[k].label}</span>
                <span className="text-sm font-black text-white tabular-nums">{fmt(v)}</span>
                <span className="w-10 text-left text-xs text-white/45 tabular-nums">{Math.round(((v || 0) / listTotal) * 100)}%</span>
              </div>
            ))}
          </div>
          {data.favorites != null && (
            <div className="mt-5 flex items-center justify-between rounded-2xl px-4 h-12 bg-[#2a1418]">
              <span className="text-sm text-white/80">{t('workStats.addedToFavorites')}</span>
              <span className="flex items-center gap-2 text-[#ff4d6d] font-black tabular-nums"><Heart size={16} fill="currentColor" /> {fmt(data.favorites)}</span>
            </div>
          )}
        </section>
      )}
      <p className="text-center text-[10px] text-white/30">{t('workStats.statsOf', { source: data.source })}</p>
    </div>
  );
}
