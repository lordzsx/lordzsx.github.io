import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, RefreshCw, Newspaper } from 'lucide-react';

const FEEDS = [
  { name: 'Anime News Network', url: 'https://www.animenewsnetwork.com/all/rss.xml' },
  { name: 'Crunchyroll News', url: 'https://www.crunchyroll.com/newsfeed/rss' },
  { name: 'كونايو', url: 'https://x.com/kunaiu_app' },
];

async function fetchFeed(feed) {
  if (feed.url.startsWith('https://x.com')) {
    return [{
      id: 'kunaiu-x',
      source: 'كونايو',
      title: 'تابع أحدث أخبار كونايو والفعاليات',
      description: 'أحدث تحديثات كونايو للأنمي والمانجا والفعاليات والمسابقات.',
      link: feed.url,
      date: '',
    }];
  }
  const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(feed.url)}`);
  if (!res.ok) throw new Error(feed.name);
  const xml = await res.text();
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return [...doc.querySelectorAll('item')].map((node, index) => ({
    id: `${feed.name}-${node.querySelector('guid')?.textContent || index}`,
    source: feed.name,
    title: node.querySelector('title')?.textContent?.trim() || '',
    description: node.querySelector('description')?.textContent?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || '',
    link: node.querySelector('link')?.textContent?.trim() || '',
    date: node.querySelector('pubDate')?.textContent || '',
  }));
}

export default function News() {
  const [items, setItems] = useState([]);
  const [visible, setVisible] = useState(12);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [source, setSource] = useState('الكل');
  const [readIds, setReadIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('myzord_news_read') || '[]')); } catch { return new Set(); }
  });
  const loaderRef = useRef(null);

  const load = async (bypassCache = false) => {
    setLoading(true);
    setError('');
    try {
      const cached = sessionStorage.getItem('myzord_news_v1');
      if (!bypassCache && cached) {
        setItems(JSON.parse(cached));
        setLoading(false);
        return;
      }
      const results = await Promise.allSettled(FEEDS.map(fetchFeed));
      const news = results.filter(r => r.status === 'fulfilled').flatMap(r => r.value);
      news.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (!news.length) throw new Error('لا توجد أخبار متاحة حالياً');
      sessionStorage.setItem('myzord_news_v1', JSON.stringify(news));
      setItems(news);
    } catch (err) {
      setError(err.message || 'تعذّر تحميل الأخبار');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!loaderRef.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) setVisible(v => v + 12);
    }, { rootMargin: '400px' });
    observer.observe(loaderRef.current);
    return () => observer.disconnect();
  }, [loading]);

  return (
    <div className="min-h-screen px-3 py-4 pb-28 lg:pb-10" dir="rtl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-black flex items-center gap-2"><Newspaper size={20} className="text-primary" /> الأخبار</h1>
          <p className="text-[11px] text-muted-foreground mt-1">آنيمي · مانجا · كونايو</p>
        </div>
        <button onClick={() => load(true)} className="w-10 h-10 rounded-xl border border-border/40 bg-muted/20 flex items-center justify-center" aria-label="تحديث الأخبار">
          <RefreshCw size={16} className={loading ? 'animate-spin text-primary' : 'text-muted-foreground'} />
        </button>
      </div>

      {loading && <div className="py-16 flex justify-center"><Loader2 size={24} className="animate-spin text-primary" /></div>}
      {error && <p className="py-12 text-center text-xs text-orange-400">{error}</p>}

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-3">
        {['الكل', 'كونايو', 'Anime News Network', 'Crunchyroll News'].map(name => (
          <button key={name} onClick={() => { setSource(name); setVisible(12); }}
            className={`zord-card-hit flex-shrink-0 px-3.5 rounded-full border text-xs font-black ${source === name ? 'bg-neon text-primary-foreground border-neon' : 'bg-muted/20 text-muted-foreground border-border/40'}`}>
            {name}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {items.filter(item => source === 'الكل' || item.source === source).slice(0, visible).map(item => (
          <article key={item.id} onClick={() => {
            setReadIds(prev => {
              const next = new Set(prev).add(item.id);
              try { localStorage.setItem('myzord_news_read', JSON.stringify([...next])); } catch {}
              return next;
            });
          }} className={`rounded-2xl border p-4 transition-colors ${readIds.has(item.id) ? 'border-border/20 bg-card/70' : 'border-primary/20 bg-card'}`}>
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="text-[10px] font-black text-primary">{item.source}{readIds.has(item.id) ? ' • تمت القراءة' : ''}</span>
              {item.date && <time className="text-[9px] text-muted-foreground">{new Date(item.date).toLocaleDateString('ar')}</time>}
            </div>
            <h2 className="text-sm font-black leading-relaxed">{item.title}</h2>
            {item.description && <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground line-clamp-3">{item.description}</p>}
            {item.link && (
              <a href={item.link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-[10px] font-black text-primary">
                فتح الخبر <ExternalLink size={11} />
              </a>
            )}
          </article>
        ))}
      </div>
      {visible < items.length && <div ref={loaderRef} className="h-20" />}
    </div>
  );
}
