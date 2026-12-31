import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, EyeOff, Flag, Heart, Loader2, Lock, MessageSquare, MessagesSquare, SendHorizontal, Trash2, X } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import PlayerSheet from '@/components/player/Sheet';
import { SplitContext } from '@/components/player/splitContext';
import { Avatar } from '@/components/chat/ui';
import Rich from '@/components/chat/Rich';
import '@/components/chat/chat.css';
import { toast } from '@/components/ui/use-toast';
import { countOf } from '@/lib/arCount';
import { enterToSend } from '@/lib/enterToSend';
import { useLang } from '@/lib/i18n';
import { formatRelativeTime } from '@/lib/relativeTime';
import { hideWords, keepOrder, laterNumber, numberStrip, threadsOf } from '@/lib/talkCore';
import {
  addComment, likeComment, loadTalk, markReached, reachedIn, removeComment, reportComment, talkCounts, talkError,
} from '@/lib/talk';

const drafts = new Map(); // what was being written, by discussion, while the app is open
const REFRESH = 25000;
const SHOWN_REPLIES = 2;
const small = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[12px] font-bold text-muted-foreground transition-colors hover:text-foreground';

/** One discussion, with a strip to move to the others of the same work. */
export default function TalkSheet({ start, open, onClose }) {
  const { lang, dir } = useLang();
  const L = (ar, en) => (lang === 'en' ? en : ar);
  const docked = !!useContext(SplitContext)?.el;
  const { type, work, title, last = 0 } = start;
  const manga = type === 'manga';
  const [number, setNumber] = useState(start.number);
  const [counts, setCounts] = useState([]);
  const [reached, setReached] = useState(() => reachedIn(type, work));
  const [talk, setTalk] = useState(null);
  const [failed, setFailed] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const order = useRef([]);
  const turn = useRef(0);

  useEffect(() => { setNumber(start.number); setReached(reachedIn(start.type, start.work)); }, [start]);

  const load = useCallback(async (quiet = false) => {
    const mine = ++turn.current;
    if (!quiet) { setTalk(null); setFailed(null); order.current = []; }
    try {
      const [next, rows] = await Promise.all([loadTalk(type, work, number), talkCounts(type, work)]);
      if (mine !== turn.current) return;
      setFailed(null);
      setTalk(next);
      if (rows) setCounts(rows);
    } catch (e) { if (mine === turn.current && !quiet) setFailed(e); }
  }, [type, work, number]);

  useEffect(() => {
    if (!open) return undefined;
    setReplyTo(null);
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(true); }, REFRESH);
    return () => { clearInterval(timer); turn.current += 1; };
  }, [open, load, start]);

  const threads = useMemo(() => {
    const all = threadsOf(talk?.comments);
    order.current = keepOrder(order.current, all);
    const by = new Map(all.map((t) => [t.id, t]));
    return order.current.map((id) => by.get(id));
  }, [talk]);

  const run = async (action) => {
    try { await action(); return true; } catch (e) { toast({ title: talkError(e, lang) }); return false; }
  };
  const like = (c) => {
    const flip = (on) => setTalk((t) => t && { ...t, comments: t.comments?.map((x) => (x.id === c.id && x.liked !== on ? { ...x, liked: on, likes: Math.max(0, x.likes + (on ? 1 : -1)) } : x)) });
    turn.current += 1; // a list asked for before this press must not undo it
    flip(!c.liked);
    run(() => likeComment(c.id, !c.liked)).then((ok) => { if (!ok) flip(c.liked); });
  };
  const remove = (c) => run(async () => { await removeComment(type, work, c.id); await load(true); });
  const report = (c) => run(async () => {
    await reportComment(c.id);
    toast({ title: L('وصل بلاغك، شكرًا لك', 'Your report was received, thank you') });
  });
  const send = async (body) => {
    const ok = await run(() => addComment({ type, work, number, body, parent: replyTo?.id || null }));
    if (ok) { setReplyTo(null); await load(true); }
    return ok;
  };
  const unlock = () => { markReached(type, work, number); setReached(reachedIn(type, work)); load(); };

  const unit = manga ? L('الفصل', 'Chapter') : L('الحلقة', 'Episode');
  const heading = manga ? L(`نقاش الفصل ${number}`, `Chapter ${number} discussion`) : L(`نقاش الحلقة ${number}`, `Episode ${number} discussion`);
  const actions = { like, remove, report, reply: setReplyTo, manager: !!talk?.manager, L, lang };

  const Panel = docked ? PlayerSheet : BottomSheet;
  /** @type {any} */
  const shell = docked ? { dir, closeLabel: L('إغلاق', 'Close'), hint: title } : { tall: true, layer: 'z-[195]' };
  return (
    <Panel {...shell} open={open} onClose={onClose} title={heading}>
      {title && !docked && <p className="-mt-3 truncate px-5 text-[12.5px] text-muted-foreground"><bdi>{title}</bdi></p>}
      <Strip items={numberStrip(counts, number, reached, Number(last) || 0)} current={number} unit={unit} onPick={setNumber} L={L} />
      {failed ? (
        <Middle Icon={MessagesSquare} title={talkError(failed, lang)}>
          <button type="button" onClick={() => load()} className="min-h-11 rounded-xl bg-white/[0.08] px-5 text-[13.5px] font-black">{L('إعادة المحاولة', 'Try again')}</button>
        </Middle>
      ) : !talk ? (
        <div role="status" aria-label={L('جارٍ التحميل', 'Loading')} className="grid flex-1 place-items-center"><Loader2 size={24} className="animate-spin text-white/45" /></div>
      ) : talk.locked ? (
        <Middle Icon={Lock} title={manga ? L('مقفل حتى تقرأ الفصل', 'Locked until you read the chapter') : L('مقفل حتى تشاهد الحلقة', 'Locked until you watch the episode')}
          note={talk.total ? L(`${countOf(talk.total, 'comment', 'ar')} في الداخل، وقد يُحرق عليك شيء.`, `${countOf(talk.total, 'comment', 'en')} inside, and they may spoil it for you.`)
            : L('هكذا لا يُحرق عليك شيء.', 'That way nothing is spoiled for you.')}>
          <button type="button" onClick={unlock} className="min-h-12 w-full rounded-xl bg-primary px-5 text-[14px] font-black text-primary-foreground transition-transform active:scale-[.97]">
            {manga ? L('قرأته، افتح النقاش', 'I read it, open the discussion') : L('شاهدتها، افتح النقاش', 'I watched it, open the discussion')}
          </button>
          {reached > 0 && reached < number && (
            <button type="button" onClick={() => setNumber(reached)} className="min-h-11 px-4 text-[13px] font-bold text-muted-foreground hover:text-foreground">
              {L(`اذهب إلى آخر ما وصلت إليه: ${reached}`, `Go to the last one you finished: ${reached}`)}
            </button>
          )}
        </Middle>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
            {threads.length ? threads.map((t) => <Thread key={t.id} thread={t} actions={actions} />)
              : <Middle Icon={MessagesSquare} title={L('لا تعليقات بعد', 'No comments yet')} note={manga ? L('ما رأيك في هذا الفصل؟', 'What did you think of this chapter?') : L('ما رأيك في هذه الحلقة؟', 'What did you think of this episode?')} />}
          </div>
          <Composer key={`${type}:${work}:${number}`} id={`${type}:${work}:${number}`} type={type} number={number} replyTo={replyTo} onCancelReply={() => setReplyTo(null)}
            onSend={send} name={talk.comments.some((c) => c.mine) ? null : (talk.me?.display_name || L('عضو', 'Member'))} L={L} />
        </>
      )}
    </Panel>
  );
}

