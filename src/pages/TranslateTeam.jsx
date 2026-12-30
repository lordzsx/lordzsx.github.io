/**
 * /translate: the translation team. The reader brings the text, a page image or
 * a subtitle file; nothing here is fetched from a source site.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Copy, Download, FileText, ImagePlus, Languages, Plus, Square, Trash2, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { supabase } from '@/api/base44Client';
import { enterToSend } from '@/lib/enterToSend';
import { copyText } from '@/lib/clipboard';
import { readSubtitle } from '@/lib/subtitleText';
import { scopedMigrate } from '@/lib/accountScope';
import { toast } from '@/components/ui/use-toast';
import { Choice, softButton } from '@/components/settings/ui';
import { useNavigate } from 'react-router-dom';
import { PASS, TeamError, parseLines, parseSubtitles, runTeam, summary, toBatches, toSrt } from '@/lib/translateTeam';

const FIELD = 'w-full rounded-xl border border-border bg-background px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary';
const STEPS = ['translate', 'review', 'rewrite'];
const PARTS = [['accuracy', 30], ['voice', 30], ['consistency', 20], ['fit', 20]];
const TEXT_BYTES = 2 * 1024 * 1024;

// One glossary per work, on this device, per account.
const storeKey = () => scopedMigrate('zord_team_glossary');
function loadGlossaries() {
  try { return JSON.parse(localStorage.getItem(storeKey())) || {}; } catch { return {}; }
}
const slot = (work, lang) => `${work.trim().toLowerCase()}|${lang}`;
function saveGlossary(work, lang, terms) {
  if (!work.trim()) return;
  try { localStorage.setItem(storeKey(), JSON.stringify({ ...loadGlossaries(), [slot(work, lang)]: terms })); } catch { /* storage full */ }
}

async function callTeam(body) {
  const { data, error } = await supabase.functions.invoke('translate-team', { body });
  if (!error) return data;
  let code = '';
  try { code = (await error.context?.json())?.error || ''; } catch { /* no JSON body */ }
  if (!code && error.context?.status === 404) code = 'not_configured';
  throw new TeamError(code || 'failed');
}

/** Shrink a page so it uploads fast; text stays readable at 1800px. */
async function readImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', 0.88);
  return { url, mime: 'image/jpeg', data: url.split(',')[1] };
}

function Score({ value, t }) {
  if (!Number.isFinite(value)) return <span className="shrink-0 rounded-lg bg-white/[0.07] px-2 py-1 text-[12px] font-bold text-muted-foreground">{t('team.unscored')}</span>;
  return <span dir="ltr" className={`shrink-0 rounded-lg px-2 py-1 text-[12px] font-black tabular-nums ${value >= PASS ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-400/15 text-amber-300'}`}>{value}/100</span>;
}

