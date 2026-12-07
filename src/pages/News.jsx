import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark, Check, Clock3, ExternalLink, Layers3, Loader2, Newspaper, RefreshCw, Search,
  SlidersHorizontal, Sparkles, X,
} from 'lucide-react';

const FEEDS = [
  { name: 'Anime News Network', category: 'أنمي', url: 'https://www.animenewsnetwork.com/all/rss.xml' },
  { name: 'Anime Corner', category: 'أنمي', url: 'https://animecorner.me/feed/' },
  { name: 'Crunchyroll News', category: 'أنمي', url: 'https://www.crunchyroll.com/newsfeed/rss' },
  { name: 'Manga Mogura', category: 'مانجا', url: 'https://mangamogura.com/feed/' },
  { name: 'Google News · Anime', category: 'أنمي', url: 'https://news.google.com/rss/search?q=anime+when:7d&hl=en-US&gl=US&ceid=US:en' },
  { name: 'Google News · Manga', category: 'مانجا', url: 'https://news.google.com/rss/search?q=manga+when:7d&hl=en-US&gl=US&ceid=US:en' },
  { name: 'Google News · Japan animation', category: 'صناعة', url: 'https://news.google.com/rss/search?q=Japanese+animation+industry+when:7d&hl=en-US&gl=US&ceid=US:en' },
];

const CACHE_KEY = 'myzord_news_v2';
const READ_KEY = 'myzord_news_read';
const SAVED_KEY = 'myzord_news_saved';
const PAGE_SIZE = 15;
const stripMarkup = (value = '') => value
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/\s+/g, ' ')
  .trim();

function parseXml(xml, feed) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid RSS');
  const nodes = [...doc.querySelectorAll('item, entry')];
  if (!nodes.length) throw new Error('RSS has no items');
  return nodes.map((node, index) => {
    const text = (selector) => node.querySelector(selector)?.textContent?.trim() || '';
    const linkNode = node.querySelector('link');
    const link = linkNode?.getAttribute('href') || text('link');
    const date = text('pubDate') || text('published') || text('updated');
    const guid = text('guid') || text('id') || link || `${feed.name}-${index}`;
    return {
      id: `${feed.name}:${guid}`,
      source: feed.name,
      category: feed.category,
      title: stripMarkup(text('title')),
      description: stripMarkup(text('description') || text('summary') || text('content')),
      image: node.querySelector('enclosure')?.getAttribute('url')
        || node.querySelector('thumbnail')?.getAttribute('url')
        || '',
      link,
      date: Number.isNaN(Date.parse(date)) ? '' : new Date(date).toISOString(),
    };
  }).filter(item => item.title && item.link);
}

function parseRssJson(data, feed) {
  if (data.status !== 'ok' || !Array.isArray(data.items)) throw new Error(data.message || 'RSS unavailable');
  return data.items.map((item, index) => ({
    id: `${feed.name}:${item.guid || item.link || index}`,
    source: feed.name,
    category: feed.category,
    title: stripMarkup(item.title || ''),
    description: stripMarkup(item.description || item.content || ''),
    image: item.thumbnail || item.enclosure?.link || '',
    link: item.link || '',
    date: Number.isNaN(Date.parse(item.pubDate || '')) ? '' : new Date(item.pubDate).toISOString(),
  })).filter(item => item.title && item.link);
}

async function fetchWithTimeout(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFeed(feed) {
  const attempts = [
    async () => {
      const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}`;
      return parseRssJson(await (await fetchWithTimeout(url)).json(), feed);
    },
    async () => parseXml(await (await fetchWithTimeout(`https://corsproxy.io/?url=${encodeURIComponent(feed.url)}`)).text(), feed),
    async () => parseXml(await (await fetchWithTimeout(`https://api.allorigins.win/raw?url=${encodeURIComponent(feed.url)}`)).text(), feed),
  ];
  let lastError;
  for (const attempt of attempts) {
    try { return await attempt(); } catch (error) { lastError = error; }
  }
  throw lastError || new Error('Feed unavailable');
}

function readSet(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); }
}

function formatAge(date) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
  if (minutes < 60) return `منذ ${minutes} د`;
  if (minutes < 1440) return `منذ ${Math.floor(minutes / 60)} س`;
  return `منذ ${Math.floor(minutes / 1440)} ي`;
}

