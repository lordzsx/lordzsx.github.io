import { useCallback, useEffect, useRef, useState } from 'react';
import { at } from '@/lib/social/base';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, MessageCircle, MoreHorizontal, Play, Plus, Send, Volume2, VolumeX } from 'lucide-react';
import * as api from '@/lib/social/api';
import { useMine } from '@/lib/social/me';
import { shortNumber } from '@/lib/social/format';
import { ShareSheet } from './People';
import { Comments, Composer, PostTools, forgetPosts, Words, useFeed, useLike } from './Posts';
import { Avatar, Busy, Empty, Failed, solid, useFile, useText } from './ui';

let quiet = false; // the reader's own choice, for this visit
export default function Reels({ first, author }) {
  const L = useText();
  const navigate = useNavigate();
  const f = useFeed({ scope: author || 'explore', kind: 'reel' });
  const [start, setStart] = useState(first ? undefined : null);
  const [active, setActive] = useState(null);
  const [muted, setMuted] = useState(quiet);
  const [held, setHeld] = useState(false); // the browser wants a touch before it allows sound
  const [writing, setWriting] = useState(false);
  const box = useRef(null);
  useEffect(() => { if (first) api.feed({ scope: 'explore', post: first }).then((r) => setStart(r[0] || null), () => setStart(null)); }, [first]);
  const items = f.items && start !== undefined ? [...(start ? [start] : []), ...f.items.filter((p) => p.id !== start?.id)] : null;
  const patch = (id, change) => { if (start?.id === id) setStart((s) => ({ ...s, ...change })); f.patch(id, change); };
  const drop = (id) => { if (start?.id === id) setStart(null); f.drop(id); };
  const count = items?.length || 0;
  const next = useRef(f.next); next.current = f.next;
  useEffect(() => {
    if (!count) return undefined;
    const io = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { setActive(e.target.dataset.id); if (Number(e.target.dataset.n) >= count - 3) next.current(); } }), { root: box.current, threshold: 0.6 });
    box.current.querySelectorAll('[data-id]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [count]);
  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('[data-zord-overlay]') || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) { e.preventDefault(); box.current?.scrollBy({ top: step * box.current.clientHeight, behavior: 'smooth' }); }
      if (e.key === 'm') sound();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const sound = () => { setHeld(false); quiet = !muted; setMuted(quiet); };
  const hold = useCallback(() => { setHeld(true); setMuted(true); }, []);
  const release = (e) => {
    if (!held || e.target.closest('[data-sound]')) return;
    setHeld(false); setMuted(false);
    if (e.target.tagName === 'VIDEO') e.stopPropagation(); // this touch only asked for sound
  };
  const pos = items?.findIndex((p) => p.id === active) ?? -1;
  return (
    <div dir={L.dir} onClickCapture={release} className="on-dark fixed inset-0 z-[30] bg-black font-cairo text-white">
      <div className="absolute inset-x-0 top-0 z-20 flex items-center bg-gradient-to-b from-black/60 to-transparent px-2 pb-6" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        <button type="button" onClick={() => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(at(), { replace: true }))} aria-label={L('رجوع', 'Back')} className="grid h-12 w-12 place-items-center"><ArrowRight size={23} className="ltr:rotate-180" /></button>
        <h1 className="flex-1 text-[18px] font-black">{L('ريلز', 'Reels')}</h1>
        <button type="button" data-sound onClick={sound} aria-pressed={muted} aria-label={muted ? L('تشغيل الصوت', 'Sound on') : L('كتم الصوت', 'Sound off')} className="grid h-12 w-12 place-items-center">{muted ? <VolumeX size={21} /> : <Volume2 size={21} />}</button>
        <button type="button" onClick={() => setWriting(true)} aria-label={L('نشر ريلز', 'New reel')} className="grid h-12 w-12 place-items-center"><Plus size={24} /></button>
      </div>
      {held && count > 0 && <p role="status" className="pointer-events-none absolute inset-x-0 z-20 mx-auto flex w-fit items-center gap-2 rounded-full bg-black/65 px-4 py-2 text-[13.5px] font-bold" style={{ top: 'calc(var(--safe-top) + 64px)' }}><VolumeX size={17} />{L('اضغط الشاشة لتشغيل الصوت', 'Tap for sound')}</p>}
      {!items ? <div className="grid h-full place-items-center">{f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />}</div>
        : !items.length ? <div className="grid h-full place-items-center"><Empty title={L('لا ريلز بعد', 'No reels yet')} note={L('انشر أول مقطع قصير.', 'Share the first short clip.')}><button type="button" className={solid} onClick={() => setWriting(true)}>{L('نشر ريلز', 'New reel')}</button></Empty></div>
        : <div ref={box} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain" style={{ scrollbarWidth: 'none' }}>
            {items.map((p, i) => <Reel key={p.id} n={i} post={p} near={Math.abs(i - Math.max(pos, 0)) <= 1} active={active === p.id && !writing} muted={muted} onHold={hold} onPatch={patch} onDrop={drop} L={L} />)}
          </div>}
      <Composer open={writing} start="reel" onClose={() => setWriting(false)} onPosted={() => { forgetPosts(); f.reload(); box.current?.scrollTo({ top: 0 }); }} />
    </div>
  );
}

