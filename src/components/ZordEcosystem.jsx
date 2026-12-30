import { useLang } from '@/lib/i18n';

// The Zord sites, shown at the foot of the home and about pages. Keep it in
// step with the JSON-LD block and the plain-text page in index.source.html.
const SITES = [
  {
    name: 'My Zord',
    url: 'https://lordzsx.github.io/',
    ar: 'مكتبتك العربية لمتابعة الأنمي والمانجا وأخبارهما',
    en: 'Arabic-first anime and manga tracker with daily news',
  },
  {
    name: 'Zord Browser',
    url: 'https://zord-browser.github.io/',
    ar: 'متصفح أندرويد يحجب الإعلانات والمتعقّبين، وصفحة بداية على الويب',
    en: 'Android browser that blocks ads and trackers, plus a web start page',
  },
];

export default function ZordEcosystem() {
  const { lang } = useLang();
  const en = lang === 'en';
  return (
    <footer className="mt-10 border-t border-border/40 pt-6">
      <h2 className="text-base font-black text-foreground">{en ? 'Zord Ecosystem' : 'منظومة Zord'}</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {SITES.map((s) => (
          <li key={s.url}>
            <a href={s.url} rel="noopener" className="block h-full rounded-2xl border border-border/40 bg-card p-4 transition-colors hover:border-primary/40">
              <span className="block text-sm font-black text-foreground">{s.name}</span>
              <span className="mt-1 block text-xs leading-6 text-muted-foreground">{en ? s.en : s.ar}</span>
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
