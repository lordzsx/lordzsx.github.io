import { useCallback, useEffect, useRef, useState } from 'react';
import { at } from '@/lib/social/base';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart3, Clapperboard, Eye, Flag, Heart, Image as ImageIcon, MessageCircle, MoreHorizontal, PenLine, Send, Trash2, X } from 'lucide-react';
import * as api from '@/lib/social/api';
import { announce, useLive } from '@/lib/social/live';
import { useMine } from '@/lib/social/me';
import { sendFile } from '@/lib/social/media';
import { clock, errorText, linkParts, shortNumber } from '@/lib/social/format';
import { enterToSend } from '@/lib/enterToSend';
import { formatRelativeTime } from '@/lib/relativeTime';
import { ShareSheet } from './People';
import WorkCard from './WorkCard';
import { ActionSheet, Avatar, Busy, Clip, Empty, Failed, Photo, ReportSheet, Sheet, Tabs, Viewer, field, iconBtn, plain, say, solid, useText, useTry } from './ui';

export const PAGE = 12;
/** A list of posts that remembers itself between visits. */
const kept = new Map();
export const forgetPosts = () => kept.clear();
export function useFeed(query) {
  const key = JSON.stringify(query);
  const [state, setState] = useState(() => kept.get(key) || { items: null, more: true, failed: false });
  const busy = useRef(false);
  const put = useCallback((change) => setState((s) => { const next = { ...s, ...change(s) }; if (next.items) kept.set(key, next); return next; }), [key]);
  const load = useCallback(async (before) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const rows = await api.feed({ ...JSON.parse(key), before, limit: PAGE });
      put((s) => ({ items: before ? [...s.items, ...rows.filter((r) => !s.items.some((x) => x.id === r.id))] : rows, more: rows.length === PAGE, failed: false }));
    } catch { put(() => ({ failed: true })); } finally { busy.current = false; }
  }, [key, put]);
  useEffect(() => { load(); }, [load]);
  const patch = useCallback((id, change) => put((s) => ({ items: s.items.map((x) => (x.id === id ? { ...x, ...change } : x)) })), [put]);
  const drop = useCallback((id) => put((s) => ({ items: s.items.filter((x) => x.id !== id) })), [put]);
  const next = useCallback(() => { const last = state.items?.at(-1); if (last && state.more) load(last.created_at); }, [state, load]);
  return { ...state, reload: load, next, patch, drop };
}
/** Calls `onReach` when the reader gets near the end. */
export function End({ onReach, on }) {
  const el = useRef(null);
  const go = useRef(onReach); go.current = onReach;
  useEffect(() => {
    if (!on) return undefined;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && go.current(), { rootMargin: '800px' });
    io.observe(el.current);
    return () => io.disconnect();
  }, [on]);
  return <div ref={el}>{on && <Busy className="py-6" />}</div>;
}
export function useLike(post, patch) {
  const L = useText();
  return async (force) => {
    const on = force ?? !post.liked;
    if (on === post.liked) return;
    patch({ liked: on, likes: post.likes + (on ? 1 : -1) });
    try { await api.like(post.id, on); } catch (e) { patch({ liked: !on, likes: post.likes }); say(errorText(e, L.lang)); }
  };
}

