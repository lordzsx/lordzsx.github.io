// Videos, saving and downloading clips, sounds, and searching for all of them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Download, Film, Heart, MessageCircle, MoreHorizontal, Music2, Plus, Search, Send, Video as VideoIcon } from 'lucide-react';
import { at } from '@/lib/social/base';
import * as api from '@/lib/social/api';
import { useMine } from '@/lib/social/me';
import { announce } from '@/lib/social/live';
import { saveFile, saveSound } from '@/lib/social/media';
import { keepPlace, placeOf, toggleSaved, useSaved } from '@/lib/social/saves';
import { clock, errorText, fileName, fileSize, shortNumber } from '@/lib/social/format';
import { formatRelativeTime } from '@/lib/relativeTime';
import { isBlocked } from '@/lib/contentFilter';
import { FollowButton, ShareSheet } from './People';
import { Comments, Composer, End, PostCard, PostTools, Words, forgetPosts, useFeed, useLike } from './Posts';
import { Avatar, Busy, Empty, Failed, Sheet, Tabs, field, iconBtn, plain, say, solid, useFile, useText, useTry } from './ui';

export const soundName = (post, L) => post.sound || L(`الصوت الأصلي من ${post.author.display_name}`, `Original sound by ${post.author.display_name}`);
const fileOf = (post) => { const m = post.media?.[0]; return m?.type === 'video' && m.path ? m : null; };
/** May this member take the file? Its author always may. */
export const canTake = (post, me) => !!fileOf(post) && (post.can_save !== false || post.author_id === me?.user_id);

export function useSave(post) {
  const L = useText();
  const on = useSaved(post.id);
  return [on, () => toggleSaved(post.id).then((now) => say(now ? L('حُفظ في حسابك', 'Saved to your account') : L('أُزيل من المحفوظات', 'Removed from saved')), (e) => say(errorText(e, L.lang)))];
}

/** Take the clip itself, or only its sound. */
export function TakeSheet({ post, onClose }) {
  const L = useText();
  const [run, busy] = useTry();
  const [part, setPart] = useState(null);
  const clip = post && fileOf(post);
  const base = post && fileName(post.title || post.body.slice(0, 40), post.author.display_name);
  const row = 'flex min-h-[64px] w-full items-center gap-4 rounded-2xl bg-ink/[0.06] px-4 text-start active:bg-ink/[0.1] disabled:opacity-60';
  const video = () => run(async () => { await saveFile(clip.path, `${base}.${clip.path.split('.').pop()}`); say(L('بدأ التنزيل', 'Download started')); onClose(); });
  const sound = () => run(async () => {
    setPart(0);
    try { await saveSound(clip.path, fileName(post.sound || base), setPart); say(L('نُزّل الصوت', 'Sound downloaded')); onClose(); } finally { setPart(null); }
  });
  return (
    <Sheet open={!!clip} onClose={() => { if (!busy) onClose(); }} title={L('تنزيل', 'Download')}>
      {clip && <div className="space-y-2.5 px-5 pb-5">
        <button type="button" disabled={busy} onClick={video} className={row}><Film size={23} className="shrink-0 text-primary" /><span><b className="block text-[15px]">{L('الفيديو', 'The video')}</b><span className="text-[13px] text-muted-foreground">{clip.size ? fileSize(clip.size) : ''}</span></span></button>
        <button type="button" disabled={busy} onClick={sound} className={row}><Music2 size={23} className="shrink-0 text-primary" /><span className="min-w-0 flex-1"><b className="block text-[15px]">{L('الصوت فقط', 'Only the sound')}</b><span dir="auto" className="block truncate text-[13px] text-muted-foreground">{part !== null ? L(`نستخرجه على جهازك، ${Math.round(part * 100)}%`, `Taking it out on your device, ${Math.round(part * 100)}%`) : soundName(post, L)}</span></span></button>
      </div>}
    </Sheet>
  );
}
/** One sound: its name, the file, and everything made with it. */
export function SoundSheet({ post, onClose, onTake }) {
  const L = useText();
  const me = useMine();
  return (
    <Sheet open={!!post} onClose={onClose} title={L('الصوت', 'Sound')}>
      {post && <div className="px-5 pb-5">
        <div className="mb-4 flex items-center gap-4"><span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><Music2 size={28} /></span><div className="min-w-0"><p dir="auto" className="line-clamp-2 text-start text-[17px] font-black leading-snug">{soundName(post, L)}</p><p dir="auto" className="truncate text-start text-[13px] text-muted-foreground">{post.author.display_name}</p></div></div>
        <div className="flex gap-2">
          {post.sound && <Link to={at(`/sound/${encodeURIComponent(post.sound)}`)} onClick={onClose} className={`${solid} flex-1`}>{L('المقاطع بهذا الصوت', 'Clips with this sound')}</Link>}
          {canTake(post, me) && <button type="button" onClick={() => { onClose(); onTake(); }} className={`${plain} flex-1`}><Download size={17} />{L('تنزيل', 'Download')}</button>}
        </div>
      </div>}
    </Sheet>
  );
}