function Strip({ items, current, unit, onPick, L }) {
  const box = useRef(null);
  useEffect(() => {
    const el = box.current?.querySelector('[aria-current="true"]');
    if (el) box.current.scrollLeft += el.getBoundingClientRect().left + el.offsetWidth / 2 - box.current.getBoundingClientRect().left - box.current.clientWidth / 2;
  }, [current, items.length]);
  return (
    <nav ref={box} aria-label={unit} className="flex shrink-0 gap-1.5 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
      {items.map(({ n, count, locked }) => {
        const on = n === current;
        return (
          <button key={n} type="button" onClick={() => onPick(n)} aria-current={on || undefined}
            aria-label={`${unit} ${n}${locked ? L('، مقفل', ', locked') : ''}${count ? L(`، ${countOf(count, 'comment', 'ar')}`, `, ${countOf(count, 'comment', 'en')}`) : ''}`}
            className={`inline-flex h-11 min-w-12 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-[13.5px] font-black tabular-nums transition-colors ${on ? 'bg-primary text-primary-foreground' : 'bg-white/[0.06] text-white/85 hover:bg-white/[0.1]'}`}>
            {locked && <Lock size={12} aria-hidden="true" className="opacity-70" />}{n}
            {count > 0 && <span className="inline-flex items-center gap-0.5 text-[11px] font-bold opacity-70"><MessageSquare size={10} aria-hidden="true" />{count}</span>}
          </button>
        );
      })}
    </nav>
  );
}