function markRead(item, readIds, setReadIds) {
  if (readIds.has(item.id)) return;
  const next = new Set(readIds).add(item.id);
  setReadIds(next);
  try { localStorage.setItem(READ_KEY, JSON.stringify([...next])); } catch {}
}

export default function News() {
  const [items, setItems] = useState([]);
  const [failedSources, setFailedSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('الكل');
  const [category, setCategory] = useState('الكل');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [readIds, setReadIds] = useState(() => readSet(READ_KEY));
  const [savedIds, setSavedIds] = useState(() => readSet(SAVED_KEY));
  const loaderRef = useRef(null);
  const requestRef = useRef(0);

  const load = useCallback(async (force = false) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setFailedSources([]);
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (!force && cached) {
        const parsed = JSON.parse(cached);
        if (Date.now() - parsed.savedAt < 15 * 60 * 1000 && Array.isArray(parsed.items)) {
          setItems(parsed.items);
          setFailedSources(parsed.failedSources || []);
          setLoading(false);
          return;
        }
      }
      const results = await Promise.allSettled(FEEDS.map(async feed => ({
        feed,
        items: await fetchFeed(feed),
      })));
      if (requestId !== requestRef.current) return;
      const news = results
        .filter(result => result.status === 'fulfilled')
        .flatMap(result => result.value.items);
      const failed = results
        .map((result, index) => result.status === 'rejected' ? FEEDS[index].name : null)
        .filter(Boolean);
      const unique = [...new Map(news.map(item => [item.link, item])).values()]
        .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
      setItems(unique);
      setFailedSources(failed);
      if (unique.length) sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), items: unique, failedSources: failed }));
    } catch {
      if (requestId === requestRef.current) setFailedSources(FEEDS.map(feed => feed.name));
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => { requestRef.current += 1; };
  }, [load]);

  const sources = useMemo(() => ['الكل', ...new Set(items.map(item => item.source))], [items]);
  const filteredItems = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return items.filter(item => {
      if (source !== 'الكل' && item.source !== source) return false;
      if (category !== 'الكل' && item.category !== category) return false;
      if (unreadOnly && readIds.has(item.id)) return false;
      if (savedOnly && !savedIds.has(item.id)) return false;
      return !q || `${item.title} ${item.description} ${item.source}`.toLocaleLowerCase().includes(q);
    });
  }, [items, source, category, unreadOnly, savedOnly, readIds, savedIds, query]);

  useEffect(() => {
    const node = loaderRef.current;
    if (!node || visible >= filteredItems.length) return undefined;
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) setVisible(count => Math.min(count + PAGE_SIZE, filteredItems.length));
    }, { rootMargin: '350px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, filteredItems.length]);

  const persistSet = (setter, key, id) => setter(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    try { localStorage.setItem(key, JSON.stringify([...next])); } catch {}
    return next;
  });

  return (
    <div className="min-h-screen page-x py-4 pb-28 lg:pb-10" dir="rtl">
      <header className="mb-4 rounded-3xl border border-border/40 p-4"
        style={{ background: 'radial-gradient(90% 150% at 100% 0%, rgb(var(--neon-rgb) / .17), transparent 65%), radial-gradient(60% 100% at 0% 100%, rgb(34 197 94 / .06), transparent 75%), hsl(var(--card))' }}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
              <Newspaper size={21} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black">موجز الأنمي والمانجا</h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold text-emerald-300">
                  <span className={`h-1.5 w-1.5 rounded-full ${loading ? 'animate-pulse bg-amber-300' : 'bg-emerald-400'}`} />
                  {loading ? 'جارٍ التحديث' : 'آخر الأخبار'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">تغطية مختارة من مصادر أنمي ومانجا متعددة</p>
            </div>
          </div>
          <button onClick={() => load(true)} aria-label="تحديث الأخبار" disabled={loading}
            className="zord-card-hit flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border/40 bg-background/60 px-3 text-xs font-bold text-muted-foreground transition-colors hover:border-primary/30 hover:text-primary disabled:opacity-50">
            <RefreshCw size={14} className={loading ? 'animate-spin text-primary' : ''} />
            <span className="hidden sm:inline">تحديث</span>
          </button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { label: 'خبر متاح', value: items.length, icon: Newspaper },
            { label: 'مصدر نشط', value: new Set(items.map(item => item.source)).size, icon: Layers3 },
            { label: 'غير مقروء', value: items.filter(item => !readIds.has(item.id)).length, icon: Sparkles },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex min-w-0 items-center gap-2 rounded-xl border border-border/30 bg-background/35 px-3 py-2">
              <Icon size={14} className="shrink-0 text-primary/80" />
              <span className="min-w-0">
                <span className="block text-sm font-black tabular-nums">{value}</span>
                <span className="block truncate text-[9px] text-muted-foreground">{label}</span>
              </span>
            </div>
          ))}
        </div>
        <label className="mt-3 flex h-11 items-center gap-2 rounded-2xl border border-border/50 bg-background/70 px-3 transition-colors focus-within:border-primary/50">
          <Search size={15} className="text-muted-foreground" />
          <input value={query} onChange={event => { setQuery(event.target.value); setVisible(PAGE_SIZE); }}
            placeholder="ابحث في عناوين الأخبار..." className="min-w-0 flex-1 bg-transparent text-xs outline-none sm:text-sm" />
          {query && <button onClick={() => setQuery('')} aria-label="مسح البحث"><X size={15} /></button>}
        </label>
      </header>

      <section className="mb-4 rounded-2xl border border-border/30 bg-card/60 p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground">
          <SlidersHorizontal size={12} /> تصفية الأخبار
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {['الكل', 'أنمي', 'مانجا', 'صناعة'].map(value => (
            <button key={value} onClick={() => { setCategory(value); setVisible(PAGE_SIZE); }}
              className={`zord-card-hit flex h-8 shrink-0 items-center rounded-full border px-3.5 text-[10px] font-black transition-colors ${category === value ? 'border-neon bg-neon text-primary-foreground shadow-[0_0_16px_rgb(var(--neon-rgb)/.18)]' : 'border-border/40 bg-muted/20 text-muted-foreground hover:text-foreground'}`}>
              {value}
            </button>
          ))}
          <span className="mx-1 w-px shrink-0 bg-border/50" />
          {sources.map(value => (
            <button key={value} onClick={() => { setSource(value); setVisible(PAGE_SIZE); }}
              className={`flex h-8 shrink-0 items-center rounded-full border px-3 text-[10px] font-bold transition-colors ${source === value ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground hover:text-foreground'}`}>
              {value}
            </button>
          ))}
          <button onClick={() => setUnreadOnly(value => !value)}
            className={`flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[10px] font-bold ${unreadOnly ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground'}`}>
            غير مقروءة
          </button>
          <button onClick={() => setSavedOnly(value => !value)}
            className={`flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[10px] font-bold ${savedOnly ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground'}`}>
            محفوظة
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{filteredItems.length} نتيجة</span>
          <span className="inline-flex items-center gap-1"><Clock3 size={11} /> مرتبة بالأحدث</span>
        </div>
      </section>

      {failedSources.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[10px] text-amber-200/80">
          تعذّر الوصول إلى بعض الخلاصات حالياً ({failedSources.length}/{FEEDS.length}). ستبقى الأخبار المحفوظة ظاهرة؛ جرّب التحديث لاحقاً.
          <p className="mt-1 text-[9px] text-amber-100/55" dir="ltr">{failedSources.join(' · ')}</p>
        </div>
      )}
      {loading && items.length === 0 && <div className="flex justify-center py-16"><Loader2 size={24} className="animate-spin text-primary" /></div>}
      {!loading && filteredItems.length === 0 && (
        <div className="rounded-2xl border border-border/30 bg-card px-4 py-12 text-center">
          <SlidersHorizontal size={24} className="mx-auto mb-2 text-muted-foreground/50" />
          <p className="text-sm font-bold">{items.length ? 'لا توجد نتائج مطابقة' : 'تعذّر تحميل الأخبار الآن'}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">تحقق من الاتصال أو غيّر عوامل التصفية.</p>
          <button onClick={() => load(true)} className="mt-4 rounded-xl bg-primary px-4 py-2 text-xs font-black text-primary-foreground">إعادة المحاولة</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filteredItems.slice(0, visible).map((item, index) => {
          const isRead = readIds.has(item.id);
          const isSaved = savedIds.has(item.id);
          const isFeatured = index === 0;
          return (
            <article key={item.id}
              className={`group relative flex min-h-44 flex-col overflow-hidden rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-[0_12px_34px_rgb(0_0_0/.2)] ${isFeatured ? 'md:col-span-2 md:min-h-56' : ''} ${isRead ? 'border-border/30 bg-card/60' : 'border-border/40 bg-card'}`}>
              {isFeatured && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(var(--neon-rgb)/.11),transparent_58%)]" />}
              {item.image && (
                <div className={`absolute inset-y-0 left-0 w-1/3 overflow-hidden opacity-25 ${isFeatured ? 'md:w-2/5' : ''}`} aria-hidden="true">
                  <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    onError={event => { event.currentTarget.parentElement.style.display = 'none'; }} />
                  <div className="absolute inset-0 bg-gradient-to-l from-card via-card/65 to-transparent" />
                </div>
              )}
              <div className={`relative flex h-full flex-col p-4 ${isFeatured ? 'md:p-5' : ''}`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_8px_rgb(var(--neon-rgb)/.7)]" />
                    <span className="truncate text-[10px] font-black text-primary">{item.source}</span>
                    <span className="shrink-0 rounded-md border border-border/40 bg-background/40 px-1.5 py-0.5 text-[9px] text-muted-foreground">{item.category}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 text-[9px] text-muted-foreground">
                    {item.date && <time dateTime={item.date}>{formatAge(item.date)}</time>}
                    <button onClick={() => persistSet(setSavedIds, SAVED_KEY, item.id)} aria-label={isSaved ? 'إزالة من المحفوظات' : 'حفظ الخبر'}
                      className={`zord-card-hit flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-primary/10 ${isSaved ? 'text-primary' : 'text-muted-foreground'}`}>
                      {isSaved ? <Bookmark size={14} fill="currentColor" /> : <Bookmark size={14} />}
                    </button>
                  </div>
                </div>
                {isFeatured && (
                  <span className="mb-2 flex items-center gap-1 text-[9px] font-black uppercase tracking-wide text-emerald-300">
                    <Sparkles size={11} /> أبرز خبر الآن
                  </span>
                )}
                <h2 dir="auto" className={`font-black leading-relaxed ${isFeatured ? 'text-base sm:text-lg md:max-w-3xl' : 'text-sm'}`}>{item.title}</h2>
                {item.description && <p dir="auto" className={`mt-2 text-[11px] leading-relaxed text-muted-foreground ${isFeatured ? 'line-clamp-3 md:max-w-3xl' : 'line-clamp-2'}`}>{item.description}</p>}
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <button onClick={() => persistSet(setReadIds, READ_KEY, item.id)}
                    className={`inline-flex items-center gap-1 text-[10px] font-bold transition-colors ${isRead ? 'text-emerald-400' : 'text-muted-foreground hover:text-foreground'}`}>
                    {isRead ? <><Check size={12} /> تمت القراءة</> : 'تحديد كمقروء'}
                  </button>
                  <a href={item.link} target="_blank" rel="noopener noreferrer"
                    onClick={() => markRead(item, readIds, setReadIds)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[10px] font-black text-primary transition-colors hover:border-primary/40 hover:bg-primary/10">
                    اقرأ الخبر <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {visible < filteredItems.length && <div ref={loaderRef} className="h-16" />}
      {loading && items.length > 0 && <div className="flex justify-center py-5"><Loader2 size={18} className="animate-spin text-primary" /></div>}
      <div className="mx-auto mt-5 max-w-2xl text-center text-[10px] leading-relaxed text-muted-foreground">
        الأخبار مجمّعة من RSS ومصادر عامة؛ لا يمكن ضمان تغطية كل المواقع، وقد تتوقف بعض الخلاصات مؤقتاً.
        <a href="https://x.com/kunaiu_app" target="_blank" rel="noopener noreferrer" className="mr-1 text-primary underline">كونايو على X</a>
      </div>
    </div>
  );
}