/** Counts only seconds that really played, and reports them in batches. */
export function useWatch(id, mine) {
  const w = useRef({ ms: 0, since: 0, done: false, last: 0 }).current;
  const stop = useCallback(() => { if (w.since) { w.ms += Date.now() - w.since; w.since = 0; } }, [w]);
  const play = useCallback(() => { stop(); w.since = Date.now(); }, [w, stop]);
  const report = useCallback(() => {
    const going = !!w.since;
    stop();
    if (!mine && w.ms > 300) { api.watch(id, w.ms, w.done).catch(() => {}); w.ms = 0; }
    if (going) w.since = Date.now();
  }, [id, mine, w, stop]);
  const time = useCallback((v) => { if (v.duration && (v.currentTime > v.duration * 0.95 || (v.loop && v.currentTime < w.last - 0.5 && w.last > v.duration * 0.9))) w.done = true; w.last = v.currentTime; }, [w]);
  /** Report soon, then every ten seconds, and on leaving. Returns what ends it. */
  const start = useCallback(() => { const early = setTimeout(report, 3000); const t = setInterval(report, 10000); return () => { clearTimeout(early); clearInterval(t); report(); }; }, [report]);
  return { play, stop, report, time, start };
}

function Thumb({ media, className = '' }) {
  const [url] = useFile(media?.poster);
  const src = media?.type === 'youtube' ? `https://i.ytimg.com/vi/${media.id}/hqdefault.jpg` : url;
  return (
    <span className={`relative block aspect-video overflow-hidden bg-ink/[0.07] ${className}`}>
      {src && <img src={src} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} loading="lazy" decoding="async" className="h-full w-full object-cover" />}
      {media?.dur > 0 && <span className="absolute bottom-2 end-2 rounded-md bg-black/80 px-1.5 text-[12.5px] font-bold tabular-nums text-white">{clock(media.dur)}</span>}
      {media?.type === 'youtube' && <span className="absolute bottom-2 end-2 rounded-md bg-black/80 px-1.5 text-[12.5px] font-bold text-white">YouTube</span>}
    </span>
  );
}
const facts = (p, L) => [p.views > 0 && L(`${shortNumber(p.views)} مشاهدة`, `${shortNumber(p.views)} views`), formatRelativeTime(p.created_at, L.lang)].filter(Boolean).join(' · ');
export function VideoCard({ post, small = false }) {
  const L = useText();
  const to = at(`/videos/${post.id}`);
  if (small) return (
    <Link to={to} className="flex gap-3 rounded-2xl active:bg-ink/[0.05]"><Thumb media={post.media[0]} className="w-[150px] shrink-0 rounded-xl" />
      <span className="min-w-0 py-0.5"><b dir="auto" className="line-clamp-2 text-start text-[14px] leading-snug">{post.title}</b><span dir="auto" className="mt-1 block truncate text-start text-[12.5px] text-muted-foreground">{post.author.display_name}</span><span className="block text-[12.5px] text-muted-foreground">{facts(post, L)}</span></span></Link>
  );
  return (
    <article>
      <Link to={to} className="block" aria-label={post.title}><Thumb media={post.media[0]} className="sm:rounded-2xl" /></Link>
      <div className="flex gap-3 px-4 pt-3 sm:px-0">
        <Link to={at(`/u/${post.author.handle}`)}><Avatar person={post.author} size={40} /></Link>
        <Link to={to} className="min-w-0 flex-1"><b dir="auto" className="line-clamp-2 text-start text-[15px] leading-snug">{post.title}</b><span dir="auto" className="block truncate text-start text-[12.5px] text-muted-foreground">{post.author.display_name}</span><span className="block text-[12.5px] text-muted-foreground">{facts(post, L)}</span></Link>
      </div>
    </article>
  );
}
const shown = (rows) => rows?.filter((p) => !isBlocked({ title: p.title || p.body }));

