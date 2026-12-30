import { Link, useLocation } from 'react-router-dom';
import AboutMyZord from '@/components/AboutMyZord';
import CommunityLinks from '@/components/community/CommunityLinks';
import { useEffect, useMemo } from 'react';
import { Archive, BookOpen, CheckCircle2, CircleHelp, ExternalLink, FileText,
  Info, Mail, ShieldCheck, Sparkles,
} from 'lucide-react';
import { APP_RELEASE_DATE, APP_VERSION } from '@/lib/releaseNotes';
import { useLang } from '@/lib/i18n';
import { getInfoPagesContent } from '@/lib/infoPagesContent';

const UPDATED_AT_AR = '٨ ديسمبر ٢٠٢٦';
const UPDATED_AT_EN = 'December 8, 2026';

export default function InfoPages() {
  const { hash } = useLocation();
  const { t, dir, lang } = useLang();
  const PAGES = useMemo(() => getInfoPagesContent(lang), [lang]);
  const UPDATED_AT = lang === 'en' ? UPDATED_AT_EN : UPDATED_AT_AR;

  const PAGE_LINKS = [
    { href: '#about', label: t('infoPages.nav.about'), icon: Info },
    { href: '#terms', label: t('infoPages.nav.terms'), icon: FileText },
    { href: '#privacy', label: t('infoPages.nav.privacy'), icon: ShieldCheck },
    { href: '#help', label: t('infoPages.nav.help'), icon: CircleHelp },
    { href: '#sources', label: t('infoPages.nav.sources'), icon: BookOpen },
    { href: '#contact', label: t('infoPages.nav.contact'), icon: Mail },
  ];

  const CONTACT_EMAIL = 'myzord.team@gmail.com';

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir={dir}>
      <div className="max-w-3xl lg:max-w-5xl mx-auto px-5 pt-8">
        <header className="relative overflow-hidden rounded-3xl border border-primary/20 bg-card p-5 sm:p-7">
          <div className="absolute -left-12 -top-16 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground mb-4">
              <Info size={15} className="text-primary" />
              <span>{t('infoPages.headerEyebrow')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-foreground leading-tight">
              {t('infoPages.headerTitlePrefix')} <span className="text-primary">My Zord</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {t('infoPages.headerSubtitle')}
            </p>
            <p className="mt-4 text-[10px] font-bold text-muted-foreground/70">
              {t('infoPages.updatedAt', { date: UPDATED_AT })}
            </p>
          </div>
        </header>

        <nav aria-label={t('infoPages.navAriaLabel')} className="sticky top-header-safe z-20 -mx-5 px-5 py-2.5 mt-2 flex gap-2 overflow-x-auto scrollbar-hide bg-background/95">
          {PAGE_LINKS.map(({ href, label, icon: LinkIcon, external }) => {
            const className = "flex-shrink-0 flex items-center gap-1.5 rounded-full border border-border/40 bg-card px-3.5 h-9 text-[11px] font-bold text-white/75 hover:text-white hover:border-primary/40 transition-colors";
            return external ? (
              <Link key={href} to={href} className={className}>
                <LinkIcon size={14} className="shrink-0 text-primary" />
                <span>{label}</span>
              </Link>
            ) : (
              <a key={href} href={href} className={className}>
                <LinkIcon size={14} className="shrink-0 text-primary" />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>

        <section id="about" className="scroll-mt-24 mt-4 rounded-2xl border border-border/40 bg-card p-5">
          <div className="flex items-center gap-3">
            <img decoding="async" src="/my-zord-logo-160.jpg" alt="" className="zord-logo-img h-12 w-12 rounded-xl" />
            <div>
              <h2 className="text-sm font-black text-foreground">{t('infoPages.about.title')}</h2>
              <p className="mt-1 text-[10px] font-bold text-muted-foreground">{t('infoPages.about.version', { version: APP_VERSION, date: APP_RELEASE_DATE })}</p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-7 text-muted-foreground">
            {t('infoPages.about.p1')}
          </p>
          <p className="mt-3 text-xs leading-7 text-muted-foreground">
            {t('infoPages.about.p2')}
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {[
              { icon: Sparkles, title: t('infoPages.about.feature.library.title'), text: t('infoPages.about.feature.library.text') },
              { icon: ShieldCheck, title: t('infoPages.about.feature.data.title'), text: t('infoPages.about.feature.data.text') },
              { icon: Archive, title: t('infoPages.about.feature.history.title'), text: t('infoPages.about.feature.history.text') },
            ].map(({ icon: FeatureIcon, title, text }) => (
              <div key={title} className="rounded-xl border border-border/30 bg-muted/15 p-3">
                <FeatureIcon size={15} className="text-primary" />
                <p className="mt-2 text-[11px] font-black text-foreground">{title}</p>
                <p className="mt-1 text-[10px] leading-5 text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <AboutMyZord lang={lang} />

        <div className="mt-3 space-y-3">
          {Object.entries(PAGES).map(([path, page]) => {
            const Icon = page.icon;
            const id = path.slice(1);
            return (
              <section key={path} id={id} className="scroll-mt-24 rounded-2xl border border-border/40 bg-card p-5">
                <div className="flex items-start gap-3">
                  <Icon size={16} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <h2 className="text-base font-black text-foreground">{page.title}</h2>
                    <p className="mt-1 text-[11px] leading-6 text-muted-foreground">{page.description}</p>
                  </div>
                </div>
                {page.notice && (
                  <div className="mt-4 flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-primary" />
                    <p className="text-[11px] leading-6 text-foreground/80">{page.notice}</p>
                  </div>
                )}
                <div className="mt-4 space-y-4">
                  {page.faq ? page.sections.map((section) => (
                    <details key={section.title} className="group rounded-xl border border-border/40 bg-muted/10 open:border-primary/30">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-black text-foreground">
                        <span>{section.title}</span>
                        <span className="text-primary transition-transform group-open:rotate-45 text-base leading-none">+</span>
                      </summary>
                      <div className="px-4 pb-4">
                        {section.paragraphs?.map((paragraph) => (
                          <p key={paragraph} className="text-xs leading-7 text-muted-foreground">{paragraph}</p>
                        ))}
                      </div>
                    </details>
                  )) : page.sections.map((section) => (
                    <div key={section.title} className="border-t border-border/30 pt-4 first:border-0 first:pt-0">
                      <h3 className="text-xs font-black text-foreground">{section.title}</h3>
                      {section.paragraphs?.map((paragraph) => (
                        <p key={paragraph} className="mt-2 text-xs leading-7 text-muted-foreground">{paragraph}</p>
                      ))}
                      {section.bullets && (
                        <ul className="mt-2 space-y-2 pr-4 text-xs leading-6 text-muted-foreground list-disc marker:text-primary">
                          {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                      )}
                      {section.links && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {section.links.map((link) => (
                            <a
                              key={link.href}
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-border/50 bg-muted/20 px-3 py-2 text-[11px] font-bold text-foreground hover:border-primary/40"
                              dir="ltr"
                            >
                              <ExternalLink size={12} className="text-primary" />
                              {link.label}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <section id="contact" className="scroll-mt-24 mt-3 rounded-2xl border border-primary/25 bg-card p-5">
          <div className="flex items-start gap-3">
            <Mail size={16} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <h2 className="text-base font-black text-foreground">{t('infoPages.contact.title')}</h2>
              <p className="mt-1 text-[11px] leading-6 text-muted-foreground">{t('infoPages.contact.body')}</p>
            </div>
          </div>
          <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('infoPages.contact.mailSubject'))}`}
            className="mt-4 flex items-center gap-3 rounded-xl border border-border/40 bg-muted/15 p-4 active:scale-[0.99] transition-transform">
            <span className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center flex-shrink-0"><Mail size={17} className="text-primary" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold text-muted-foreground">{t('infoPages.contact.emailLabel')}</span>
              <span className="block text-sm font-black text-foreground truncate" dir="ltr" style={{ textAlign: 'right' }}>{CONTACT_EMAIL}</span>
            </span>
          </a>
          <p className="mt-3 text-[11px] leading-6 text-muted-foreground">{t('infoPages.contact.responseTime')}</p>
          <div className="mt-4"><CommunityLinks /></div>
        </section>
      </div>
    </div>
  );
}
