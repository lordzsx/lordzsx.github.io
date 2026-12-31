import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Share2 } from 'lucide-react';
import PageHead from '@/components/PageHead';
import Cover from '@/components/media/Cover';
import LoadFailed from '@/components/media/LoadFailed';
import { ListEmpty } from '@/components/media/ListStates';
import { toast } from '@/components/ui/use-toast';
import { countOf } from '@/lib/arCount';
import { useAuth } from '@/lib/AuthContext';
import { genreNameIn } from '@/lib/genres';
import { useLang } from '@/lib/i18n';
import { loadRecap } from '@/lib/recap';
import { recapMood, recapYear } from '@/lib/recapCore';
import { renderRecapCard, shareRecap } from '@/lib/recapCard';
import { saveImage } from '@/lib/saveImage';
import { useLibraryVersion } from '@/lib/storage';
import { detailPathFor } from '@/lib/workId';
import '@/styles/year.css';

/** The picture itself, drawn once and shown exactly as it will be sent. */
function SharePicture({ recap }) {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const [picture, setPicture] = useState(/** @type {{ blob: Blob, url: string } | null} */ (null));
  const [failed, setFailed] = useState(false);
  const name = user?.full_name || '';
  useEffect(() => {
    let url = '';
    let live = true;
    setFailed(false);
    renderRecapCard(recap, { t, lang, name }).catch(() => null).then((blob) => {
      if (!live) return;
      if (!blob) { setFailed(true); return; }
      url = URL.createObjectURL(blob);
      setPicture({ blob, url });
    });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [recap, t, lang, name]);

  const save = async () => {
    if (!picture) return;
    try { await saveImage(picture.url, `My Zord ${recap.year}`); } catch { toast({ title: t('recap.saveFailed') }); }
  };
  const share = async () => {
    if (!picture) return;
    if (await shareRecap(picture.blob, recap, { t, lang }) === 'unsupported') await save();
  };
  if (failed) return null;
  return (
    <section className="year-share">
      <div className="year-share-pic">
        {picture ? <img src={picture.url} alt={t('recap.pictureAlt', { year: recap.year })} width="1080" height="1350" /> : <span className="shimmer block h-full w-full" />}
      </div>
      <div className="min-w-0 self-center">
        <h2 className="section-title">{t('recap.shareTitle')}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{t('recap.shareNote')}</p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" onClick={share} disabled={!picture} className="flex h-12 items-center gap-2 rounded-xl bg-primary px-5 text-[14px] font-black text-primary-foreground disabled:opacity-50"><Share2 size={17} /> {t('recap.share')}</button>
          <button type="button" onClick={save} disabled={!picture} className="flex h-12 items-center gap-2 rounded-xl border border-border bg-card px-5 text-[14px] font-black text-foreground disabled:opacity-50"><Download size={17} /> {t('recap.save')}</button>
        </div>
      </div>
    </section>
  );
}

/** The reader's year: how much, what stayed with them longest, and a picture to send. */
export default function Recap() {
  const { t, lang, dir } = useLang();
  const [params] = useSearchParams();
  const asked = Number(params.get('year'));
  const now = new Date();
  const year = asked >= 2026 && asked <= now.getFullYear() ? asked : recapYear(now);
  const version = useLibraryVersion();
  const [data, setData] = useState(/** @type {any} */ (null));
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try { setData(await loadRecap(year)); return true; } catch { setFailed(true); return false; }
  }, [year]);
  // The library may still be arriving when the page opens.
  useEffect(() => { const timer = setTimeout(load, data ? 800 : 0); return () => clearTimeout(timer); }, [load, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = JSON.stringify(data);
  const recap = useMemo(() => { const r = JSON.parse(text); return r && { ...r, mood: recapMood(r) }; }, [text]);

  if (failed && !recap) return <LoadFailed id="recap" message={t('recap.failed')} onRetry={load} />;
  const stats = recap ? [
    ['finished', recap.finished], ['episodes', recap.episodes], ['chapters', recap.chapters], ['movies', recap.movies],
  ] : [];
  const most = recap?.genres[0]?.count || 1;

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 sm:px-6 pb-28 pt-4 lg:pb-12 lg:pt-6" dir={dir}>
      {!recap && <><PageHead title={t('recap.title', { year })} /><div role="status" aria-busy="true" className="space-y-4"><span className="block h-44 rounded-2xl shimmer" /><span className="block h-24 rounded-2xl shimmer" /><span className="block h-64 rounded-2xl shimmer" /></div></>}
      {recap?.mood === 'empty' && (
        <><PageHead title={t('recap.title', { year })} /><ListEmpty message={t('recap.empty')} /><p className="mt-4 text-center"><Link to="/import" className="inline-flex min-h-11 items-center text-[14px] font-bold text-primary">{t('recap.emptyImport')}</Link></p></>
      )}
      {recap && recap.mood !== 'empty' && (
        <>
          <header className="year-hero">
            <h1><span className="block text-[15px] font-bold text-muted-foreground">{t('recap.kicker')}</span><span className="year-number" dir="ltr">{year}</span></h1>
            <p className="year-mood">{t(`recap.mood.${recap.mood}`)}</p>
            <p className="mt-2 max-w-xl text-[15px] leading-[1.9] text-foreground/80">{t('recap.lead', { hours: countOf(recap.hours, 'hour', lang), works: countOf(recap.works, 'work', lang, true) })}</p>
          </header>

          <dl className="year-stats">
            {stats.map(([id, value]) => (
              <div key={id}><dt>{t(`recap.stat.${id}`)}</dt><dd dir="ltr">{Number(value).toLocaleString('en-US')}</dd></div>
            ))}
          </dl>

          <section className="mt-9">
            <h2 className="section-title">{t('recap.top')}</h2>
            <p className="page-note mb-4">{t('recap.topNote')}</p>
            <ol className="year-top">
              {recap.top.map((w, i) => (
                <li key={`${w.section}:${w.malId}`}>
                  <Link to={detailPathFor(w.section, w.malId)} className="group block">
                    <span className="year-cover" data-first={i === 0 ? '' : undefined}><Cover src={w.imageUrl} section={w.section} workId={w.malId} title={w.title} loading="lazy" /><b dir="ltr">{i + 1}</b></span>
                    <bdi className="mt-2 line-clamp-2 text-right text-[13.5px] font-black leading-[1.5] text-foreground">{w.title}</bdi>
                    {w.units > 0 && <span className="block text-[12.5px] text-muted-foreground">{countOf(w.units, w.section === 'manga' ? 'chapter' : w.movie ? 'movie' : 'episode', lang)}</span>}
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <div className="mt-9 grid gap-9 md:grid-cols-2">
            {recap.genres.length > 0 && (
              <section>
                <h2 className="section-title mb-3">{t('recap.genres')}</h2>
                <ul className="space-y-3">
                  {recap.genres.map((g) => (
                    <li key={g.name}>
                      <div className="mb-1.5 flex justify-between gap-3 text-[14px]"><span className="font-bold text-foreground">{genreNameIn(g.name, lang)}</span><span className="text-muted-foreground">{countOf(g.count, 'work', lang)}</span></div>
                      <span className="year-bar"><i style={{ width: `${Math.max(4, (g.count / most) * 100)}%` }} /></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h2 className="section-title mb-3">{t('recap.more')}</h2>
              <dl className="divide-y divide-border">
                {[['added', countOf(recap.added, 'work', lang)], ...(recap.days ? [['days', countOf(recap.days, 'day', lang)], ['streak', countOf(recap.streak, 'day', lang)]] : [])].map(([id, value]) => (
                  <div key={id} className="flex items-baseline justify-between gap-4 py-3"><dt className="text-[14px] text-muted-foreground">{t(`recap.more.${id}`)}</dt><dd className="text-[15px] font-black text-foreground">{value}</dd></div>
                ))}
              </dl>
              {year === 2026 && <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('recap.daysNote')}</p>}
            </section>
          </div>
          <SharePicture recap={recap} />
        </>
      )}
    </div>
  );
}