/** The videos page. */
export default function Videos() {
  const L = useText();
  const [tab, setTab] = useState('explore');
  const [writing, setWriting] = useState(false);
  const [fresh, setFresh] = useState(0);
  return <>
    <div className="flex items-center gap-2">
      <Link to={at('/find')} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-ink/[0.06] px-4 text-[14.5px] text-muted-foreground"><Search size={18} />{L('ابحث عن فيديو أو صوت', 'Search videos and sounds')}</Link>
      <button type="button" onClick={() => setWriting(true)} className={`${solid} !min-h-12`}><Plus size={19} />{L('نشر', 'Post')}</button>
    </div>
    <div className="mt-3"><Tabs label={L('أي فيديوهات', 'Which videos')} value={tab} onChange={setTab} items={[{ id: 'explore', text: L('الكل', 'All') }, { id: 'home', text: L('أتابعهم', 'Following') }, { id: 'saved', text: L('المحفوظة', 'Saved') }]} /></div>
    <VideoList key={tab + fresh} query={tab === 'saved' ? { saved: true, kind: 'video' } : { scope: tab, kind: 'video' }} empty={tab === 'saved'
      ? <Empty Icon={Bookmark} title={L('لا فيديوهات محفوظة', 'No saved videos')} note={L('اضغط «حفظ» تحت أي فيديو لتجده هنا.', 'Press Save under a video to find it here.')} />
      : <Empty Icon={VideoIcon} title={L('لا فيديوهات بعد', 'No videos yet')} note={L('انشر مقطعًا من جهازك أو رابطًا من يوتيوب.', 'Post a clip from your device or a YouTube link.')}><button type="button" className={solid} onClick={() => setWriting(true)}>{L('نشر فيديو', 'Post a video')}</button></Empty>} />
    <Composer open={writing} start="video" onClose={() => setWriting(false)} onPosted={(row) => { forgetPosts(); setFresh((n) => n + 1); announce('posted', row); }} />
  </>;
}
function VideoList({ query, empty }) {
  const f = useFeed(query);
  const rows = shown(f.items);
  if (!rows) return f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />;
  if (!rows.length) return empty;
  return <><div className="-mx-4 mt-4 grid gap-x-4 gap-y-6 sm:mx-0 sm:grid-cols-2 lg:grid-cols-3">{rows.map((p) => <VideoCard key={p.id} post={p} />)}</div><End on={f.more} onReach={f.next} /></>;
}

