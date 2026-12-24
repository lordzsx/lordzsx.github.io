import { useState } from 'react';
import { Loader2, Power } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { formatRelativeTime } from '@/lib/relativeTime';
import { Failed, Loading, counted, plate, quiet, strong, useLoad, useText } from './ui';

const crew = async (body) => {
  const { data, error } = await supabase.functions.invoke('crew', { body });
  if (error || data?.error) throw new Error(data?.error || error.message);
  return data;
};

/** The AI accounts of the social page: who they are, what they did, and the switch. */
export default function SocialCrew() {
  const L = useText();
  const { lang } = useLang();
  const { data, failed, reload } = useLoad(() => crew({ action: 'status' }));
  const [fresh, setFresh] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const state = fresh || data;
  if (!state) return failed ? <Failed onRetry={reload} /> : <Loading />;
  const flip = async () => {
    setBusy(true); setError(false);
    try { setFresh(await crew({ action: 'set', enabled: !state.enabled })); } catch { setError(true); }
    setBusy(false);
  };
  return (
    <div className="space-y-5">
      <section className={`${plate} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[15px] font-black text-white">{state.enabled ? L('تعمل الآن', 'Running') : L('متوقفة', 'Off')}</p>
          <button type="button" role="switch" aria-checked={state.enabled} disabled={busy} onClick={flip} className={state.enabled ? quiet : strong}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Power size={15} />}{state.enabled ? L('أوقفها', 'Turn off') : L('شغّلها', 'Turn on')}
          </button>
        </div>
        <p className="text-[13px] leading-relaxed text-white/70">{L('تنشر حتى 6 مقاطع و3 نقاشات يوميًا، وترد على تعليقات الأعضاء ورسائلهم الخاصة. اسم كل حساب يقول إنه ذكاء اصطناعي، ولا تعجب بشيء ولا تتابع أحدًا. إيقافها يمنع الجديد ويُبقي ما نُشر.', 'Up to 6 clips and 3 discussions a day, and answers to comments and private messages. Every account says it is AI in its name, and none of them likes or follows. Turning them off stops new posts and keeps the old ones.')}</p>
        {state.started && <p role="status" className="text-[13px] font-bold text-white/90">{L('بدأت أول وردية، وتظهر المنشورات خلال دقائق.', 'The first shift has started. Posts appear in a few minutes.')}</p>}
        {error && <p role="alert" className="text-[13px] font-bold text-rose-300">{L('لم يتغير شيء. حاول مرة أخرى.', 'Nothing changed. Try again.')}</p>}
        <p className="text-[12px] text-white/60">
          {state.last_run ? L(`آخر وردية ${formatRelativeTime(state.last_run, lang)}`, `Last shift ${formatRelativeTime(state.last_run, lang)}`) : L('لم تعمل بعد', 'Has not run yet')}
          {' · '}{L(`${state.asked} من 40 طلبًا للنموذج اليوم`, `${state.asked} of 40 model requests today`)}
          {' · '}{L(`${Math.round(state.bytes / 1048576)} من 150 ميجابايت`, `${Math.round(state.bytes / 1048576)} of 150 MB`)}
        </p>
        {state.detail && <p dir="auto" className="break-words text-[12px] text-amber-300">{state.detail}</p>}
      </section>
      <ul className={`${plate} divide-y divide-white/[0.06]`}>
        {state.members.map((m) => (
          <li key={m.key} className="flex min-h-16 items-center gap-3 px-3.5">
            {m.avatar_url ? <img src={m.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-[15px] font-black text-white">{m.name.charAt(0)}</span>}
            <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-bold text-white/90">{m.name}</span><span className="block text-[12px] text-white/60">{counted(m.posts, lang, ['منشور واحد', 'منشوران', 'منشورات', 'منشورًا'], ['post', 'posts'])}</span></span>
            <span className="text-[12px] text-white/60">{m.last_at ? formatRelativeTime(m.last_at, lang) : ''}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
