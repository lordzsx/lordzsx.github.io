import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileUp } from 'lucide-react';
import PageHead from '@/components/PageHead';
import { countOf } from '@/lib/arCount';
import { enterToSend } from '@/lib/enterToSend';
import { useLang } from '@/lib/i18n';
import { GROUPS, summarize } from '@/lib/listImportCore';
import { readAniList, readMalFile, saveImport } from '@/lib/listImport';
import { workKey } from '@/lib/sameWork';
import { getSection } from '@/lib/storage';

const EXPORT_PAGE = 'https://myanimelist.net/panel.php?go=export';
const KNOWN_ERRORS = ['user', 'private', 'network', 'file', 'empty', 'gzip'];
const primary = 'h-12 rounded-xl bg-primary px-6 text-[14px] font-black text-primary-foreground disabled:opacity-50';

function Progress({ label, done, all }) {
  return (
    <div role="status" className="py-10">
      <p className="mb-3 text-[15px] font-black text-foreground">{label}</p>
      <span className="block h-2 overflow-hidden rounded-full bg-foreground/10"><i className={`block h-full rounded-full bg-primary transition-[width] duration-300 ${all ? '' : 'w-1/3 animate-pulse'}`} style={all ? { width: `${(done / all) * 100}%` } : undefined} /></span>
      {done > 0 && <p dir="ltr" className="mt-2 w-fit text-[13px] tabular-nums text-muted-foreground">{all ? `${done} / ${all}` : done}</p>}
    </div>
  );
}