function Player({ post }) {
  const L = useText();
  const me = useMine();
  const m = post.media[0];
  const video = useRef(null);
  const [url, failed] = useFile(m.path);
  const [poster] = useFile(m.poster);
  const watch = useWatch(post.id, post.author_id === me?.user_id);
  const long = m.dur > 90;
  useEffect(() => { if (m.type === 'youtube') { if (post.author_id !== me?.user_id) api.watch(post.id, 0, false).catch(() => {}); return undefined; } return watch.start(); }, [post.id, m.type, watch.start]);
  const frame = 'aspect-video max-h-[70dvh] w-full bg-black sm:rounded-2xl';
  if (m.type === 'youtube') return <iframe title={post.title} src={`https://www.youtube-nocookie.com/embed/${m.id}?autoplay=1&playsinline=1&rel=0`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={`${frame} border-0`} />;
  if (failed) return <div className={`${frame} grid place-items-center text-[14px] text-white`}>{L('تعذّر تحميل المقطع', 'Could not load this clip')}</div>;
  if (!url) return <div className={frame} />;
  return <video ref={video} src={url} poster={poster || undefined} controls autoPlay playsInline preload="metadata" className={`${frame} object-contain`}
    onLoadedMetadata={(e) => { const from = long ? placeOf(post.id) : 0; if (from > 5 && from < e.currentTarget.duration - 8) e.currentTarget.currentTime = from; }}
    onPlaying={watch.play} onWaiting={watch.stop} onPause={(e) => { watch.stop(); if (long) keepPlace(post.id, e.currentTarget.currentTime); }} onEnded={() => { watch.stop(); keepPlace(post.id, 0); }}
    onTimeUpdate={(e) => { const v = e.currentTarget; const s = Math.floor(v.currentTime); watch.time(v); if (long && s % 5 === 0 && s !== v.kept && !v.paused) { v.kept = s; keepPlace(post.id, s); } }} />;
}
/** One video with everything around it. */
export function VideoPage({ id }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const f = useFeed({ scope: 'explore', post: id });
  const more = useFeed({ scope: 'explore', kind: 'video' });
  const [talk, setTalk] = useState(false);
  const [share, setShare] = useState(null);
  const [menu, setMenu] = useState(false);
  const [take, setTake] = useState(null);
  const [sound, setSound] = useState(null);
  const [full, setFull] = useState(false);
  const post = f.items?.[0];
  const patch = (change) => f.patch(id, change);
  if (!f.items) return f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />;
  if (!post || post.kind !== 'video' || !shown([post]).length) return <Empty title={L('الفيديو غير متاح', 'This video is not available')} note={L('حُذف، أو أن الحساب خاص.', 'It was deleted, or the account is private.')}><Link to={at('/videos')} className={solid}>{L('كل الفيديوهات', 'All videos')}</Link></Empty>;
  const next = shown(more.items)?.filter((p) => p.id !== id).slice(0, 12) || [];
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
      <div>
        <div className="-mx-4 sm:mx-0"><Player key={post.id} post={post} /></div>
        <h2 dir="auto" className="mt-4 text-start text-[19px] font-black leading-snug">{post.title}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">{facts(post, L)}</p>
        <Actions post={post} patch={patch} onTalk={() => setTalk(true)} onShare={() => setShare(post)} onTake={canTake(post, me) ? () => setTake(post) : null} onMenu={() => setMenu(true)} />
        <div className="flex items-center gap-3 border-y border-ink/[0.09] py-3">
          <Link to={at(`/u/${post.author.handle}`)} className="flex min-w-0 flex-1 items-center gap-3"><Avatar person={post.author} size={44} /><b dir="auto" className="truncate text-[15px]">{post.author.display_name}</b></Link>
          {post.author_id !== me?.user_id && <FollowButton person={post.author} status={post.author.i_follow} onChange={(s) => patch({ author: { ...post.author, i_follow: s } })} />}
        </div>
        {post.body && <p dir="auto" className="selectable mt-3 whitespace-pre-wrap break-words text-start text-[14.5px] leading-relaxed"><Words text={!full && post.body.length > 240 ? `${post.body.slice(0, 220)}…` : post.body} />{!full && post.body.length > 240 && <button type="button" onClick={() => setFull(true)} className="ms-1 font-bold text-muted-foreground">{L('المزيد', 'more')}</button>}</p>}
        {fileOf(post) && <button type="button" onClick={() => setSound(post)} className="mt-2 flex min-h-11 max-w-full items-center gap-2 text-[13.5px] font-bold text-primary"><Music2 size={16} className="shrink-0" /><span dir="auto" className="truncate">{soundName(post, L)}</span></button>}
      </div>
      {next.length > 0 && <aside className="mt-6 lg:mt-0"><h3 className="mb-3 text-[16px] font-black">{L('فيديوهات أخرى', 'More videos')}</h3><div className="space-y-3">{next.map((p) => <VideoCard key={p.id} post={p} small />)}</div></aside>}
      <PostTools post={post} open={menu} onClose={() => setMenu(false)} onDrop={() => { forgetPosts(); navigate(at('/videos'), { replace: true }); }} />
      <Comments post={talk ? post : null} onClose={() => setTalk(false)} onCount={(n) => patch({ comments: Math.max(0, post.comments + n) })} />
      <ShareSheet post={share} onClose={() => setShare(null)} />
      <TakeSheet post={take} onClose={() => setTake(null)} />
      <SoundSheet post={sound} onClose={() => setSound(null)} onTake={() => setTake(post)} />
    </div>
  );
}
function Actions({ post, patch, onTalk, onShare, onTake, onMenu }) {
  const L = useText();
  const like = useLike(post, patch);
  const [saved, save] = useSave(post);
  const chip = (on) => `flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[13.5px] font-bold tabular-nums transition-transform active:scale-95 ${on ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.07]'}`;
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-3" style={{ scrollbarWidth: 'none' }}>
      <button type="button" onClick={() => like()} aria-pressed={post.liked} className={chip(post.liked)}><Heart size={18} fill={post.liked ? 'currentColor' : 'none'} />{L('إعجاب', 'Like')}{post.likes > 0 && ` ${shortNumber(post.likes)}`}</button>
      <button type="button" onClick={onTalk} className={chip()}><MessageCircle size={18} />{L('التعليقات', 'Comments')}{post.comments > 0 && ` ${shortNumber(post.comments)}`}</button>
      <button type="button" onClick={save} aria-pressed={saved} className={chip(saved)}><Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />{saved ? L('محفوظ', 'Saved') : L('حفظ', 'Save')}</button>
      {onTake && <button type="button" onClick={onTake} className={chip()}><Download size={18} />{L('تنزيل', 'Download')}</button>}
      <button type="button" onClick={onShare} className={chip()}><Send size={17} className="rtl:-scale-x-100" />{L('إرسال', 'Send')}</button>
      <button type="button" onClick={onMenu} aria-label={L('خيارات', 'Options')} className={iconBtn}><MoreHorizontal size={20} /></button>
    </div>
  );
}

