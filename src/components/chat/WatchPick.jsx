import WorkThumb from '@/components/media/WorkThumb';
import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Search } from 'lucide-react';
import { isBlocked } from '@/lib/contentFilter';
import { getContinue } from '@/lib/continueStore';
import { joinParty, sendInvite } from '@/lib/chat/party';
import { searchWorks } from '@/lib/chat/works';
import { useMine } from '@/lib/chat/me';
import { Busy, Empty, Failed, Sheet, field, plain, solid, useText, useTry } from './ui';

const clear = (w) => !isBlocked({ type: 'anime', section: 'anime', mal_id: w.work, title: w.title });

/** Choose what to watch together: what I am already watching, or a search. */
export default function WatchPick({ open, chat, onClose }) {
  const L = useText();
  const me = useMine();
  const [run, busy] = useTry();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const [picked, setPicked] = useState(null);
  const [ep, setEp] = useState(1);
  const box = useRef(null);
  useEffect(() => { if (open) { setQ(''); setPicked(null); } }, [open]);
  const ask = q.trim();
  useEffect(() => {
    if (ask.length < 2) { setFound(null); setFailed(false); return undefined; }
    const stop = new AbortController();
    const t = setTimeout(() => searchWorks(ask, stop.signal).then((r) => { setFound(r.filter(clear)); setFailed(false); }, () => { if (!stop.signal.aborted) setFailed(true); }), 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [ask, again]);
  const mine = open && !found ? getContinue().filter((c) => c.type === 'anime').slice(0, 12).map((c) => ({ work: String(c.malId), title: c.title || '', cover: c.imageUrl || '', at: Number(c.number) || 1, episodes: Number(c.episodesTotal) || null })).filter((w) => w.title && clear(w)) : [];
  const pick = (w) => { setPicked(w); setEp(w.at || 1); box.current?.scrollTo({ top: 0 }); };
  const start = () => run(async () => {
    const what = { work: picked.work, ep, title: picked.title };
    await joinParty(chat, me, what, { start: true });
    onClose();
    await sendInvite(chat, what);
  });
  const rows = ask.length >= 2 ? found : mine;
  return (
    <Sheet open={open} onClose={onClose} title={picked ? L('أي حلقة؟', 'Which episode?') : L('ماذا نشاهد معا؟', 'What shall we watch?')} tall>
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {picked ? (
          <div className="space-y-5">
            <Row w={picked} />
            {!picked.film && picked.episodes !== 1 && (
              <div className="flex items-center justify-center gap-4">
                <button type="button" className={plain} disabled={ep <= 1} onClick={() => setEp((n) => Math.max(1, n - 1))} aria-label={L('الحلقة السابقة', 'Previous episode')}><Minus size={18} /></button>
                <label className="text-center"><span className="block text-[12.5px] text-muted-foreground">{L('الحلقة', 'Episode')}</span>
                  <input type="number" inputMode="numeric" min={1} max={picked.episodes || 9999} value={ep} onChange={(e) => setEp(Math.max(1, Math.min(picked.episodes || 9999, Math.round(Number(e.target.value)) || 1)))} className={`${field} mt-1 h-12 !w-24 text-center font-black tabular-nums`} /></label>
                <button type="button" className={plain} disabled={!!picked.episodes && ep >= picked.episodes} onClick={() => setEp((n) => n + 1)} aria-label={L('الحلقة التالية', 'Next episode')}><Plus size={18} /></button>
              </div>
            )}
            <p className="text-[13px] leading-relaxed text-muted-foreground">{L('يفتح كل واحد الحلقة عنده، والتشغيل والإيقاف والتقديم يتم عند الجميع معا.', 'Each of you opens the episode on your own device. Play, pause and skipping happen for everyone together.')}</p>
            <div className="flex gap-2"><button type="button" className={plain} onClick={() => setPicked(null)}>{L('رجوع', 'Back')}</button><button type="button" disabled={busy} onClick={start} className={`${solid} flex-1`}>{L('ابدأ وادعهم', 'Start and invite')}</button></div>
          </div>
        ) : <>
          <div className="relative mb-3">
            <Search size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" />
            <input value={q} onChange={(e) => setQ(e.target.value)} type="text" inputMode="search" enterKeyHint="search" placeholder={L('ابحث عن أنمي بالإنجليزية', 'Search for an anime')} aria-label={L('ابحث عن أنمي', 'Search for an anime')} className={`${field} h-12 ps-11`} />
          </div>
          {ask.length < 2 && rows.length > 0 && <h3 className="mb-1 text-[13px] font-black text-muted-foreground">{L('تتابعه الآن', 'You are watching')}</h3>}
          {ask.length >= 2 && failed ? <Failed onRetry={() => setAgain((n) => n + 1)} /> : !rows ? <Busy />
            : !rows.length ? <Empty title={ask.length >= 2 ? L('لا نتائج', 'Nothing found') : L('ابحث عما تريدان مشاهدته', 'Search for something to watch')} />
            : rows.map((w) => <button key={w.work} type="button" onClick={() => pick(w)} className="w-full rounded-xl text-start hover:bg-ink/[0.05] active:bg-ink/[0.08]"><Row w={w} /></button>)}
        </>}
      </div>
    </Sheet>
  );
}
export function Row({ w }) {
  const L = useText();
  return (
    <span className="flex min-h-[72px] items-center gap-3 py-1.5">
      {w.cover ? <WorkThumb workId={w.work} src={w.cover} referrerPolicy="no-referrer" className="h-[62px] w-11 shrink-0 rounded-lg object-cover" /> : <span className="h-[62px] w-11 shrink-0 rounded-lg bg-ink/[0.08]" />}
      <span className="min-w-0 flex-1"><b className="line-clamp-2 text-[14.5px] leading-snug"><bdi>{w.title}</bdi></b>
        <span className="mt-0.5 block text-[12.5px] text-muted-foreground">{w.at ? L(`الحلقة ${w.at}`, `Episode ${w.at}`) : w.film ? L('فيلم', 'Film') : [w.year, w.episodes && L(`الحلقات: ${w.episodes}`, `${w.episodes} episodes`)].filter(Boolean).join(' · ')}</span></span>
    </span>
  );
}