/** Bring a list from AniList or MyAnimeList. Nothing is saved before the summary is confirmed. */
export default function ImportList() {
  const { t, lang, dir } = useLang();
  const [source, setSource] = useState('al');
  const [name, setName] = useState('');
  const [step, setStep] = useState('choose'); // choose | reading | review | saving | done
  const [progress, setProgress] = useState({ done: 0, all: 0 });
  const [error, setError] = useState('');
  const [found, setFound] = useState(/** @type {any} */ (null));
  const [take, setTake] = useState({ anime: true, manga: true });
  const [saved, setSaved] = useState(0);
  const file = useRef(/** @type {HTMLInputElement | null} */ (null));
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (step !== 'saving') return undefined;
    const warn = (e) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [step]);

  const read = async (job) => {
    setError(''); setProgress({ done: 0, all: 0 }); setStep('reading');
    try {
      const result = await job((done, all = 0) => live.current && setProgress({ done, all }));
      if (!live.current) return;
      if (!result.works.length) { setError(t('import.error.empty')); setStep('choose'); return; }
      setTake({ anime: true, manga: true }); setFound(result); setStep('review');
    } catch (e) {
      if (!live.current) return;
      setError(t(`import.error.${KNOWN_ERRORS.includes(e?.code) ? e.code : 'network'}`)); setStep('choose');
    }
  };
  const fromAniList = () => { const user = name.trim().replace(/^.*anilist\.co\/user\/([^/?#]+).*$/i, '$1').replace(/^@/, ''); if (user) read((onStep) => readAniList(user, onStep)); };
  const fromFile = (e) => { const picked = e.target.files?.[0]; e.target.value = ''; if (picked) read((onStep) => readMalFile(picked, onStep)); };

  const summary = useMemo(() => {
    if (!found) return null;
    const have = new Set(['anime', 'manga'].flatMap((s) => getSection(s).map((i) => `${s}:${workKey(i)}`)));
    return summarize(found.works, (section, id) => have.has(`${section}:${id}`));
  }, [found]);
  const chosen = found?.works.filter((w) => take[w.entry.section]) || [];
  const save = async () => {
    setProgress({ done: 0, all: chosen.length }); setStep('saving');
    try {
      const n = await saveImport(chosen, (done, all) => live.current && setProgress({ done, all }));
      if (live.current) { setSaved(n); setStep('done'); }
    } catch { if (live.current) { setError(t('import.error.save')); setStep('review'); } }
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-2xl px-4 sm:px-6 pb-28 pt-4 lg:pb-12 lg:pt-6" dir={dir}>
      <PageHead title={t('import.title')} note={t('import.note')} />
      {error && <p role="alert" className="mb-5 rounded-xl border border-border bg-card px-4 py-3 text-[14px] leading-relaxed text-foreground">{error}</p>}

      {step === 'choose' && (
        <>
          <div role="radiogroup" aria-label={t('import.from')} className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1">
            {[['al', 'AniList'], ['mal', 'MyAnimeList']].map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={source === id} onClick={() => { setSource(id); setError(''); }}
                className={`h-11 rounded-lg text-[14px] font-black ${source === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{label}</button>
            ))}
          </div>
          {source === 'al' ? (
            <div className="mt-6">
              <label htmlFor="al-name" className="block text-[15px] font-black text-foreground">{t('import.al.name')}</label>
              <p className="mb-3 mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{t('import.al.hint')}</p>
              <div className="flex gap-2.5">
                <input id="al-name" dir="ltr" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={enterToSend(fromAniList)} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
                  className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-card px-4 text-[16px] text-foreground outline-none focus:border-primary" />
                <button type="button" onClick={fromAniList} disabled={!name.trim()} className={primary}>{t('import.read')}</button>
              </div>
            </div>
          ) : (
            <div className="mt-6">
              <ol className="list-inside list-decimal space-y-2.5 text-[14.5px] leading-relaxed text-foreground">
                <li>{t('import.mal.step1')} <a href={EXPORT_PAGE} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline underline-offset-4">{t('import.mal.link')}</a></li>
                <li>{t('import.mal.step2')}</li>
                <li>{t('import.mal.step3')}</li>
              </ol>
              <button type="button" onClick={() => file.current?.click()} className={`mt-5 flex items-center gap-2 ${primary}`}><FileUp size={18} /> {t('import.mal.pick')}</button>
              <input ref={file} type="file" accept=".xml,.gz,application/xml,text/xml,application/gzip" onChange={fromFile} className="hidden" />
            </div>
          )}
        </>
      )}

      {step === 'reading' && <Progress label={t('import.reading')} done={progress.done} all={progress.all} />}
      {step === 'saving' && <Progress label={t('import.saving')} done={progress.done} all={progress.all} />}

      {step === 'review' && summary && (
        <>
          <h2 className="section-title">{t('import.found', { works: countOf(found.works.length, 'work', lang) })}</h2>
          <div className="mt-3 divide-y divide-border border-y border-border">
            {['anime', 'manga'].filter((s) => summary[s].total).map((s) => (
              <label key={s} className="flex cursor-pointer items-start gap-3.5 py-4">
                <input type="checkbox" checked={take[s]} onChange={(e) => setTake((v) => ({ ...v, [s]: e.target.checked }))} className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-black text-foreground">{t(`import.${s}`)}: {countOf(summary[s].total, 'work', lang)}</span>
                  <span className="block text-[13.5px] leading-[1.9] text-muted-foreground">
                    {GROUPS.filter((g) => summary[s].groups[g]).map((g) => <span key={g} className="me-3.5 inline-block">{t(`import.group.${g}`)}: <b className="tabular-nums text-foreground">{summary[s].groups[g]}</b></span>)}
                  </span>
                  {summary[s].known > 0 && <span className="block text-[13px] text-muted-foreground">{t('import.known', { n: countOf(summary[s].known, 'work', lang) })}</span>}
                </span>
              </label>
            ))}
          </div>
          {found.blocked > 0 && <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{t('import.blocked', { n: countOf(found.blocked, 'work', lang) })}</p>}
          {found.missing.length > 0 && (
            <details className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
              <summary className="min-h-8 cursor-pointer">{t('import.missing', { n: countOf(found.missing.length, 'work', lang) })}</summary>
              <ul className="mt-1 max-h-52 overflow-y-auto">{found.missing.map((e) => <li key={`${e.section}:${e.malId}`}><bdi>{e.title || e.malId}</bdi></li>)}</ul>
            </details>
          )}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <button type="button" onClick={save} disabled={!chosen.length} className={primary}>{t('import.save', { n: countOf(chosen.length, 'work', lang, 'obj') })}</button>
            <button type="button" onClick={() => { setFound(null); setError(''); setStep('choose'); }} className="h-12 rounded-xl border border-border px-5 text-[14px] font-bold text-foreground">{t('import.back')}</button>
          </div>
        </>
      )}

      {step === 'done' && (
        <div className="py-12 text-center" role="status">
          <CheckCircle2 size={44} className="mx-auto text-primary" />
          <p className="mt-3 text-[18px] font-black text-foreground">{t('import.done', { n: countOf(saved, 'work', lang) })}</p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">{t('import.doneNote')}</p>
          <Link to="/library" className={`mt-6 inline-flex items-center ${primary}`}>{t('import.openLibrary')}</Link>
        </div>
      )}
    </div>
  );
}