/** Reels and videos found together; reels stand, videos lie. */
export function Found({ query, empty }) {
  const f = useFeed(query);
  const rows = shown(f.items);
  if (!rows) return f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />;
  if (!rows.length) return empty;
  const reels = rows.filter((p) => p.kind === 'reel');
  const other = rows.filter((p) => p.kind === 'video');
  const posts = rows.filter((p) => p.kind === 'post');
  return <>
    {reels.length > 0 && <ul className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">{reels.map((p) => <li key={p.id}><ReelTile post={p} /></li>)}</ul>}
    {other.length > 0 && <div className="mt-5 grid gap-4 md:grid-cols-2">{other.map((p) => <VideoCard key={p.id} post={p} small />)}</div>}
    {posts.length > 0 && <div className="mx-auto max-w-[620px]">{posts.map((p) => <PostCard key={p.id} post={p} onPatch={f.patch} onDrop={f.drop} />)}</div>}
    <End on={f.more} onReach={f.next} />
  </>;
}
export function ReelTile({ post, by = '' }) {
  const L = useText();
  const [url] = useFile(post.media[0]?.poster);
  return (
    <Link to={at(`/reels/${post.id}${by}`)} aria-label={post.body?.slice(0, 60) || L('ريلز', 'Reel')} className="relative block aspect-[9/14] overflow-hidden rounded-xl bg-ink/[0.07]">
      {url && <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
      <span className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/75 to-transparent px-2 pb-1 pt-6 text-[12.5px] font-bold tabular-nums text-white"><span>{post.views > 0 && L(`${shortNumber(post.views)} مشاهدة`, `${shortNumber(post.views)} views`)}</span>{post.media[0]?.dur > 0 && <span>{clock(post.media[0].dur)}</span>}</span>
    </Link>
  );
}
/** Search reels and videos by their words, and sounds by name. */
export function Find() {
  const L = useText();
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('q') || '');
  const [ask, setAsk] = useState(q.trim());
  const [sounds, setSounds] = useState([]);
  const input = useRef(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { const t = setTimeout(() => { setAsk(q.trim()); window.history.replaceState(window.history.state, '', q.trim() ? `?q=${encodeURIComponent(q.trim())}` : window.location.pathname); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { let live = true; api.sounds(ask).then((r) => live && setSounds(r.filter((s) => !isBlocked({ title: s.sound }))), () => {}); return () => { live = false; }; }, [ask]);
  return <>
    <div className="relative"><Search size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" /><input ref={input} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} dir="auto" maxLength={80} placeholder={L('عنوان أو وصف أو اسم صوت', 'A title, caption or sound name')} aria-label={L('ابحث في الريلز والفيديو والأصوات', 'Search reels, videos and sounds')} className={`${field} h-12 ps-11`} /></div>
    {sounds.length > 0 && <section className="mt-4"><h2 className="mb-1 text-[14px] font-black">{ask ? L('أصوات', 'Sounds') : L('الأصوات الأكثر استخدامًا', 'Most used sounds')}</h2><ul className="md:grid md:grid-cols-2 md:gap-x-4">{sounds.slice(0, ask ? 6 : 12).map((s) => (
      <li key={s.sound}><Link to={at(`/sound/${encodeURIComponent(s.sound)}`)} className="flex min-h-[60px] items-center gap-3 rounded-xl active:bg-ink/[0.05]"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink/[0.08] text-primary"><Music2 size={19} /></span><span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[14.5px]">{s.sound}</b><span className="text-[12.5px] text-muted-foreground">{L(`المقاطع: ${shortNumber(s.clips)}`, `${shortNumber(s.clips)} clips`)}</span></span></Link></li>))}</ul></section>}
    {ask.length >= 2 ? <Found key={ask} query={{ clips: true, q: ask }} empty={!sounds.length && <Empty title={L('لا نتائج', 'Nothing found')} note={L('جرّب كلمة أقصر أو اسم الصوت.', 'Try a shorter word or the sound name.')} />} />
      : !sounds.length && <Empty Icon={Search} title={L('ابحث في الريلز والفيديو', 'Search reels and videos')} note={L('اكتب حرفين على الأقل.', 'Type at least two letters.')} />}
  </>;
}
export function SoundPage({ name }) {
  const L = useText();
  if (isBlocked({ title: name })) return <Empty title={L('هذا الصوت محجوب', 'This sound is hidden')} />;
  return <>
    <h2 className="flex items-center gap-4"><span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><Music2 size={28} /></span><bdi className="min-w-0 break-words text-[21px] font-black leading-snug">{name}</bdi></h2>
    <Found query={{ clips: true, sound: name }} empty={<Empty Icon={Music2} title={L('لا مقاطع بهذا الصوت', 'No clips with this sound')} />} />
  </>;
}
/** A profile's third shelf, for its owner only. */
export function Saved() {
  const L = useText();
  return <Found query={{ saved: true }} empty={<Empty Icon={Bookmark} title={L('لا محفوظات بعد', 'Nothing saved yet')} note={L('المقاطع التي تحفظها تظهر هنا لك وحدك.', 'Clips you save appear here, for you only.')} />} />;
}
