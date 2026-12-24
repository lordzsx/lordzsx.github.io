import { useState } from 'react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { Failed, Loading, plate, useLoad, useText } from './ui';

const DAYS = 14;
async function count(table) {
  const { count: n, error } = await supabase.from(table).select('id', { count: 'exact', head: true });
  if (error) throw error;
  return n || 0;
}
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

async function loadStats() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (DAYS - 1));
  const [accounts, titles, watched, library, history] = await Promise.all([
    count('profiles'), count('user_library'), count('watch_history'),
    supabase.from('user_library').select('*').order('created_date', { ascending: false }).limit(1000),
    supabase.from('watch_history').select('*').order('created_date', { ascending: false }).limit(1000),
  ]);
  if (library.error || history.error) throw library.error || history.error;

  const days = Array.from({ length: DAYS }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return { date: d, key: dayKey(d), n: 0 }; });
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const row of library.data) { const day = byKey.get(dayKey(new Date(row.created_date))); if (day) day.n += 1; }

  const works = new Map();
  for (const row of [...library.data, ...history.data]) {
    const id = String(row.mal_id ?? '');
    if (!id) continue;
    const work = works.get(id) || { id, title: '', image: '', people: new Set() };
    work.title ||= row.title || row.anime_title || '';
    work.image ||= row.image_url || '';
    work.people.add(row.user_id);
    works.set(id, work);
  }
  const top = [...works.values()].map((w) => ({ ...w, people: w.people.size })).sort((a, b) => b.people - a.people).slice(0, 8);
  return { accounts, titles, watched, days, top };
}

export default function AdminStats() {
  const { lang } = useLang();
  const L = useText();
  const { data, failed, reload } = useLoad(loadStats);
  const [picked, setPicked] = useState(null);
  if (!data) return failed ? <Failed onRetry={reload} /> : <Loading />;
  const max = Math.max(1, ...data.days.map((d) => d.n));
  const label = (d) => d.toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn', { day: 'numeric', month: 'short' });
  const total = data.days.reduce((sum, d) => sum + d.n, 0);
  const day = picked === null ? null : data.days[picked];
  return (
    <div className="space-y-7">
      <dl className={`${plate} grid grid-cols-3 divide-x divide-white/[0.09] rtl:divide-x-reverse`}>
        {[[L('حساب', 'Accounts'), data.accounts], [L('عمل في المكتبات', 'Library entries'), data.titles], [L('سجل متابعة', 'History entries'), data.watched]].map(([name, n]) => (
          <div key={name} className="flex flex-col-reverse px-3 py-4"><dt className="text-[12px] text-white/65">{name}</dt><dd className="text-[24px] font-black leading-tight text-white">{n.toLocaleString('en-US')}</dd></div>
        ))}
      </dl>

      <section className={`${plate} p-4`} aria-labelledby="admin-daily">
        <h2 id="admin-daily" className="text-[14px] font-black text-white">{L('الأعمال المضافة إلى المكتبات يوميًا', 'Works added to libraries each day')}</h2>
        <p aria-live="polite" className="mb-4 mt-1 text-[12.5px] text-white/65">{day ? `${label(day.date)}: ${day.n}` : L(`${total} خلال آخر 14 يومًا، والأعلى ${max} في يوم`, `${total} in the last 14 days, ${max} on the busiest`)}</p>
        <div className="admin-bars" dir="ltr" onMouseLeave={() => setPicked(null)}>
          {data.days.map((d, i) => (
            <button key={d.key} type="button" aria-label={`${label(d.date)}: ${d.n}`} onMouseEnter={() => setPicked(i)} onFocus={() => setPicked(i)} onBlur={() => setPicked(null)} onClick={() => setPicked(i)}>
              <i style={{ height: d.n ? `max(3px, ${(d.n / max) * 100}%)` : 0 }} />
            </button>
          ))}
        </div>
        <div dir="ltr" className="mt-1.5 flex justify-between text-[11px] text-white/60"><span>{label(data.days[0].date)}</span><span>{label(data.days[DAYS - 1].date)}</span></div>
        <details className="mt-3 text-[12.5px] text-white/75">
          <summary className="flex min-h-11 cursor-pointer items-center font-bold">{L('عرض الأرقام في جدول', 'Show the numbers as a table')}</summary>
          <table className="w-full"><tbody>{data.days.map((d) => <tr key={d.key} className="border-t border-white/[0.07]"><th scope="row" className="py-1.5 text-start font-normal">{label(d.date)}</th><td className="text-end tabular-nums">{d.n}</td></tr>)}</tbody></table>
        </details>
      </section>

      <section aria-labelledby="admin-top">
        <h2 id="admin-top" className="mb-2.5 text-[15px] font-black text-white">{L('الأعمال الأكثر متابعة', 'Most followed works')}</h2>
        <ol className={`${plate} divide-y divide-white/[0.07]`}>
          {data.top.map((w) => (
            <li key={w.id} className="flex items-center gap-3 px-3 py-2">
              <span className="h-12 w-9 shrink-0 overflow-hidden rounded-md bg-white/[0.06]">{w.image && <img src={w.image} alt="" loading="lazy" className="h-full w-full object-cover" />}</span>
              <p dir="auto" className="zord-title line-clamp-2 min-w-0 flex-1 text-[13px] font-bold text-white/90">{w.title || w.id}</p>
              <span className="shrink-0 text-[12px] text-white/65">{w.people} {L('متابع', w.people === 1 ? 'person' : 'people')}</span>
            </li>
          ))}
          {!data.top.length && <li className="px-4 py-8 text-center text-[13px] text-white/60">{L('لا توجد متابعات بعد.', 'Nobody follows anything yet.')}</li>}
        </ol>
      </section>
    </div>
  );
}
