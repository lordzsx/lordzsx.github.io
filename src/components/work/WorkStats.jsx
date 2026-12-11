import { useEffect, useState } from 'react';
import { Heart, Loader2 } from 'lucide-react';
import { supabase } from '@/api/base44Client';

const fmtK = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

/** Statistics tab: ratings and lists of this app's own users. */
export default function WorkStats({ type, malId, item }) {
  const isAnime = type === 'anime';
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let on = true;
    setState('loading');
    (async () => {
      // Statistics of this app's own users (aggregated on the server, no personal data)
      try {
        const { data: r, error } = await supabase.rpc('work_stats', { p_section: type, p_mal_id: String(malId) });
        if (error) throw error;
        const st = r?.status || {};
        const sum = (...k) => k.reduce((a, x) => a + (st[x] || 0), 0);
        const lists = [['plan', sum('مشاهدة لاحقاً', 'قراءة لاحقاً')], ['completed', sum('مكتمل')], ['current', sum('يشاهد حالياً', 'يقرأ حالياً')], ['paused', sum('معلّق')], ['dropped', sum('متروك')]];
        const scores = Array.from({ length: 10 }, (_, k) => Number(r?.scores?.[k]) || 0);
        if (on) { setData({ scores, lists, favorites: null, source: 'مستخدمي My Zord' }); setState('ok'); }
      } catch { if (on) setState('error'); }
    })();
    return () => { on = false; };
  }, [type, malId]);  

  if (state === 'loading') return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-white/40" /></div>;
  if (state !== 'ok' || !data) return <p className="text-center text-sm text-white/50 py-16">تعذّر تحميل الإحصائيات</p>;

  const nothing = !data.scores.some(Boolean) && !data.lists.some(l => l[1]);
  const total = data.scores.reduce((a, b) => a + b, 0);
  const avg = total ? data.scores.reduce((a, v, k) => a + v * (k + 1), 0) / total : 0;
  const max = Math.max(1, ...data.scores);
  const listTotal = data.lists.reduce((a, [, v]) => a + (v || 0), 0);
  const LIST = {
    plan: { label: isAnime ? 'يرغبون بمشاهدته' : 'يرغبون بقراءته', color: '#5ac8fa' },
    completed: { label: isAnime ? 'شاهدوه' : 'قرأوه', color: '#2f8af5' },
    current: { label: isAnime ? 'يشاهدونه حالياً' : 'يقرأونه حالياً', color: '#30c45a' },
    paused: { label: 'سيكملونه لاحقاً', color: '#ff9f0a' },
    dropped: { label: isAnime ? 'توقفوا عن مشاهدته' : 'توقفوا عن قراءته', color: '#ff453a' },
  };
  const avgPos = avg ? ((avg - 1) / 9) * 100 : 0;

  if (nothing) return <p className="text-center text-sm text-white/50 py-16 leading-7">لا يوجد بعد مستخدمون أضافوا هذا العمل أو قيّموه في My Zord.<br />كن أول من يفعل!</p>;
  return (
    <div className="space-y-4" dir="rtl">
      {/* Rating distribution */}
      <section className="rounded-3xl bg-[#13161b] border border-white/[0.06] p-5">
        <h3 className="text-white text-base font-black mb-5">توزيع التقييمات</h3>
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
        <p className="text-sm text-white/60 mt-2"><b className="text-white text-base">{avg.toFixed(2)}</b> المتوسط · {fmt(total)} تقييماً</p>
      </section>

      {/* User lists */}
      {listTotal > 0 && (
        <section className="rounded-3xl bg-[#13161b] border border-white/[0.06] p-5">
          <h3 className="text-white text-base font-black mb-4">قوائم المستخدمين <span className="text-white/45 font-bold text-sm">· {fmt(listTotal)}</span></h3>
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
              <span className="text-sm text-white/80">أضافوه إلى المفضلة</span>
              <span className="flex items-center gap-2 text-[#ff4d6d] font-black tabular-nums"><Heart size={16} fill="currentColor" /> {fmt(data.favorites)}</span>
            </div>
          )}
        </section>
      )}
      <p className="text-center text-[10px] text-white/30">إحصائيات {data.source}</p>
    </div>
  );
}