function Middle({ Icon, title, note = '', children = null }) {
  return (
    <div className="mx-auto flex min-h-[260px] w-full max-w-xs flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary"><Icon size={26} aria-hidden="true" /></span>
      <p className="mt-2 text-[16px] font-black">{title}</p>
      {note && <p className="mb-3 text-[13px] leading-relaxed text-muted-foreground">{note}</p>}
      {children}
    </div>
  );
}

function Thread({ thread, actions }) {
  const [all, setAll] = useState(false);
  const { L } = actions;
  const more = thread.replies.length - SHOWN_REPLIES;
  const shown = all || more <= 0 ? thread.replies : thread.replies.slice(-SHOWN_REPLIES);
  return (
    <article className="border-b border-white/[0.07] py-3 last:border-0">
      <Comment c={thread} root={thread} actions={actions} />
      {thread.replies.length > 0 && (
        <div className="ms-[18px] mt-1 space-y-2 border-s border-white/[0.1] ps-3">
          {!all && more > 0 && <button type="button" onClick={() => setAll(true)} className={`${small} text-primary hover:text-primary`}>{L(`عرض الردود السابقة (${more})`, `Show earlier replies (${more})`)}</button>}
          {shown.map((c) => <Comment key={c.id} c={c} root={thread} actions={actions} reply />)}
        </div>
      )}
    </article>
  );
}