/** Menu, report, delete, stats and sharing of one post; both the feed and the reels use it. */
export function PostTools({ post, open, onClose, onDrop }) {
  const L = useText();
  const me = useMine();
  const [run] = useTry();
  const [reporting, setReporting] = useState(null);
  const [stats, setStats] = useState(null);
  const [sure, setSure] = useState(false);
  const mine = post.author_id === me?.user_id;
  return <>
    <ActionSheet open={open} onClose={onClose} title={post.kind === 'reel' ? L('الريلز', 'Reel') : L('المنشور', 'Post')} actions={mine ? [
      { Icon: BarChart3, label: L('الإحصاءات', 'Stats'), run: () => run(async () => setStats(await api.postStats(post.id))) },
      { Icon: Trash2, label: L('حذف', 'Delete'), danger: true, run: () => setSure(true) },
    ] : [{ Icon: Flag, label: L('إبلاغ', 'Report'), run: () => setReporting({ kind: 'post', target: post.author_id, item: post.id }) }]} />
    <Sheet open={sure} onClose={() => setSure(false)} title={L('حذف المنشور؟', 'Delete this post?')}>
      <div className="px-5 pb-5"><button type="button" className={`${solid} w-full`} onClick={() => run(async () => { await api.deletePost(post); setSure(false); onDrop?.(post.id); say(L('حُذف', 'Deleted')); })}>{L('حذف', 'Delete')}</button></div>
    </Sheet>
    <Sheet open={!!stats} onClose={() => setStats(null)} title={L('الإحصاءات', 'Stats')}>
      {stats && <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-5 pb-6">
        {[[L('المشاهدون', 'Viewers'), shortNumber(stats.views)], [L('الإعجابات', 'Likes'), shortNumber(stats.likes)], [L('التعليقات', 'Comments'), shortNumber(stats.comments)],
          ...(post.kind === 'reel' ? [[L('وقت المشاهدة', 'Watch time'), watchTime(stats.watch_ms, L)], [L('متوسط المشاهدة', 'Average watch'), clock(stats.avg_ms / 1000)], [L('أكملوه للنهاية', 'Watched to the end'), shortNumber(stats.completed)]] : []),
        ].map(([k, v]) => <div key={k}><dt className="text-[12.5px] text-muted-foreground">{k}</dt><dd className="text-[21px] font-black tabular-nums">{v}</dd></div>)}
      </dl>}
    </Sheet>
    <ReportSheet what={reporting} onClose={() => setReporting(null)} />
  </>;
}
export function watchTime(ms, L) {
  const min = Math.round(ms / 60000);
  if (min < 1) return L(`${Math.round(ms / 1000)} ثانية`, `${Math.round(ms / 1000)} s`);
  if (min < 60) return L(`${min} دقيقة`, `${min} min`);
  return L(`${(min / 60).toFixed(1)} ساعة`, `${(min / 60).toFixed(1)} h`);
}

