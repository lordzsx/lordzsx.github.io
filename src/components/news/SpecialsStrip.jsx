import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import HScrollRow from '@/components/media/HScrollRow';
import SectionHeader from '@/components/media/SectionHeader';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

/**
 * This week's special posts from our channels: season calendars, today's
 * episodes, farewells. Written by scripts/whatsapp/specials.mjs.
 */
const FEED = 'https://raw.githubusercontent.com/lordzsx/lordzsx.github.io/channel-cards/feed.json';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
let cached = null;

async function loadSpecials() {
  if (!cached) {
    const r = await fetch(FEED);
    if (!r.ok) return [];
    const today = new Date().toDateString();
    cached = (await r.json()).filter((p) => p.image_url && Date.now() - Date.parse(p.at) < MAX_AGE_MS
      // Yesterday's episode list is of no use today.
      && (!p.slug.startsWith('today-') || new Date(p.at).toDateString() === today));
  }
  return cached;
}

export default function SpecialsStrip() {
  const { t, lang, dir } = useLang();
  const navigate = useNavigate();
  const [posts, setPosts] = useState(cached || []);
  const [open, setOpen] = useState(null);
  useBackClose(open, () => setOpen(null));

  useEffect(() => { loadSpecials().then(setPosts, () => {}); }, []);

  if (!posts.length) return null;
  const titleOf = (p) => (lang === 'en' ? p.title : p.title_ar || p.title);

  return (
    <section>
      <SectionHeader title={t('news.specials')} />
      <HScrollRow>
        {posts.map((p) => (
          <button key={p.slug} type="button" onClick={() => (p.items?.length ? setOpen(p) : navigate(p.path))}
            className="slip !w-[168px] shrink-0 text-start sm:!w-[196px]">
            <img src={p.image_url} alt="" loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
            <span className="block px-3 pb-3 pt-2.5 text-[12.5px] font-extrabold leading-[1.55] text-foreground line-clamp-2" dir="auto">{titleOf(p)}</span>
          </button>
        ))}
      </HScrollRow>

      <Sheet open={!!open} onOpenChange={(on) => { if (!on) setOpen(null); }}>
        {open && (
          <SheetContent side="bottom" dir={dir} className="mx-auto max-h-[86dvh] max-w-2xl overflow-y-auto rounded-t-2xl px-4 pb-8 pt-5">
            <SheetTitle className="pe-8 text-start text-[18px] font-black leading-normal text-foreground">{titleOf(open)}</SheetTitle>
            <SheetDescription className="sr-only">{t('news.specials')}</SheetDescription>
            <ul className="mt-3 divide-y divide-border">
              {open.items.map((item, i) => (
                <li key={`${item.path}-${i}`}>
                  <Link to={item.path} className="flex min-h-[48px] items-center gap-3 py-2 text-[13.5px] font-bold text-foreground active:opacity-70">
                    <span dir="ltr" className="w-14 shrink-0 text-start font-black tabular-nums text-primary">{item.tag}</span>
                    <span dir="ltr" className="min-w-0 flex-1 text-start leading-snug">{item.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link to={open.path} className="mt-4 flex min-h-[46px] items-center justify-center rounded-xl bg-primary text-[13.5px] font-extrabold text-primary-foreground">
              {t('news.openPage')}
            </Link>
          </SheetContent>
        )}
      </Sheet>
    </section>
  );
}