function Reel({ n, post, near, active, muted, onHold, onPatch, onDrop, L }) {
  const clip = post.media[0] || {};
  const me = useMine();
  const video = useRef(null);
  const bar = useRef(null);
  const [url, failed] = useFile(near ? clip.path : null);
  const [poster] = useFile(clip.poster);
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [talk, setTalk] = useState(false);
  const [share, setShare] = useState(null);
  const [burst, setBurst] = useState(0);
  const like = useLike(post, (c) => onPatch(post.id, c));
  const watched = useRef({ ms: 0, since: 0, done: false, last: 0 });
  const mine = post.author_id === me?.user_id;

  // Only seconds that really played are counted, and reported in batches.
  const settle = useCallback(() => { const w = watched.current; if (w.since) { w.ms += Date.now() - w.since; w.since = 0; } }, []);
  const report = useCallback(() => {
    const w = watched.current;
    const going = !!w.since;
    settle();
    if (!mine && w.ms > 300) { api.watch(post.id, w.ms, w.done).catch(() => {}); w.ms = 0; }
    if (going) w.since = Date.now();
  }, [post.id, mine, settle]);
  useEffect(() => {
    const v = video.current;
    if (!v || !url) return undefined;
    if (!active) { v.pause(); return undefined; }
    setPaused(false);
    v.currentTime = 0;
    v.play().catch((e) => { if (e.name !== 'NotAllowedError') return; if (!v.muted) { onHold(); v.muted = true; } v.play().catch(() => setPaused(true)); });
    const early = setTimeout(report, 3000); // a view counts even if the tab closes next
    const t = setInterval(report, 10000);
    const hide = () => { if (document.visibilityState === 'hidden') { v.pause(); report(); } else v.play().catch(() => {}); };
    document.addEventListener('visibilitychange', hide);
    return () => { clearTimeout(early); clearInterval(t); document.removeEventListener('visibilitychange', hide); report(); };
  }, [active, url, report, onHold]);
  const tap = useRef(null);
  const onTap = () => {
    if (tap.current) { clearTimeout(tap.current); tap.current = null; like(true); setBurst((b) => b + 1); return; }
    tap.current = setTimeout(() => { tap.current = null; const v = video.current; if (!v) return; if (v.paused) { v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); } }, 230);
  };
  useEffect(() => () => clearTimeout(tap.current), []);
  const act = 'flex min-h-[54px] w-[54px] flex-col items-center justify-center gap-0.5 text-[12px] font-bold tabular-nums drop-shadow';
  return (
    <section data-id={post.id} data-n={n} aria-label={post.author.display_name} className="relative mx-auto h-full w-full max-w-[calc(100dvh*9/16)] snap-start snap-always overflow-hidden">
      {near && url ? <video ref={video} src={url} poster={poster || undefined} loop playsInline muted={muted} preload="auto" onClick={onTap} className="h-full w-full object-contain"
        onPlaying={() => { watched.current.since = Date.now(); }} onPause={settle} onWaiting={settle}
        onTimeUpdate={(e) => { const v = e.currentTarget; const w = watched.current; if (bar.current && v.duration) bar.current.style.transform = `scaleX(${v.currentTime / v.duration})`; if (v.duration && (v.currentTime > v.duration * 0.95 || v.currentTime < w.last - 0.5)) w.done = true; w.last = v.currentTime; }} />
        : poster ? <img src={poster} alt="" className="h-full w-full object-contain" /> : null}
      {failed && <p className="absolute inset-0 grid place-items-center text-[14px]">{L('تعذّر تحميل المقطع', 'Could not load this clip')}</p>}
      {paused && active && <span className="pointer-events-none absolute inset-0 grid place-items-center"><Play size={62} fill="currentColor" className="opacity-80 drop-shadow-lg" /></span>}
      {burst > 0 && <span key={burst} className="social-burst"><Heart size={96} fill="currentColor" /></span>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/75 to-transparent" />
      <div className="absolute bottom-0 end-1 z-10 flex flex-col gap-1.5" style={{ paddingBottom: 'calc(var(--safe-bottom) + 20px)' }}>
        <button type="button" onClick={() => like()} aria-pressed={post.liked} aria-label={L('إعجاب', 'Like')} className={`${act} ${post.liked ? 'text-[#ff3b5c]' : ''}`}><Heart size={29} fill={post.liked ? 'currentColor' : 'none'} />{shortNumber(post.likes)}</button>
        <button type="button" onClick={() => setTalk(true)} aria-label={L('التعليقات', 'Comments')} className={act}><MessageCircle size={28} />{shortNumber(post.comments)}</button>
        <button type="button" onClick={() => setShare(post)} aria-label={L('إرسال لصديق', 'Send to a friend')} className={act}><Send size={26} className="rtl:-scale-x-100" /></button>
        <button type="button" onClick={() => setMenu(true)} aria-label={L('خيارات', 'Options')} className={act}><MoreHorizontal size={26} /></button>
      </div>
      <div className="absolute bottom-0 start-0 z-10 pe-2 ps-4" style={{ insetInlineEnd: 64, paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}>
        <Link to={at(`/u/${post.author.handle}`)} className="inline-flex max-w-full items-center gap-2.5"><Avatar person={post.author} size={40} /><b dir="auto" className="truncate text-[15px]">{post.author.display_name}</b></Link>
        {post.body && <p dir="auto" className="mt-2 line-clamp-2 text-start text-[14px] leading-relaxed"><Words text={post.body} /></p>}
        {post.views > 0 && <p className="mt-1 text-[12px] text-white/75">{L(`${shortNumber(post.views)} مشاهدة`, `${shortNumber(post.views)} views`)}</p>}
      </div>
      <span ref={bar} dir="ltr" className="absolute inset-x-0 bottom-0 z-10 h-[3px] origin-left scale-x-0 bg-primary" />
      <PostTools post={post} open={menu} onClose={() => setMenu(false)} onDrop={onDrop} />
      <Comments post={talk ? post : null} onClose={() => setTalk(false)} onCount={(c) => onPatch(post.id, { comments: Math.max(0, post.comments + c) })} />
      <ShareSheet post={share} onClose={() => setShare(null)} />
    </section>
  );
}
