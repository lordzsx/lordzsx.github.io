// Tags, talks about a title, and picking a title.
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Hash, MessagesSquare, PenLine, Search } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { at } from '@/lib/social/base';
import * as api from '@/lib/social/api';
import { announce } from '@/lib/social/live';
import { shortNumber, workKey } from '@/lib/social/format';
import { searchWorks } from '@/lib/social/works';
import { formatRelativeTime } from '@/lib/relativeTime';
import { isBlocked } from '@/lib/contentFilter';
import { Composer, PostList, forgetPosts } from './Posts';
import WorkCard from './WorkCard';
import { Busy, Empty, Failed, Sheet, Tabs, field, iconBtn, solid, useText } from './ui';

const allowed = (w) => w && !isBlocked({ type: w.type, section: w.type, mal_id: w.id, title: w.title });
let kept = null; // shown at once on the next visit
function useTrends() {
  const [data, setData] = useState(kept);
  const [failed, setFailed] = useState(false);
  const load = () => api.trends().then((r) => { kept = { tags: r.tags.filter((t) => !isBlocked({ title: t.tag })), works: r.works.filter((w) => allowed(w.work)) }; setData(kept); setFailed(false); }, () => setFailed(true));
  useEffect(() => { load(); }, []);
  return { data, failed, load };
}