export function PostCard({ post, onPatch, onDrop, openComments = false }) {
  const L = useText();
  const [menu, setMenu] = useState(false);
  const [talk, setTalk] = useState(openComments);
  const [share, setShare] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [full, setFull] = useState(false);
  const patch = (change) => onPatch(post.id, change);
  const like = useLike(post, patch);
  const seen = useRef(null);
  const me = useMine();
  // A post counts as seen once it has been on screen for a second.
  useEffect(() => {
    if (post.kind === 'reel' || post.author_id === me?.user_id) return undefined;
    let t;
    const io = new IntersectionObserver(([e]) => { clearTimeout(t); if (e.isIntersecting) t = setTimeout(() => { io.disconnect(); viewed(post.id); }, 1000); }, { threshold: 0.6 });
    io.observe(seen.current);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [post.id, post.kind, post.author_id, me?.user_id]);
  const long = post.body.length > 320 && !full;
  const media = post.media || [];
  return (
    <article className="border-b border-white/[0.09] pb-2 pt-3">
      <header className="flex items-center gap-3 px-4 md:px-1">
        <Link to={at(`/u/${post.author.handle}`)} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar person={post.author} size={42} />
          <span className="min-w-0"><span dir="auto" className="block truncate text-start text-[14.5px] font-black">{post.author.display_name}</span><time className="block text-[12.5px] text-muted-foreground">{formatRelativeTime(post.created_at, L.lang)}</time></span>
        </Link>
        <button type="button" onClick={() => setMenu(true)} aria-label={L('خيارات', 'Options')} className={iconBtn}><MoreHorizontal size={19} /></button>
      </header>
      <div ref={seen}>
        {post.body && <p dir="auto" className="selectable whitespace-pre-wrap break-words px-4 pt-2 text-[15px] leading-[1.75] md:px-1">
          {linkParts(long ? `${post.body.slice(0, 300)}…` : post.body).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-2">{p.href}</a> : p.text))}
          {long && <button type="button" onClick={() => setFull(true)} className="ms-1 font-bold text-muted-foreground">{L('المزيد', 'more')}</button>}
        </p>}
        {post.work && <div className="px-4 pt-3 md:px-1"><WorkCard work={post.work} large /></div>}
        {media.length > 0 && <div className={`social-strip mt-3 ${media.length > 1 ? 'is-many' : ''}`}>
          {post.kind === 'reel' ? <Link to={at(`/reels/${post.id}`)} aria-label={L('تشغيل الريلز', 'Play reel')} className="relative block"><Photo item={{ ...media[0], path: media[0].poster }} className="max-h-[70dvh] md:rounded-2xl" /><Clapperboard size={26} className="absolute end-3 top-3 text-white drop-shadow" /></Link>
            : media.map((m) => (m.type === 'video' ? <Clip key={m.path} item={m} className="max-h-[70dvh] w-full md:rounded-2xl" /> : <Photo key={m.path} item={m} onClick={setPhoto} alt={L('صورة، اضغط للتكبير', 'Photo, press to enlarge')} className="max-h-[70dvh] w-full md:rounded-2xl" />))}
        </div>}
      </div>
      <footer className="flex items-center gap-1 px-2 pt-1 md:px-0">
        <button type="button" onClick={() => like()} aria-pressed={post.liked} aria-label={L('إعجاب', 'Like')} className={`flex h-11 items-center gap-2 rounded-full px-3 text-[13.5px] font-bold tabular-nums ${post.liked ? 'text-[#ff3b5c]' : ''}`}><Heart size={21} fill={post.liked ? 'currentColor' : 'none'} />{post.likes > 0 && shortNumber(post.likes)}</button>
        <button type="button" onClick={() => setTalk(true)} aria-label={L('التعليقات', 'Comments')} className="flex h-11 items-center gap-2 rounded-full px-3 text-[13.5px] font-bold tabular-nums"><MessageCircle size={21} />{post.comments > 0 && shortNumber(post.comments)}</button>
        <button type="button" onClick={() => setShare(post)} aria-label={L('إرسال لصديق', 'Send to a friend')} className={iconBtn}><Send size={20} className="rtl:-scale-x-100" /></button>
        {post.views > 0 && <span className="ms-auto flex items-center gap-1.5 px-3 text-[12.5px] tabular-nums text-muted-foreground"><Eye size={15} />{shortNumber(post.views)}</span>}
      </footer>
      <PostTools post={post} open={menu} onClose={() => setMenu(false)} onDrop={onDrop} />
      <Comments post={talk ? post : null} onClose={() => setTalk(false)} onCount={(n) => patch({ comments: Math.max(0, post.comments + n) })} />
      <ShareSheet post={share} onClose={() => setShare(null)} />
      <Viewer url={photo} onClose={() => setPhoto(null)} />
    </article>
  );
}
const seenNow = new Set();
const viewed = (id) => { if (seenNow.has(id)) return; seenNow.add(id); api.watch(id, 0, false).catch(() => {}); };

export function Comments({ post, onClose, onCount }) {
  const L = useText();
  const me = useMine();
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [reporting, setReporting] = useState(null);
  const [run, busy] = useTry();
  const id = post?.id;
  const load = useCallback(() => { if (id) api.comments(id).then((r) => { setRows(r); setFailed(false); }, () => setFailed(true)); }, [id]);
  useEffect(() => { setRows(null); setText(''); load(); }, [load]);
  const add = () => { const body = text.trim(); if (!body) return; run(async () => { const row = await api.addComment(id, body); setRows((r) => [{ ...row, author: me }, ...(r || [])]); setText(''); onCount(1); }); };
  return <>
    <Sheet open={!!post} onClose={onClose} title={L('التعليقات', 'Comments')} tall>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        {failed ? <Failed onRetry={load} /> : !rows ? <Busy /> : !rows.length ? <Empty title={L('لا تعليقات بعد', 'No comments yet')} />
          : <ul className="space-y-4 pb-4">{rows.map((c) => (
            <li key={c.id} className="flex gap-3">
              <Link to={at(`/u/${c.author.handle}`)} onClick={onClose}><Avatar person={c.author} size={36} /></Link>
              <div className="min-w-0 flex-1"><p className="text-[13px]"><b dir="auto">{c.author.display_name}</b> <time className="ms-1 text-[12px] text-muted-foreground">{formatRelativeTime(c.created_at, L.lang)}</time></p><p dir="auto" className="selectable whitespace-pre-wrap break-words text-start text-[14.5px] leading-relaxed">{c.body}</p></div>
              {c.user_id === me?.user_id || post?.author_id === me?.user_id
                ? <button type="button" aria-label={L('حذف التعليق', 'Delete comment')} className={iconBtn} onClick={() => run(async () => { await api.deleteComment(c.id); setRows((r) => r.filter((x) => x.id !== c.id)); onCount(-1); })}><Trash2 size={16} /></button>
                : <button type="button" aria-label={L('إبلاغ عن التعليق', 'Report comment')} className={iconBtn} onClick={() => setReporting({ kind: 'comment', target: c.user_id, item: c.id })}><Flag size={15} /></button>}
            </li>
          ))}</ul>}
      </div>
      <div className="flex shrink-0 items-end gap-2 border-t border-white/[0.1] p-3">
        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterToSend(add)} maxLength={500} dir="auto" placeholder={L('أضف تعليقًا', 'Add a comment')} aria-label={L('أضف تعليقًا', 'Add a comment')} className={`${field} max-h-28 resize-none !rounded-[22px] py-[9px] leading-6`} />
        <button type="button" onClick={add} disabled={!text.trim() || busy} aria-label={L('إرسال', 'Send')} className={`${iconBtn} !bg-primary !text-primary-foreground`}><Send size={18} className="rtl:-scale-x-100" /></button>
      </div>
    </Sheet>
    <ReportSheet what={reporting} onClose={() => setReporting(null)} />
  </>;
}

export function Composer({ open, start = 'post', onClose, onPosted }) {
  const L = useText();
  const me = useMine();
  const [kind, setKind] = useState(start);
  const reel = kind === 'reel';
  const single = kind !== 'post';
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]); // { file, url }
  const [progress, setProgress] = useState(0);
  const [run, busy] = useTry();
  const pick = useRef(null);
  useEffect(() => { if (open) setKind(start); }, [open, start]);
  const clear = () => { files.forEach((f) => URL.revokeObjectURL(f.url)); setFiles([]); };
  const add = (list) => {
    const good = [...list].filter((f) => (reel ? f.type.startsWith('video/') : /^(image|video)\//.test(f.type)));
    if (!good.length) { say(reel ? L('اختر مقطع فيديو', 'Choose a video') : L('اختر صورة أو مقطعًا', 'Choose a photo or clip')); return; }
    const next = good.map((file) => ({ file, url: URL.createObjectURL(file) }));
    if (single) { clear(); setFiles(next.slice(0, 1)); } else setFiles((now) => [...now, ...next].slice(0, 4));
  };
  const ready = single ? files.length === 1 : body.trim() || files.length;
  const post = () => run(async () => {
    const media = [];
    try {
      for (const [i, f] of files.entries()) media.push(await sendFile(f.file, `post/${me.user_id}`, { reel: single, onProgress: (p) => setProgress((i + p) / files.length) }));
      const row = { id: crypto.randomUUID(), kind, body: body.trim(), media };
      await api.addPost(row);
      clear(); setBody(''); onClose(); onPosted?.(row); say(L('نُشر', 'Posted'));
    } catch (e) { await api.removeFiles(media.flatMap((m) => [m.path, m.poster])); throw e; } finally { setProgress(0); }
  });
  return (
    <Sheet open={open} onClose={() => { if (!busy) onClose(); }} title={L('نشر جديد', 'New post')}>
      <div className="space-y-3 overflow-y-auto px-5 pb-5">
        <Tabs label={L('النوع', 'Type')} value={kind} onChange={(v) => { if (busy) return; clear(); setKind(v); }} items={[{ id: 'story', text: L('قصة', 'Story') }, { id: 'post', text: L('منشور', 'Post') }, { id: 'reel', text: L('ريلز', 'Reel') }]} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={enterToSend(() => { if (ready && !busy) post(); })} rows={single ? 2 : 4} maxLength={single ? 300 : 2000} dir="auto" placeholder={single ? L('وصف قصير (اختياري)', 'Short caption (optional)') : L('بماذا تفكر؟', 'What is on your mind?')} aria-label={L('النص', 'Text')} className={`${field} resize-none py-3 leading-7`} />
        {files.length > 0 && <div className="flex gap-2 overflow-x-auto">{files.map((f) => (
          <div key={f.url} className="relative h-36 w-28 shrink-0 overflow-hidden rounded-xl bg-black">
            {f.file.type.startsWith('video/') ? <video src={f.url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={f.url} alt="" className="h-full w-full object-cover" />}
            {!busy && <button type="button" onClick={() => { URL.revokeObjectURL(f.url); setFiles((all) => all.filter((x) => x !== f)); }} aria-label={L('إزالة', 'Remove')} className="absolute end-0 top-0 grid h-11 w-11 place-items-center"><span className="grid h-7 w-7 place-items-center rounded-full bg-black/70"><X size={15} /></span></button>}
          </div>))}</div>}
        <input ref={pick} type="file" hidden multiple={!single} accept={reel ? 'video/*' : 'image/*,video/*'} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => pick.current.click()} className={plain}>{reel ? <Clapperboard size={17} /> : <ImageIcon size={17} />}{reel ? L('اختر مقطعًا', 'Choose a clip') : L('صورة أو مقطع', 'Photo or clip')}</button>
          <button type="button" disabled={!ready || busy} onClick={post} className={`${solid} flex-1`}>{busy ? (progress > 0 ? `${Math.round(progress * 100)}%` : L('جارٍ النشر…', 'Posting…')) : L('نشر', 'Post')}</button>
        </div>
        <p className="text-[12.5px] text-muted-foreground">{kind === 'story' && `${L('تختفي بعد 24 ساعة.', 'Disappears after 24 hours.')} `}{single && `${L('المقطع حتى 90 ثانية، ونصغّره على جهازك قبل الإرسال.', 'Clips up to 90 seconds; your device shrinks them before sending.')} `}{ me?.is_private ? L('يراه من قبلت متابعتهم فقط.', 'Only followers you accepted will see it.') : L('يراه كل أعضاء التواصل.', 'Every social member can see it.')}</p>
      </div>
    </Sheet>
  );
}

export default function Feed() {
  const L = useText();
  const [scope, setScope] = useState(() => sessionStorage.getItem('zord_social_scope') || 'home');
  const pickScope = (v) => { sessionStorage.setItem('zord_social_scope', v); setScope(v); };
  return (
    <div className="mx-auto max-w-[620px]">
      <Tabs label={L('المنشورات', 'Posts')} value={scope} onChange={pickScope} items={[{ id: 'home', text: L('من تتابعهم', 'Following') }, { id: 'explore', text: L('استكشاف', 'Explore') }]} />
      <FeedList key={scope} scope={scope} onExplore={() => pickScope('explore')} />
    </div>
  );
}
function FeedList({ scope, onExplore }) {
  const L = useText();
  const f = useFeed({ scope });
  useLive('posted', () => { forgetPosts(); f.reload(); });
  const [writing, setWriting] = useState(false);
  return <>
    <button type="button" onClick={() => setWriting(true)} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-2xl bg-white/[0.06] px-4 text-start text-[14.5px] text-muted-foreground"><PenLine size={18} />{L('اكتب منشورًا أو انشر ريلز أو قصة', 'Write a post, share a reel or a story')}</button>
    <div className="-mx-4 md:mx-0">
      {!f.items ? (f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />) : !f.items.length ? (
        <Empty title={scope === 'home' ? L('لا منشورات ممن تتابعهم بعد', 'Nothing from people you follow yet') : L('لا منشورات عامة بعد', 'No public posts yet')} note={L('كن أول من ينشر.', 'Be the first to post.')}>
          {scope === 'home' && <button type="button" className={plain} onClick={onExplore}>{L('استكشاف', 'Explore')}</button>}
        </Empty>
      ) : f.items.map((p) => <PostCard key={p.id} post={p} onPatch={f.patch} onDrop={f.drop} />)}
      {f.items?.length > 0 && <End on={f.more} onReach={f.next} />}
    </div>
    <Composer open={writing} onClose={() => setWriting(false)} onPosted={(row) => announce('posted', row)} />
  </>;
}

/** One post on its own page, from an alert or a shared link. */
export function PostPage({ id }) {
  const L = useText();
  const navigate = useNavigate();
  const f = useFeed({ scope: 'explore', post: id });
  if (!f.items) return f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />;
  if (!f.items.length) return <Empty title={L('المنشور غير متاح', 'This post is not available')} note={L('حُذف، أو أن الحساب خاص.', 'It was deleted, or the account is private.')} />;
  return <div className="mx-auto max-w-[620px]"><div className="-mx-4 md:mx-0"><PostCard post={f.items[0]} onPatch={f.patch} onDrop={() => { forgetPosts(); navigate(at('/feed'), { replace: true }); }} /></div></div>;
}
