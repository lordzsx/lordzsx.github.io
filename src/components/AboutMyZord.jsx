import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Compass, Library, MessageCircle, Newspaper, Sparkles } from 'lucide-react';
import { BRAND } from '@/lib/brand';

const ICONS = { library: Library, schedule: Bell, discover: Compass, news: Newspaper, chat: MessageCircle, nova: Sparkles };

const TEXT = {
  ar: { features: 'ماذا يقدّم؟', latest: 'آخر التحديثات', home: 'الصفحة الرئيسية', news: 'اقرأ الأخبار' },
  en: { features: 'What it offers', latest: 'Latest updates', home: 'Home page', news: 'Read the news' },
};

/** The three newest changes, straight from the changelog, so they follow every release. */
function LatestUpdates({ lang, title }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let on = true;
    import('@/lib/releaseHistory').then(({ RELEASE_HISTORY, localizeEntry }) => {
      const seen = new Set();
      const latest = [];
      for (const raw of RELEASE_HISTORY) {
        const entry = localizeEntry(raw, lang);
        if (!entry.summary || seen.has(entry.summary)) continue;
        seen.add(entry.summary);
        latest.push(entry);
        if (latest.length === 3) break;
      }
      if (on) setItems(latest);
    }).catch(() => { /* the page is complete without the list */ });
    return () => { on = false; };
  }, [lang]);
  if (!items.length) return null;
  return (
    <>
      <h3 className="mt-7 text-base font-black text-foreground">{title}</h3>
      <ul className="mt-2 divide-y divide-border/30">
        {items.map((entry) => (
          <li key={entry.version} className="flex items-baseline gap-3 py-3">
            <bdi className="w-14 shrink-0 rtl:text-right text-[13px] font-black text-primary">{entry.version}</bdi>
            <span className="text-sm leading-6 text-muted-foreground">{entry.summary}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** What My Zord is, in one language. `brief` leaves out the updates and links. */
export default function AboutMyZord({ lang, brief = false }) {
  const key = lang === 'en' ? 'en' : 'ar';
  const c = TEXT[key];
  const brand = BRAND[key];
  const link = 'inline-flex min-h-11 items-center rounded-full border border-border/50 px-5 text-sm font-bold text-foreground hover:border-primary/40';
  return (
    <section lang={key} dir={key === 'en' ? 'ltr' : 'rtl'} className="mt-3 rounded-2xl border border-border/40 bg-card p-5 sm:p-7">
      {brief && (
        <>
          <h2 className="text-lg font-black text-foreground">My Zord{key === 'ar' && ' (ماي زورد)'}</h2>
          <p className="mb-6 mt-2 text-sm leading-7 text-muted-foreground">{brand.intro}</p>
        </>
      )}
      <h3 className="text-base font-black text-foreground">{c.features}</h3>
      <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {brand.features.map(([id, name, text]) => {
          const Icon = ICONS[id];
          return (
            <li key={id} className="flex items-start gap-3">
              <Icon size={20} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="text-sm font-black text-foreground">{name}</p>
                <p className="mt-0.5 text-[13px] leading-6 text-muted-foreground">{text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {!brief && (
        <>
          <LatestUpdates lang={key} title={c.latest} />
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/" className={link}>{c.home}</Link>
            <Link to="/news" className={link}>{c.news}</Link>
          </div>
        </>
      )}
    </section>
  );
}
