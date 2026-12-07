import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark, Check, ExternalLink, Loader2, Newspaper, RefreshCw, Search, SlidersHorizontal, X,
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
        style={{ background: 'radial-gradient(120% 140% at 100% 0%, rgb(var(--neon-rgb) / .13), transparent 60%), hsl(var(--card))' }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black flex items-center gap-2"><Newspaper size={20} className="text-primary" /> أخبار الأنمي والمانجا</h1>
            <p className="mt-1 text-[11px] text-muted-foreground">{items.length} خبر من مصادر متعددة · تابع المصدر الأصلي للخبر الكامل</p>
          </div>
          <button onClick={() => load(true)} aria-label="تحديث الأخبار" disabled={loading}
            className="zord-card-hit w-11 rounded-xl border border-border/40 bg-muted/20 flex items-center justify-center disabled:opacity-50">
            <RefreshCw size={16} className={loading ? 'animate-spin text-primary' : 'text-muted-foreground'} />
          </button>
        </div>
        <label className="mt-4 flex h-11 items-center gap-2 rounded-2xl border border-border/50 bg-background/70 px-3">
          <Search size={15} className="text-muted-foreground" />
          <input value={query} onChange={event => { setQuery(event.target.value); setVisible(PAGE_SIZE); }}
            placeholder="ابحث في عناوين الأخبار..." className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          {query && <button onClick={() => setQuery('')} aria-label="مسح البحث"><X size={15} /></button>}
        </label>
      </header>

      <div className="mb-3 flex gap-2 overflow-x-auto no-scrollbar">
        {['الكل', 'أنمي', 'مانجا', 'صناعة'].map(value => (
          <button key={value} onClick={() => { setCategory(value); setVisible(PAGE_SIZE); }}
            className={`zord-card-hit flex-shrink-0 rounded-full border px-3.5 text-xs font-black ${category === value ? 'bg-neon text-primary-foreground border-neon' : 'bg-muted/20 border-border/40 text-muted-foreground'}`}>
            {value}
          </button>
        ))}
      </div>
      <div className="mb-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {sources.map(value => (
          <button key={value} onClick={() => { setSource(value); setVisible(PAGE_SIZE); }}
            className={`flex-shrink-0 rounded-full border px-3 h-8 text-[10px] font-bold ${source === value ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground'}`}>
            {value}
          </button>
        ))}
        <button onClick={() => setUnreadOnly(value => !value)}
          className={`flex-shrink-0 rounded-full border px-3 h-8 text-[10px] font-bold ${unreadOnly ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground'}`}>
          غير مقروءة
        </button>
        <button onClick={() => setSavedOnly(value => !value)}
          className={`flex-shrink-0 rounded-full border px-3 h-8 text-[10px] font-bold ${savedOnly ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground'}`}>
          المحفوظة
        </button>
      </div>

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

      <div className="space-y-3">
        {filteredItems.slice(0, visible).map(item => {
          const isRead = readIds.has(item.id);
          const isSaved = savedIds.has(item.id);
          return (
            <article key={item.id} className={`rounded-2xl border p-4 ${isRead ? 'border-border/30 bg-card/70' : 'border-primary/20 bg-card'}`}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="truncate text-[10px] font-black text-primary">{item.source} · {item.category}</span>
                <div className="flex shrink-0 items-center gap-2 text-[9px] text-muted-foreground">
                  {item.date && <time dateTime={item.date}>{formatAge(item.date)}</time>}
                  <button onClick={() => persistSet(setSavedIds, SAVED_KEY, item.id)} aria-label={isSaved ? 'إزالة من المحفوظات' : 'حفظ الخبر'}
                    className={`zord-card-hit flex h-8 w-8 items-center justify-center rounded-full ${isSaved ? 'text-primary' : 'text-muted-foreground'}`}>
                    {isSaved ? <Bookmark size={14} fill="currentColor" /> : <Bookmark size={14} />}
                  </button>
                </div>
              </div>
              <h2 className="text-sm font-black leading-relaxed">{item.title}</h2>
              {item.description && <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground line-clamp-3">{item.description}</p>}
              <div className="mt-3 flex items-center justify-between gap-3">
                <button onClick={() => persistSet(setReadIds, READ_KEY, item.id)}
                  className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                  {isRead ? <><Check size={12} /> مقروء</> : 'تحديد كمقروء'}
                </button>
                <a href={item.link} target="_blank" rel="noopener noreferrer"
                  onClick={() => { if (!isRead) persistSet(setReadIds, READ_KEY, item.id); }}
                  className="inline-flex items-center gap-1 text-[10px] font-black text-primary">
                  قراءة من المصدر <ExternalLink size={11} />
                </a>
              </div>
            </article>
          );
        })}
      </div>
      {visible < filteredItems.length && <div ref={loaderRef} className="h-16" />}
      {loading && items.length > 0 && <div className="flex justify-center py-5"><Loader2 size={18} className="animate-spin text-primary" /></div>}
      <div className="mt-5 text-center text-[10px] text-muted-foreground">
        الأخبار مجمّعة من RSS ومصادر عامة؛ لا يمكن ضمان تغطية كل المواقع، وقد تتوقف بعض الخلاصات مؤقتاً.
        <a href="https://x.com/kunaiu_app" target="_blank" rel="noopener noreferrer" className="mr-1 text-primary underline">كونايو على X</a>
      </div>
    </div>
  );
}