function Comment({ c, root, actions, reply = false }) {
  const { L, lang } = actions;
  const [sure, setSure] = useState(false);
  const person = { ...c.person, display_name: c.person?.display_name || L('عضو', 'Member') };
  const own = c.mine || actions.manager;
  useEffect(() => {
    if (!sure) return undefined;
    const timer = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(timer);
  }, [sure]);
  const last = () => { if (!sure) { setSure(true); return; } setSure(false); (own ? actions.remove : actions.report)(c); };
  const LastIcon = own ? Trash2 : Flag;
  const lastLabel = own ? L('حذف', 'Delete') : L('إبلاغ', 'Report');
  return (
    <div className="flex gap-2.5">
      <Avatar person={person} size={reply ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span dir="auto" className="truncate text-[13.5px] font-black">{person.display_name}</span>
          <time dateTime={c.created_at} className="shrink-0 text-[11.5px] text-muted-foreground">{formatRelativeTime(c.created_at, lang)}</time>
        </p>
        <p dir="auto" className="mt-0.5 whitespace-pre-wrap text-[14.5px] leading-relaxed [overflow-wrap:anywhere]"><Rich text={c.body} /></p>
        {c.hidden && <p className="text-[12px] font-bold text-amber-300">{L('أُخفي عن الآخرين بعد بلاغات', 'Hidden from others after reports')}</p>}
        <div className="-ms-2 flex items-center">
          <button type="button" onClick={() => actions.like(c)} aria-pressed={c.liked} aria-label={L('إعجاب', 'Like')} className={`${small} ${c.liked ? '!text-rose-400' : ''}`}>
            <Heart size={15} fill={c.liked ? 'currentColor' : 'none'} />{c.likes > 0 && <span className="tabular-nums">{c.likes}</span>}
          </button>
          <button type="button" onClick={() => actions.reply({ id: root.id, name: person.display_name })} className={small}>{L('رد', 'Reply')}</button>
          <button type="button" onClick={last} aria-label={lastLabel} className={`${small} ms-auto ${sure ? '!text-rose-300' : ''}`}>
            <LastIcon size={14} />{sure && (own ? L('اضغط للحذف', 'Press to delete') : L('اضغط للإبلاغ', 'Press to report'))}
          </button>
        </div>
      </div>
    </div>
  );
}

function Composer({ id, type, number, replyTo, onCancelReply, onSend, name, L }) {
  const [text, setText] = useState(() => drafts.get(id) || '');
  const [busy, setBusy] = useState(false);
  const area = useRef(null);
  useEffect(() => { if (text) drafts.set(id, text); else drafts.delete(id); }, [id, text]);
  useEffect(() => { if (replyTo) area.current?.focus(); }, [replyTo]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 132)}px`;
  }, [text]);
  const later = laterNumber(text, number, type);
  const hide = (whole) => {
    const el = area.current;
    setText((now) => (whole ? hideWords(now) : hideWords(now, el?.selectionStart || 0, el?.selectionEnd || 0)));
    el?.focus();
  };
  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    if (await onSend(body)) setText('');
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="shrink-0 space-y-2 border-t border-white/[0.09] px-3 py-2.5">
      {replyTo && (
        <p className="flex items-center gap-2 ps-1 text-[12.5px] text-muted-foreground">
          <CornerDownLeft size={14} className="shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate">{L('رد على', 'Replying to')} <bdi className="font-bold text-foreground">{replyTo.name}</bdi></span>
          <button type="button" onClick={onCancelReply} aria-label={L('إلغاء الرد', 'Cancel reply')} className="grid h-9 w-9 place-items-center"><X size={15} /></button>
        </p>
      )}
      {later && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-amber-400/10 ps-3 text-[12.5px] font-bold text-amber-200">
          <span className="min-w-0 flex-1 py-2">{type === 'manga' ? L(`ذكرت الفصل ${later}، وقد يحرق على غيرك`, `You named chapter ${later}. It may spoil it for others`) : L(`ذكرت الحلقة ${later}، وقد تحرق على غيرك`, `You named episode ${later}. It may spoil it for others`)}</span>
          <button type="button" onClick={() => hide(true)} className="min-h-11 shrink-0 px-3 font-black text-amber-300">{L('إخفاء النص', 'Hide the text')}</button>
        </p>
      )}
      <div className="flex items-end gap-1.5">
        <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => hide(false)} disabled={!text.trim()} aria-label={L('إخفاء النص المحدد كحرق', 'Hide the chosen text as a spoiler')} title={L('إخفاء كحرق', 'Hide as a spoiler')}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white/75 hover:bg-white/[0.07] disabled:opacity-35"><EyeOff size={19} /></button>
        <textarea ref={area} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterToSend(send)} rows={1} maxLength={1000} dir={text ? 'auto' : undefined}
          aria-label={L('تعليقك', 'Your comment')} placeholder={name ? L(`علّق باسم ${name}`, `Comment as ${name}`) : L('اكتب تعليقك', 'Write your comment')}
          className="max-h-[132px] min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 py-2.5 text-[16px] leading-[1.4] outline-none placeholder:text-muted-foreground focus:border-primary" />
        <button type="submit" disabled={!text.trim() || busy} aria-label={L('إرسال', 'Send')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition-transform active:scale-95 disabled:opacity-40">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <SendHorizontal size={18} className="rtl:-scale-x-100" />}
        </button>
      </div>
    </form>
  );
}
