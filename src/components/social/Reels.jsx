import { useCallback, useEffect, useRef, useState } from 'react';
import { at } from '@/lib/social/base';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, Clapperboard, Download, Heart, MessageCircle, MoreHorizontal, Music2, Play, Plus, Search, Send, Volume2, VolumeX } from 'lucide-react';
import * as api from '@/lib/social/api';
import { useMine } from '@/lib/social/me';
import { clock, shortNumber } from '@/lib/social/format';
import { FollowButton, ShareSheet } from './People';
import { Comments, Composer, PostTools, forgetPosts, Words, useFeed, useLike } from './Posts';
import { SoundSheet, TakeSheet, canTake, soundName, useSave, useWatch } from './Clips';
import { Avatar, Busy, Empty, Failed, solid, useFile, useText } from './ui';

let quiet = false; // the reader's own choice, for this visit
export default function Reels({ first, author }) {
  const L = useText();
  const navigate = useNavigate();
  const [scope, setScope] = useState('explore');
  const f = useFeed({ scope: author || scope, kind: 'reel' });
  const [start, setStart] = useState(first ? undefined : null);
  const [active, setActive] = useState(null);
  const [muted, setMuted] = useState(quiet);
  const [held, setHeld] = useState(false); // the browser wants a touch before it allows sound
  const [writing, setWriting] = useState(false);
  const box = useRef(null);
  useEffect(() => { if (first) api.feed({ scope: 'explore', post: first }).then((r) => setStart(r[0]?.kind === 'reel' ? r[0] : null), () => setStart(null)); }, [first]);
  const lead = scope === 'explore' ? start : null;
  const items = f.items && start !== undefined ? [...(lead ? [lead] : []), ...f.items.filter((p) => p.id !== lead?.id)] : null;
  const patch = (id, change) => { if (start?.id === id) setStart((s) => ({ ...s, ...change })); f.patch(id, change); };
  const drop = (id) => { if (start?.id === id) setStart(null); f.drop(id); };
  const count = items?.length || 0;
  const next = useRef(f.next); next.current = f.next;
  useEffect(() => {
    if (!count) return undefined;
    const io = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { setActive(e.target.dataset.id); if (Number(e.target.dataset.n) >= count - 3) next.current(); } }), { root: box.current, threshold: 0.6 });
    box.current.querySelectorAll('[data-id]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [count, scope]);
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
    if (e.target.closest('[data-stage]')) e.stopPropagation(); // this touch only asked for sound
  };
  const pos = items?.findIndex((p) => p.id === active) ?? -1;
  const top = 'grid h-12 w-11 shrink-0 place-items-center';
  return (
    <div dir={L.dir} onClickCapture={release} className="on-dark fixed inset-0 z-[30] bg-black font-cairo text-white">
      <div className="absolute inset-x-0 top-0 z-20 flex items-center bg-gradient-to-b from-black/65 to-transparent px-1.5 pb-6" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        <button type="button" onClick={() => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(at(), { replace: true }))} aria-label={L('رجوع', 'Back')} className={top}><ArrowRight size={23} className="ltr:rotate-180" /></button>
        {author ? <h1 className="flex-1 text-[18px] font-black">{L('ريلز', 'Reels')}</h1>
          : <div role="tablist" aria-label={L('أي ريلز', 'Which reels')} className="flex min-w-0 flex-1">{[['explore', L('ريلز', 'Reels')], ['home', L('أتابعهم', 'Following')]].map(([id, text]) => (
              <button key={id} type="button" role="tab" aria-selected={scope === id} onClick={() => { setScope(id); setActive(null); box.current?.scrollTo({ top: 0 }); }} className={`relative h-12 px-2.5 text-[16px] font-black transition-colors ${scope === id ? 'text-white after:absolute after:inset-x-3 after:bottom-1.5 after:h-[3px] after:rounded-full after:bg-primary' : 'text-white/75'}`}>{text}</button>))}</div>}
        <Link to={at('/find')} aria-label={L('بحث في الريلز والأصوات', 'Search reels and sounds')} className={top}><Search size={21} /></Link>
        <button type="button" data-sound onClick={sound} aria-pressed={muted} aria-label={muted ? L('تشغيل الصوت', 'Sound on') : L('كتم الصوت', 'Sound off')} className={top}>{muted ? <VolumeX size={21} /> : <Volume2 size={21} />}</button>
        <button type="button" onClick={() => setWriting(true)} aria-label={L('نشر ريلز', 'New reel')} className={top}><Plus size={25} /></button>
      </div>
      {held && count > 0 && <p role="status" className="pointer-events-none absolute inset-x-0 z-20 mx-auto flex w-fit items-center gap-2 rounded-full bg-black/65 px-4 py-2 text-[13.5px] font-bold" style={{ top: 'calc(var(--safe-top) + 64px)' }}><VolumeX size={17} />{L('اضغط الشاشة لتشغيل الصوت', 'Tap for sound')}</p>}
      {!items ? <div className="grid h-full place-items-center">{f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />}</div>
        : !items.length ? <div className="grid h-full place-items-center">{scope === 'home' ? <Empty Icon={Clapperboard} title={L('لا ريلز ممن تتابعهم', 'No reels from people you follow')}><button type="button" className={solid} onClick={() => setScope('explore')}>{L('كل الريلز', 'All reels')}</button></Empty>
          : <Empty Icon={Clapperboard} title={L('لا ريلز بعد', 'No reels yet')} note={L('انشر أول مقطع.', 'Share the first clip.')}><button type="button" className={solid} onClick={() => setWriting(true)}>{L('نشر ريلز', 'New reel')}</button></Empty>}</div>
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
  const slider = useRef(null);
  const [url, failed] = useFile(near ? clip.path : null);
  const [poster] = useFile(clip.poster);
  const [paused, setPaused] = useState(false);
  const [fast, setFast] = useState(false);
  const [drag, setDrag] = useState(null); // seconds, while the reader moves the bar
  const [full, setFull] = useState(false);
  const [menu, setMenu] = useState(false);
  const [talk, setTalk] = useState(false);
  const [share, setShare] = useState(null);
  const [take, setTake] = useState(null);
  const [sound, setSound] = useState(null);
  const [burst, setBurst] = useState(0);
  const like = useLike(post, (c) => onPatch(post.id, c));
  const [saved, save] = useSave(post);
  const mine = post.author_id === me?.user_id;
  const watch = useWatch(post.id, mine);
  const { report, start } = watch;

  useEffect(() => {
    const v = video.current;
    if (!v || !url) return undefined;
    if (!active) { v.pause(); return undefined; }
    setPaused(false); setFull(false);
    v.currentTime = 0;
    v.play().catch((e) => { if (e.name !== 'NotAllowedError') return; if (!v.muted) { onHold(); v.muted = true; } v.play().catch(() => setPaused(true)); });
    const end = start();
    const hide = () => { if (document.visibilityState === 'hidden') { v.pause(); report(); } else v.play().catch(() => {}); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); end(); };
  }, [active, url, start, report, onHold]);

  // One press pauses, two like, and holding plays at double speed.
  const tap = useRef(null);
  const press = useRef(null);
  const held = useRef(false);
  const onTap = () => {
    if (held.current) { held.current = false; return; }
    if (tap.current) { clearTimeout(tap.current); tap.current = null; like(true); setBurst((b) => b + 1); navigator.vibrate?.(12); return; }
    tap.current = setTimeout(() => { tap.current = null; const v = video.current; if (!v) return; if (v.paused) { v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); } }, 230);
  };
  const down = () => { held.current = false; clearTimeout(press.current); press.current = setTimeout(() => { const v = video.current; if (v && !v.paused) { held.current = true; v.playbackRate = 2; setFast(true); } }, 420); };
  const up = () => { clearTimeout(press.current); if (video.current) video.current.playbackRate = 1; setFast(false); };
  useEffect(() => () => { clearTimeout(tap.current); clearTimeout(press.current); }, []);
  const seek = (e) => { const v = video.current; if (!v?.duration) return; v.currentTime = (e.target.value / 1000) * v.duration; setDrag(v.currentTime); if (bar.current) bar.current.style.transform = `scaleX(${e.target.value / 1000})`; };
  const drop = () => setDrag(null);
  const act = 'flex min-h-[54px] w-[54px] flex-col items-center justify-center gap-0.5 text-[12px] font-bold tabular-nums drop-shadow transition-transform active:scale-90';
  const wide = clip.w && clip.h && clip.w / clip.h > 0.62;
  return (
    <section data-id={post.id} data-n={n} aria-label={post.author.display_name} className="relative mx-auto h-full w-full max-w-[calc(100dvh*9/16)] snap-start snap-always overflow-hidden">
      {near && wide && poster && <img src={poster} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-45 blur-2xl" />}
      <div data-stage onClick={onTap} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onContextMenu={(e) => e.preventDefault()} className="relative h-full w-full select-none" style={{ WebkitTouchCallout: 'none' }}>
        {near && url ? <video ref={video} src={url} poster={poster || undefined} loop playsInline muted={muted} preload={active || !(clip.dur > 90) ? 'auto' : 'metadata'} className="h-full w-full object-contain"
          onPlaying={watch.play} onPause={watch.stop} onWaiting={watch.stop}
          onTimeUpdate={(e) => { const v = e.currentTarget; watch.time(v); if (drag !== null || !v.duration) return; const at1 = v.currentTime / v.duration; if (bar.current) bar.current.style.transform = `scaleX(${at1})`; if (slider.current) slider.current.value = at1 * 1000; }} />
          : poster ? <img src={poster} alt="" className="h-full w-full object-contain" /> : null}
      </div>
      {failed && <p className="pointer-events-none absolute inset-0 grid place-items-center text-[14px]">{L('تعذّر تحميل المقطع', 'Could not load this clip')}</p>}
      {paused && active && drag === null && <span className="pointer-events-none absolute inset-0 grid place-items-center"><Play size={62} fill="currentColor" className="social-react opacity-80 drop-shadow-lg" /></span>}
      {fast && <span className="pointer-events-none absolute inset-x-0 mx-auto w-fit rounded-full bg-black/65 px-4 py-1.5 text-[14px] font-black" style={{ top: 'calc(var(--safe-top) + 66px)' }}>2×</span>}
      {burst > 0 && <span key={burst} className="social-burst"><Heart size={96} fill="currentColor" /></span>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/80 to-transparent" />
      {drag !== null && <p aria-hidden="true" dir="ltr" className="pointer-events-none absolute inset-x-0 z-10 text-center text-[26px] font-black tabular-nums drop-shadow" style={{ bottom: 'calc(var(--safe-bottom) + 64px)' }}>{clock(drag)} <span className="text-white/70">/ {clock(video.current?.duration)}</span></p>}
      <div className={`absolute bottom-0 end-1 z-10 flex flex-col gap-1 transition-opacity ${drag !== null ? 'opacity-0' : ''}`} style={{ paddingBottom: 'calc(var(--safe-bottom) + 34px)' }}>
        <button type="button" onClick={() => like()} aria-pressed={post.liked} aria-label={L('إعجاب', 'Like')} className={`${act} ${post.liked ? 'text-[#ff3b5c]' : ''}`}><Heart size={29} fill={post.liked ? 'currentColor' : 'none'} />{shortNumber(post.likes)}</button>
        <button type="button" onClick={() => setTalk(true)} aria-label={L('التعليقات', 'Comments')} className={act}><MessageCircle size={28} />{shortNumber(post.comments)}</button>
        <button type="button" onClick={save} aria-pressed={saved} aria-label={saved ? L('إزالة من المحفوظات', 'Remove from saved') : L('حفظ', 'Save')} className={`${act} ${saved ? 'text-primary' : ''}`}><Bookmark size={27} fill={saved ? 'currentColor' : 'none'} /></button>
        <button type="button" onClick={() => setShare(post)} aria-label={L('إرسال لصديق', 'Send to a friend')} className={act}><Send size={26} className="rtl:-scale-x-100" /></button>
        {canTake(post, me) && <button type="button" onClick={() => setTake(post)} aria-label={L('تنزيل', 'Download')} className={act}><Download size={27} /></button>}
        <button type="button" onClick={() => setMenu(true)} aria-label={L('خيارات', 'Options')} className={act}><MoreHorizontal size={26} /></button>
      </div>
      <div className={`absolute bottom-0 start-0 z-10 pe-2 ps-4 transition-opacity ${drag !== null ? 'opacity-0' : ''}`} style={{ insetInlineEnd: 64, paddingBottom: 'calc(var(--safe-bottom) + 34px)' }}>
        <div className="flex items-center gap-3"><Link to={at(`/u/${post.author.handle}`)} className="inline-flex min-w-0 items-center gap-2.5"><Avatar person={post.author} size={42} /><b dir="auto" className="truncate text-[15.5px]">{post.author.display_name}</b></Link>
          {!mine && !post.author.i_follow && <FollowButton person={post.author} status={null} onChange={(s) => onPatch(post.id, { author: { ...post.author, i_follow: s } })} className="!min-h-10 !px-3" />}</div>
        {post.body && <p dir="auto" onClick={() => setFull(!full)} className={`mt-2 whitespace-pre-wrap text-start text-[14px] leading-relaxed ${full ? 'max-h-[34dvh] overflow-y-auto' : 'line-clamp-2'}`}><Words text={post.body} /></p>}
        <button type="button" onClick={() => setSound(post)} className="mt-1 flex min-h-10 max-w-full items-center gap-2 text-[13px] font-bold"><span className={`social-disc ${active && !paused ? 'is-on' : ''}`}><Music2 size={13} /></span><span dir="auto" className="truncate">{soundName(post, L)}</span></button>
        {post.views > 0 && <p className="text-[12px] text-white/75">{L(`${shortNumber(post.views)} مشاهدة`, `${shortNumber(post.views)} views`)}</p>}
      </div>
      <div dir="ltr" className="social-seek absolute inset-x-0 bottom-0 z-20 h-8" style={{ marginBottom: 'var(--safe-bottom)' }}>
        <span className="absolute inset-x-0 bottom-0 bg-white/25" /><span ref={bar} className="absolute inset-x-0 bottom-0 origin-left scale-x-0 bg-primary" />
        <input ref={slider} type="range" min="0" max="1000" defaultValue="0" step="1" onInput={seek} onChange={() => {}} onPointerUp={drop} onPointerCancel={drop} onKeyUp={drop} onBlur={drop} aria-label={L('موضع التشغيل', 'Position')} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </div>
      <PostTools post={post} open={menu} onClose={() => setMenu(false)} onDrop={onDrop} />
      <Comments post={talk ? post : null} onClose={() => setTalk(false)} onCount={(c) => onPatch(post.id, { comments: Math.max(0, post.comments + c) })} />
      <ShareSheet post={share} onClose={() => setShare(null)} />
      <TakeSheet post={take} onClose={() => setTake(null)} />
      <SoundSheet post={sound} onClose={() => setSound(null)} onTake={() => setTake(post)} />
    </section>
  );
}
