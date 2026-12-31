import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AboutMyZord from '@/components/AboutMyZord';
import ZordEcosystem from '@/components/ZordEcosystem';
import Login from '@/pages/Login';
import InfoPages from '@/pages/InfoPages';
import { SEO_PAGES } from '@/lib/seo';
import { articleKey } from '@/lib/whatsappFormat';
import { useLang } from '@/lib/i18n';

function Headlines({ count }) {
  const { lang } = useLang();
  const [items, setItems] = useState([]);
  useEffect(() => {
    let on = true;
    fetch('/data/news.json').then((r) => r.json())
      .then((d) => { if (on) setItems((d?.articles || []).slice(0, count)); })
      .catch(() => { /* the page still works without headlines */ });
    return () => { on = false; };
  }, [count]);
  if (!items.length) return null;
  const en = lang === 'en';
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-foreground">{en ? 'Latest news' : 'آخر الأخبار'}</h2>
      <ul className="mt-3 space-y-3">
        {items.map((a) => (
          <li key={`${a.source_url}-${a.headline}`} className="rounded-2xl border border-border bg-card p-4">
            <h3 dir="auto" className="text-sm font-bold leading-7 text-foreground"><a href={`/news/${articleKey(a)}`} className="hover:text-primary">{(en && a.headline_en) || a.headline}</a></h3>
            <p dir="auto" className="mt-1 text-sm leading-7 text-muted-foreground">{(en && a.summary_en) || a.summary}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Titles that have a ready-made page (scripts/content-pages.mjs), opened as plain links. */
function Works({ type }) {
  const { lang } = useLang();
  const [items, setItems] = useState([]);
  useEffect(() => {
    let on = true;
    fetch('/data/works.json').then((r) => r.json())
      .then((d) => { if (on) setItems(d.filter((w) => !type || w.type === type)); })
      .catch(() => { /* the page still works without the list */ });
    return () => { on = false; };
  }, [type]);
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-foreground">{lang === 'en' ? 'Titles' : 'الأعمال'}</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {items.map((w) => (
          <li key={`${w.type}/${w.id}`}>
            <a href={`/discover/${w.type}/${w.id}`} dir="auto" className="block rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground hover:text-foreground">{w.title}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const WORK_LISTS = { '/anime': 'anime', '/manga': 'manga', '/discover': '' };

/**
 * What a signed-out visitor sees at a public address: the sign-in form as
 * before, then what the page is about. Staying on the address (instead of
 * moving to /login) is what lets search engines index it.
 */
export default function GuestPage({ page }) {
  const { lang, dir } = useLang();
  const about = page.path === '/about';
  const text = lang === 'en' ? ['en', 'ar'] : ['ar', 'en'];
  return (
    <div data-guest-page className="min-h-screen bg-background" dir={dir}>
      {about ? <InfoPages /> : <Login embedded />}
      <div className="mx-auto w-full max-w-2xl px-5 pb-16">
        {/* The introduction is always there in Arabic, whatever the device language. */}
        {about && lang === 'en' && <AboutMyZord lang="ar" brief />}
        {!about && (
          <>
            <h1 className="text-xl font-black leading-9 text-foreground">{page.title}</h1>
            {text.map((l) => (
              <p key={l} lang={l} dir={l === 'ar' ? 'rtl' : 'ltr'} className="mt-3 text-sm leading-7 text-muted-foreground">{page[l]}</p>
            ))}
          </>
        )}
        {(page.path === '/' || page.path === '/news') && <Headlines count={page.path === '/news' ? 20 : 5} />}
        {page.path in WORK_LISTS && <Works type={WORK_LISTS[page.path]} />}
        <nav className="mt-8 flex flex-wrap gap-2" aria-label={lang === 'en' ? 'Site sections' : 'أقسام الموقع'}>
          {SEO_PAGES.filter((p) => p.path !== page.path).map((p) => (
            <Link key={p.path} to={p.path} className="rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground hover:text-foreground">
              {p.name[lang] || p.name.ar}
            </Link>
          ))}
          {about && <Link to="/login" className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">{lang === 'en' ? 'Sign in' : 'تسجيل الدخول'}</Link>}
        </nav>
        {(about || page.path === '/') && <ZordEcosystem />}
      </div>
    </div>
  );
}