/** Tags people use now, above the explore list. */
export function Trends() {
  const L = useText();
  const { data } = useTrends();
  if (!data?.tags.length) return null;
  return (
    <nav aria-label={L('الوسوم الرائجة', 'Trending tags')} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4" style={{ scrollbarWidth: 'none' }}>
      {data.tags.map((t) => <Link key={t.tag} to={at(`/tag/${encodeURIComponent(t.tag)}`)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-ink/[0.06] px-3.5 text-[13.5px] font-bold"><bdi><span className="text-primary">#</span>{t.tag}</bdi><span className="text-[12px] font-normal tabular-nums text-muted-foreground">{shortNumber(t.posts)}</span></Link>)}
    </nav>
  );
}

/** Titles by how much is said about them. */
export function Talks() {
  const L = useText();
  const navigate = useNavigate();
  const { data, failed, load } = useTrends();
  const [picking, setPicking] = useState(false);
  const open = (w) => { setPicking(false); navigate(at(`/talk/${workKey(w)}`), { state: { work: w } }); };
  return <>
    <button type="button" onClick={() => setPicking(true)} className={`${solid} mt-3 w-full`}><MessagesSquare size={18} />{L('ابدأ نقاشًا عن أنمي أو مانجا', 'Start a talk about an anime or manga')}</button>
    {!data ? (failed ? <Failed onRetry={load} /> : <Busy />) : !data.works.length ? <Empty Icon={MessagesSquare} title={L('لا نقاشات هذا الشهر', 'No talks this month')} note={L('اختر عملًا واكتب رأيك فيه.', 'Pick a title and say what you think.')} />
      : <ul className="mt-2">{data.works.map((r) => (
        <li key={r.key}>
          <Link to={at(`/talk/${r.key}`)} state={{ work: r.work }} className="flex items-center gap-3.5 rounded-2xl py-2.5 hover:bg-ink/[0.04]">
            {r.work.cover ? <img src={r.work.cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-[84px] w-[58px] shrink-0 rounded-lg bg-ink/[0.07] object-cover" /> : <span className="grid h-[84px] w-[58px] shrink-0 place-items-center rounded-lg bg-ink/[0.07] text-ink/50"><MessagesSquare size={20} /></span>}
            <span className="min-w-0 flex-1"><b className="line-clamp-2 text-[15px] leading-snug"><bdi>{r.work.title}</bdi></b>
              <span className="mt-1 block text-[12.5px] text-muted-foreground">{L(`المنشورات ${shortNumber(r.posts)}، التعليقات ${shortNumber(r.comments)}`, `${shortNumber(r.posts)} posts, ${shortNumber(r.comments)} comments`)}</span>
              <time className="block text-[12.5px] text-muted-foreground">{formatRelativeTime(r.last_at, L.lang)}</time></span>
          </Link>
        </li>))}</ul>}
    <Sheet open={picking} onClose={() => setPicking(false)} title={L('عن أي عمل؟', 'About which title?')} tall><WorkPicker onPick={open} /></Sheet>
  </>;
}

export function TopSort({ value, onChange, withNew = false }) {
  const L = useText();
  return <div className="mt-2"><Tabs label={L('الترتيب', 'Order')} value={value} onChange={onChange} items={withNew
    ? [{ id: 'new', text: L('الأحدث', 'Newest') }, { id: 'all', text: L('الأكثر تفاعلًا', 'Top') }]
    : [{ id: 'day', text: L('اليوم', 'Today') }, { id: 'week', text: L('هذا الأسبوع', 'This week') }, { id: 'all', text: L('كل الوقت', 'All time') }]} /></div>;
}
/** The body both pages share: write, order, read. */
function Topic({ head, ask, query, work, text }) {
  const L = useText();
  const [sort, setSort] = useState('new');
  const [writing, setWriting] = useState(false);
  return (
    <div className="mx-auto max-w-[620px]">
      {head}
      <button type="button" onClick={() => setWriting(true)} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-2xl bg-ink/[0.06] px-4 text-start text-[14.5px] text-muted-foreground"><PenLine size={18} />{ask}</button>
      <TopSort withNew value={sort} onChange={setSort} />
      <PostList key={sort} query={{ browse: true, sort, ...query }} inTalk={!!query.work} empty={<Empty title={L('لا منشورات بعد', 'No posts yet')} note={L('كن أول من يكتب.', 'Be the first to write.')} />} />
      <Composer open={writing} work={work} text={text} onClose={() => setWriting(false)} onPosted={(row) => { forgetPosts(); announce('posted', row); }} />
    </div>
  );
}
export function TagPage({ tag }) {
  const L = useText();
  if (isBlocked({ title: tag })) return <Empty title={L('هذا الوسم محجوب', 'This tag is hidden')} />;
  return <Topic query={{ tag }} text={`#${tag} `} ask={L('اكتب منشورًا بهذا الوسم', 'Write a post with this tag')} head={<h2 className="flex items-center gap-1 py-1 text-[26px] font-black leading-tight"><Hash size={26} className="shrink-0 text-primary" /><bdi className="min-w-0 break-words">{tag}</bdi></h2>} />;
}
/** Everything said about one title; `id` is its key, like anime::21. */
export function TalkPage({ id }) {
  const L = useText();
  const { state } = useLocation();
  const [work, setWork] = useState(state?.work && workKey(state.work) === id ? state.work : undefined);
  const [failed, setFailed] = useState(false);
  // Opened from an address: the title is named by what was already posted about it.
  const find = () => { setFailed(false); api.browse({ work: id, limit: 1 }).then((r) => setWork(r[0]?.work || null), () => setFailed(true)); };
  useEffect(() => { if (work === undefined) find(); }, []);
  if (work === undefined) return failed ? <Failed onRetry={find} /> : <Busy />;
  if (!work) return <Empty title={L('لا نقاشات عن هذا العمل بعد', 'Nothing said about this title yet')}><Link to={at('/feed')} className={solid}>{L('كل المنشورات', 'All posts')}</Link></Empty>;
  if (!allowed(work)) return <WorkCard work={work} />;
  return <Topic query={{ work: id }} work={work} ask={L('ما رأيك في هذا العمل؟', 'What do you think of this title?')} head={<WorkCard work={work} large />} />;
}

/** Search anime and manga by name. */
export function WorkPicker({ onPick, onBack }) {
  const L = useText();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const input = useRef(null);
  const ask = q.trim();
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    setFailed(false);
    if (ask.length < 2) { setFound(null); return undefined; }
    const stop = new AbortController();
    const t = setTimeout(() => searchWorks(ask, stop.signal).then((r) => setFound(r.filter(allowed)), (e) => { if (e.name !== 'AbortError') setFailed(true); }), 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [ask, again]);
  return (
    <div className="flex min-h-[50dvh] flex-1 flex-col overflow-hidden px-5 pb-4">
      <div className="flex items-center gap-1">
        {onBack && <button type="button" onClick={onBack} aria-label={L('رجوع', 'Back')} className={iconBtn}><ArrowRight size={20} className="ltr:rotate-180" /></button>}
        <div className="relative flex-1"><Search size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" /><input ref={input} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('اسم الأنمي أو المانجا', 'Anime or manga name')} aria-label={L('اسم الأنمي أو المانجا', 'Anime or manga name')} className={`${field} h-12 ps-11`} /></div>
      </div>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {failed ? <Failed onRetry={() => setAgain((n) => n + 1)} /> : ask.length < 2 ? <p className="py-6 text-center text-[13.5px] text-muted-foreground">{L('اكتب الاسم بالإنجليزية أو اليابانية.', 'Type the name in English or Japanese.')}</p>
          : !found ? <Busy /> : !found.length ? <Empty title={L('لا نتائج لهذا الاسم', 'No results for this name')} />
          : <ul>{found.map((w) => (
            <li key={workKey(w)}><button type="button" onClick={() => onPick(w)} className="flex min-h-[72px] w-full items-center gap-3 rounded-xl py-1.5 text-start hover:bg-ink/[0.05]">
              <img src={w.cover} alt="" loading="lazy" className="h-[62px] w-[44px] shrink-0 rounded-md bg-ink/[0.07] object-cover" />
              <span className="min-w-0"><b className="line-clamp-2 text-[14.5px] leading-snug"><bdi>{w.title}</bdi></b><span className="text-[12.5px] text-muted-foreground">{w.type === 'manga' ? L('مانجا', 'Manga') : L('أنمي', 'Anime')}{w.year ? ` · ${w.year}` : ''}</span></span>
            </button></li>))}</ul>}
      </div>
    </div>
  );
}
