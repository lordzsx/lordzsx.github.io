import { useEffect, useState } from 'react';
import { ChevronLeft, Lock, MessagesSquare } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { countOf } from '@/lib/arCount';
import { MARKS_EVENT } from '@/lib/readMarks';
import { onTalkChange, openTalk, reachedIn, talkCounts } from '@/lib/talk';

/** The way into a work's discussions, already at the last episode or chapter the member finished. */
export default function TalkCard({ type, work, title = '', last = 0, className = '' }) {
  const { lang } = useLang();
  const L = (ar, en) => (lang === 'en' ? en : ar);
  const [counts, setCounts] = useState(null);
  const [reached, setReached] = useState(() => reachedIn(type, work));

  useEffect(() => {
    let on = true;
    const load = () => talkCounts(type, work).then((rows) => { if (on) setCounts(rows); });
    const marks = () => setReached(reachedIn(type, work));
    setCounts(null); marks(); load();
    const stop = onTalkChange((e) => { if (e.type === type && e.work === String(work)) load(); });
    window.addEventListener(MARKS_EVENT, marks);
    return () => { on = false; stop(); window.removeEventListener(MARKS_EVENT, marks); };
  }, [type, work]);

  if (!counts) return null;
  const manga = type === 'manga';
  const here = counts.find((c) => Number(c.n) === reached)?.count || 0;
  const all = counts.reduce((sum, c) => sum + Number(c.count), 0);
  const heading = reached
    ? (manga ? L(`نقاش الفصل ${reached}`, `Chapter ${reached} discussion`) : L(`نقاش الحلقة ${reached}`, `Episode ${reached} discussion`))
    : (manga ? L('نقاش الفصول', 'Chapter discussions') : L('نقاش الحلقات', 'Episode discussions'));
  const note = !reached
    ? (manga ? L('يُفتح نقاش كل فصل بعد أن تقرأه', 'Each chapter opens once you have read it') : L('يُفتح نقاش كل حلقة بعد أن تشاهدها', 'Each episode opens once you have watched it'))
    : here ? countOf(here, 'comment', lang)
      : all ? L('كن أول من يعلق هنا', 'Be the first to comment here')
        : L('بلا حرق لما بعده', 'No spoilers from later');
  const Icon = reached ? MessagesSquare : Lock;
  return (
    <button type="button" onClick={() => openTalk({ type, work, number: reached || 1, title, last })}
      className={`flex min-h-[60px] w-full items-center gap-3 rounded-2xl bg-foreground/[0.05] px-3 text-start transition-colors hover:bg-foreground/[0.08] active:scale-[.99] ${className}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><Icon size={19} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-black text-foreground">{heading}</span>
        <span className="block truncate text-[12px] text-muted-foreground">{note}</span>
      </span>
      <ChevronLeft size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