function Line({ line, lang, t }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-4 py-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 text-start">
        <span className="mt-1 w-6 shrink-0 text-[12px] font-bold tabular-nums text-muted-foreground">{line.id}</span>
        <span className="min-w-0 flex-1">
          <span dir={lang === 'ar' ? 'rtl' : 'ltr'} className="selectable block whitespace-pre-line text-[15px] font-bold leading-7 text-foreground [overflow-wrap:anywhere]">{line.text}</span>
          <span dir="auto" className="block whitespace-pre-line text-[12.5px] leading-6 text-muted-foreground [overflow-wrap:anywhere]">{line.original}</span>
        </span>
        <Score value={line.score} t={t} />
        <ChevronDown size={16} className={`mt-1.5 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <dl className="ms-9 mt-3 space-y-2 text-[12.5px] leading-6 text-muted-foreground">
          <div>{t(`team.tag.${line.tag}`)}{line.speaker ? <> · <bdi>{line.speaker}</bdi></> : null} · {t(`team.font.${line.font || 'normal'}`)}</div>
          {line.parts && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
              {PARTS.map(([key, max]) => <div key={key} className="flex justify-between gap-2"><dt>{t(`team.part.${key}`)}</dt><dd dir="ltr" className="font-bold tabular-nums text-foreground">{line.parts[key]}/{max}</dd></div>)}
            </div>
          )}
          {line.before && <div><dt className="font-bold text-foreground">{t('team.before', { n: line.beforeScore })}</dt><dd dir="auto">{line.before}</dd></div>}
          {line.issue && <div><dt className="font-bold text-foreground">{t('team.issue')}</dt><dd dir="auto">{line.issue}</dd></div>}
          {line.note && <div><dt className="font-bold text-foreground">{t('team.note')}</dt><dd dir="auto">{line.note}</dd></div>}
          {line.clean && <div><dt className="font-bold text-foreground">{t('team.clean')}</dt><dd dir="auto">{line.clean}</dd></div>}
        </dl>
      )}
    </li>
  );
}

function Glossary({ terms, onChange, t }) {
  const [open, setOpen] = useState(false);
  const edit = (i, patch) => onChange(terms.map((g, n) => (n === i ? { ...g, ...patch } : g)));
  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-border/70 bg-card">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[56px] w-full items-center gap-3 px-4 text-start">
        <span className="flex-1 text-sm font-bold text-foreground">{t('team.glossary')} <span className="text-muted-foreground">({terms.length})</span></span>
        <ChevronDown size={18} className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-border/60 p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">{t('team.glossary.hint')}</p>
          {terms.map((g, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1fr_1fr_auto_1fr_auto]">
              <input dir="auto" className={`${FIELD} h-11`} value={g.term} aria-label={t('team.term')} placeholder={t('team.term')} maxLength={80} onChange={(e) => edit(i, { term: e.target.value })} />
              <input dir="auto" className={`${FIELD} h-11`} value={g.translation} aria-label={t('team.translation')} placeholder={t('team.translation')} maxLength={80} onChange={(e) => edit(i, { translation: e.target.value })} />
              <select className={`${FIELD} h-11`} value={g.gender || ''} aria-label={t('team.gender')} onChange={(e) => edit(i, { gender: e.target.value })}>
                <option value="">{t('team.gender.none')}</option><option value="male">{t('team.gender.male')}</option><option value="female">{t('team.gender.female')}</option>
              </select>
              <input dir="auto" className={`${FIELD} col-span-2 h-11 sm:col-span-1`} value={g.note || ''} aria-label={t('team.note')} placeholder={t('team.note')} maxLength={160} onChange={(e) => edit(i, { note: e.target.value })} />
              <button type="button" aria-label={t('team.remove')} onClick={() => onChange(terms.filter((_, n) => n !== i))} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground"><Trash2 size={17} /></button>
            </div>
          ))}
          <button type="button" className={softButton} onClick={() => onChange([...terms, { term: '', translation: '', gender: '', note: '' }])}><Plus size={16} />{t('team.addTerm')}</button>
        </div>
      )}
    </section>
  );
}

export default function TranslateTeam() {
  const { t, dir, lang: uiLang } = useLang();
  const navigate = useNavigate();
  const [lang, setLang] = useState(uiLang === 'en' ? 'en' : 'ar');
  const [kind, setKind] = useState('manga');
  const [work, setWork] = useState('');
  const [brief, setBrief] = useState('');
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [subs, setSubs] = useState(null); // { name, lines }
  const [terms, setTerms] = useState([]);
  const [run, setRun] = useState(null); // { step, batch, batches }
  const [result, setResult] = useState(null); // { lines, lang, image, timed }
  const [error, setError] = useState('');
  const imageInput = useRef(null);
  const subsInput = useRef(null);
  const job = useRef(0);
  const shown = useRef('');
  shown.current = slot(work, lang);

  useEffect(() => () => { job.current += 1; }, []);

  const lines = subs ? subs.lines : parseLines(text);
  const batches = image ? 1 : toBatches(lines).length;
  const ready = !!image || lines.length > 0;

  const pickWork = (value, nextLang = lang) => {
    setWork(value);
    setTerms(loadGlossaries()[slot(value, nextLang)] || []);
  };
  const changeTerms = (next) => { setTerms(next); saveGlossary(work, lang, next); };

  const addImage = async (file) => {
    if (!file) return;
    try { setImage(await readImage(file)); setSubs(null); setKind('manga'); } catch { toast({ title: t('team.error.bad_image'), variant: 'destructive' }); }
  };
  const addSubs = async (file) => {
    if (!file) return;
    let found = [];
    try { if (file.size <= TEXT_BYTES) found = parseSubtitles(await readSubtitle(file)); } catch { /* unreadable file: same message */ }
    if (!found.length) { toast({ title: t('team.error.bad_subs'), variant: 'destructive' }); return; }
    setSubs({ name: file.name, lines: found }); setImage(null); setKind('anime');
  };

  const start = async () => {
    if (!ready || run) return;
    const id = job.current + 1;
    job.current = id;
    const stale = () => job.current !== id;
    const meta = { lang, image: image?.url || null, timed: !!subs };
    setError(''); setResult(null); setRun({ step: 'translate', batch: 1, batches });
    const glossary = terms.filter((g) => g.term.trim() && g.translation.trim());
    const out = await runTeam(callTeam, { lang, kind, work, brief, glossary, lines, image: image && { mime: image.mime, data: image.data } },
      (u) => { if (stale()) return; setRun({ step: u.step, batch: u.batch, batches: u.batches }); if (u.lines.length) setResult({ ...meta, lines: u.lines }); }, stale);
    if (stale()) return;
    setRun(null);
    if (out.lines.length) { setResult({ ...meta, lines: out.lines }); saveGlossary(work, lang, out.glossary); if (shown.current === slot(work, lang)) setTerms(out.glossary); }
    if (out.error) setError(out.error.code || 'failed');
    else if (!out.lines.length) setError('no_text');
  };
  const stop = () => { job.current += 1; setRun(null); };

  const copy = async () => {
    await copyText(result.lines.map((l) => l.text).join('\n'));
    toast({ title: t('team.copied') });
  };
  const download = () => {
    const body = result.timed ? toSrt(result.lines) : result.lines.map((l) => l.text).join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${work.trim() || 'translation'}.${result.lang}.${result.timed ? 'srt' : 'txt'}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const total = result && summary(result.lines);
  return (
    <div className="page-x mx-auto w-full max-w-3xl py-4 pb-28 lg:pb-10" dir={dir}>
      <div className="mb-5 flex items-center gap-3">
        <button type="button" onClick={() => navigate(-1)} aria-label={t('settings.back')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.06] active:scale-95">
          <ArrowRight size={20} className={dir === 'ltr' ? 'rotate-180' : ''} />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-black text-foreground">{t('team.title')}</h1>
          <p className="text-[13px] leading-6 text-muted-foreground">{t('team.subtitle')}</p>
        </div>
      </div>

      <section className="mb-5 space-y-3 rounded-2xl border border-border/70 bg-card p-4">
        {image ? (
          <div className="flex items-center gap-3">
            <img src={image.url} alt="" className="h-28 w-20 rounded-lg object-cover" />
            <p className="flex-1 text-sm font-bold text-foreground">{t('team.imageReady')}</p>
            <button type="button" aria-label={t('team.remove')} onClick={() => setImage(null)} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground"><X size={18} /></button>
          </div>
        ) : subs ? (
          <div className="flex items-center gap-3">
            <FileText size={22} className="text-muted-foreground" />
            <p className="min-w-0 flex-1 text-sm font-bold text-foreground"><bdi className="block truncate">{subs.name}</bdi><span className="text-xs text-muted-foreground">{t('team.subsReady', { n: subs.lines.length })}</span></p>
            <button type="button" aria-label={t('team.remove')} onClick={() => setSubs(null)} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground"><X size={18} /></button>
          </div>
        ) : (
          <textarea dir="auto" rows={6} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterToSend(start)} enterKeyHint="send" aria-label={t('team.text')} placeholder={t('team.text')} className={`${FIELD} resize-y py-3 leading-7`} />
        )}
        {!image && !subs && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={softButton} onClick={() => imageInput.current.click()}><ImagePlus size={16} />{t('team.addImage')}</button>
            <button type="button" className={softButton} onClick={() => subsInput.current.click()}><FileText size={16} />{t('team.addSubs')}</button>
          </div>
        )}
        <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { addImage(e.target.files[0]); e.target.value = ''; }} />
        <input ref={subsInput} type="file" accept=".srt,.vtt" hidden onChange={(e) => { addSubs(e.target.files[0]); e.target.value = ''; }} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Choice label={t('team.target')} value={lang} onChange={(v) => { setLang(v); pickWork(work, v); }} options={[{ id: 'ar', label: t('team.toAr') }, { id: 'en', label: t('team.toEn') }]} />
          <Choice label={t('team.kind')} value={kind} onChange={setKind} options={[{ id: 'manga', label: t('team.manga') }, { id: 'anime', label: t('team.anime') }]} />
        </div>
        <input dir="auto" value={work} onChange={(e) => pickWork(e.target.value)} maxLength={120} aria-label={t('team.work')} placeholder={t('team.work')} className={`${FIELD} h-11`} />
        <input dir="auto" value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={600} aria-label={t('team.brief')} placeholder={t('team.brief')} className={`${FIELD} h-11`} />

        {run ? (
          <button type="button" onClick={stop} className={`${softButton} min-h-12 w-full`}><Square size={15} />{t('team.stop')}</button>
        ) : (
          <button type="button" disabled={!ready} onClick={start} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-black text-primary-foreground active:scale-[0.99] disabled:opacity-40"><Languages size={18} />{t('team.start')}</button>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">{t('team.cost', { min: batches * 2 || 2, max: batches * 3 || 3 })}</p>
      </section>

      <Glossary terms={terms} onChange={changeTerms} t={t} />

      {run && (
        <ol className="mb-5 space-y-2 rounded-2xl border border-border/70 bg-card p-4" aria-live="polite">
          {STEPS.map((step, i) => {
            const at = run.step === 'done' ? STEPS.length : STEPS.indexOf(run.step);
            return (
              <li key={step} className={`flex items-center gap-3 text-[13.5px] font-bold ${i === at ? 'text-foreground' : 'text-muted-foreground'}`}>
                <span className="grid h-5 w-5 place-items-center">{i < at ? <Check size={16} /> : <span className={`h-2 w-2 rounded-full ${i === at ? 'animate-pulse bg-primary' : 'bg-white/20'}`} />}</span>
                {t(`team.step.${step}`)}
              </li>
            );
          })}
          {run.batches > 1 && <li className="text-xs text-muted-foreground">{t('team.batch', { n: run.batch, total: run.batches })}</li>}
        </ol>
      )}

      {error && <p role="alert" className="mb-5 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-[13.5px] font-bold leading-6 text-amber-200">{t(`team.error.${error}`) === `team.error.${error}` ? t('team.error.failed') : t(`team.error.${error}`)}</p>}

      {result && (
        <section className="overflow-hidden rounded-2xl border border-border/70 bg-card">
          <div className="flex flex-wrap items-center gap-3 border-b border-border/60 p-4">
            <div className="min-w-0 flex-1">
              <p className="text-lg font-black text-foreground">{total.score == null ? t('team.unscored') : t('team.score', { n: total.score })}</p>
              <p className="text-xs leading-5 text-muted-foreground">
                {t('team.counts', { ok: total.approved, all: result.lines.length, fixed: total.rewritten })}
                {total.weak > 0 && <span className="text-amber-300"> {t('team.weak', { n: total.weak })}</span>}
              </p>
            </div>
            <button type="button" className={softButton} onClick={copy}><Copy size={15} />{t('team.copy')}</button>
            <button type="button" className={softButton} onClick={download}><Download size={15} />{result.timed ? 'SRT' : 'TXT'}</button>
          </div>
          {result.image && (
            <div className="border-b border-border/60 p-4">
              <div className="relative mx-auto w-fit" dir="ltr">
                <img loading="lazy" src={result.image} alt="" className="block max-h-[70vh] w-auto rounded-lg" />
                {result.lines.filter((l) => l.box).map((l) => (
                  <span key={l.id} style={{ top: `${l.box[0] / 10}%`, left: `${l.box[1] / 10}%` }} className="absolute grid h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground shadow">{l.id}</span>
                ))}
              </div>
            </div>
          )}
          <ol className="divide-y divide-border/60">{result.lines.map((l) => <Line key={l.id} line={l} lang={result.lang} t={t} />)}</ol>
        </section>
      )}
      {result && <p className="mt-2 px-1 text-xs leading-relaxed text-muted-foreground">{t('team.scoreNote')}</p>}
    </div>
  );
}
