/**
 * OfficialWatch — "watch it free, officially, right here".
 *
 * Resolves the licensed YouTube playlist for the series and lists its episodes
 * as tappable cards that play in the in-app YouTube player. When no YouTube Data
 * API key is set yet, the card explains the 2-minute free setup and offers the
 * official channel searches in the meantime — never a dead end.
 */
import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, Loader2, Youtube, KeyRound, Check, AlertCircle, RefreshCw, ExternalLink, ShieldCheck, RotateCcw,
} from 'lucide-react';
import {
  resolveOfficialEpisodes, cachedOfficial, getYtKey, setYtKey, clearYtKey,
  verifyYtKey, ytKeyMessage, OFFICIAL_SEARCH, getOfficialContinue, setOfficialContinue,
  getCcLang, setCcLang, extraChannelHandles, setExtraChannelHandles,
} from '../lib/officialAnime';
import YouTubePlayer from './YouTubePlayer';

export default function OfficialWatch({ malId, title, episodeCount }) {
  const [state, setState] = useState(() => {
    const hit = cachedOfficial(malId);
    if (hit) return hit;
    return { status: getYtKey() ? 'loading' : 'nokey' };
  });
  const [openKey, setOpenKey] = useState(false);
  const [keyValue, setKeyValue] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [cc, setCc] = useState(() => getCcLang());
  const [chanText, setChanText] = useState(() => extraChannelHandles().join('\n'));

  const resolve = useCallback(async (force = false) => {
    if (!getYtKey()) { setState({ status: 'nokey' }); return; }
    if (force) { try { localStorage.removeItem(`zord_off_anime_${malId}`); } catch { /* ignore */ } }
    setState({ status: 'loading' });
    const res = await resolveOfficialEpisodes({ malId, title, episodeCount });
    setState(res);
  }, [malId, title, episodeCount]);

  useEffect(() => {
    if (!getYtKey()) { setState({ status: 'nokey' }); return; }
    if (!cachedOfficial(malId)) resolve();
  }, [malId]);

  const saveKey = async () => {
    setKeyBusy(true);
    setKeyError(null);
    const v = await verifyYtKey(keyValue);
    setKeyBusy(false);
    if (!v.ok) { setKeyError(ytKeyMessage(v.error)); return; }
    setYtKey(keyValue);
    setOpenKey(false);
    setKeyValue('');
    resolve(true);
  };

  const episodes = state.status === 'ok' ? state.episodes : [];
  const resume = getOfficialContinue(malId);

  const startAt = (i) => {
    const ep = episodes[i];
    if (!ep) return;
    setPlaying(i);
    setOfficialContinue(malId, { index: i, n: ep.n, videoId: ep.videoId });
  };

  return (
    <div className="rounded-2xl border border-border/30 bg-card/70 p-3" dir="rtl">
      <div className="flex items-center gap-1.5 mb-2">
        <Youtube size={13} className="text-red-500" />
        <p className="text-[11px] font-black text-white">مشاهدة مجانية رسمية</p>
        <span className="text-[9px] text-muted-foreground/70 inline-flex items-center gap-0.5">
          <ShieldCheck size={9} className="text-emerald-400" /> قنوات مرخّصة
        </span>
        <span className="flex-1" />
        {getYtKey() && (
          <button onClick={() => resolve(true)} aria-label="تحديث"
            className="p-1.5 rounded-lg bg-muted/30 text-muted-foreground hover:text-white">
            <RefreshCw size={11} className={state.status === 'loading' ? 'animate-spin' : ''} />
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {state.status === 'loading' && (
          <motion.div key="load" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex items-center gap-2 py-3 text-[11px] text-muted-foreground">
            <Loader2 size={13} className="animate-spin text-neon" /> أبحث في القنوات الرسمية عن حلقات مترجمة…
          </motion.div>
        )}

        {state.status === 'ok' && (
          <motion.div key="ok" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flex items-center gap-1.5 mb-2">
              <span className="text-[9.5px] text-white/50 truncate">{state.channel}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[9px] font-bold">
                {episodes.length} حلقة
              </span>
              <span className="flex-1" />
              <a href={state.playlistUrl} target="_blank" rel="noopener noreferrer"
                className="text-[9.5px] text-white/45 inline-flex items-center gap-0.5 hover:text-white">
                <ExternalLink size={9} /> القائمة
              </a>
            </div>
            {resume && resume.index < episodes.length && (
              <button onClick={() => startAt(resume.index)}
                className="w-full mb-2 h-8 rounded-lg bg-neon/15 border border-neon/40 text-[10.5px] font-black text-white flex items-center justify-center gap-1.5">
                <RotateCcw size={11} className="text-neon" />
                تابع من الحلقة {resume.n ?? episodes[resume.index]?.n}
              </button>
            )}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {episodes.map((ep, i) => (
                <button key={ep.videoId} onClick={() => startAt(i)}
                  className="relative flex-shrink-0 w-[74px] rounded-lg overflow-hidden border border-border/40 group">
                  <img decoding="async" src={ep.thumb} alt="" loading="lazy" className="w-full h-[44px] object-cover" />
                  <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                    <span className="w-6 h-6 rounded-full bg-white/90 text-black flex items-center justify-center group-active:scale-90 transition-transform">
                      <Play size={11} fill="currentColor" />
                    </span>
                  </span>
                  <span className="block text-[9.5px] font-black text-white/85 bg-black/70 py-0.5 text-center tabular-nums">{ep.n}</span>
                </button>
              ))}
            </div>
            <p className="text-[9px] leading-relaxed text-muted-foreground/55 mt-1.5">
              تُبَث من قناة الناشر على YouTube مباشرة — لا تُخزَّن الحلقات على جهازك. الترجمة تعمل تلقائياً ({cc === 'off' ? 'مغلقة' : cc.toUpperCase()}).
            </p>
          </motion.div>
        )}

        {state.status === 'nokey' && (
          <motion.div key="nokey" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <p className="text-[10.5px] leading-relaxed text-muted-foreground mb-2">
              حلقات كاملة ومجانية ومترجمة من القنوات الرسمية (Muse Asia · Ani-One · AnimeLog) داخل المشغّل.
              فعّل المفتاح المجاني مرة واحدة — بلا بطاقة ولا تكلفة.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => { setOpenKey(true); setKeyError(null); }}
                className="h-8 px-3 rounded-full bg-neon text-primary-foreground text-[10px] font-black flex items-center gap-1">
                <KeyRound size={12} /> تفعيل مجاناً
              </button>
              {OFFICIAL_SEARCH.slice(0, 3).map(s => (
                <a key={s.name} href={s.url(title)} target="_blank" rel="noopener noreferrer"
                  className="h-8 px-2.5 inline-flex items-center rounded-full border border-border/40 bg-muted/20 text-[10px] font-bold text-white/70">
                  {s.name}
                </a>
              ))}
            </div>
          </motion.div>
        )}

        {(state.status === 'none' || state.status === 'quota' || state.status === 'error') && (
          <motion.div key="err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <p className="text-[10.5px] leading-relaxed text-orange-300/85 mb-2 flex items-start gap-1.5">
              <AlertCircle size={12} className="flex-shrink-0 mt-0.5" />
              {state.status === 'none'
                ? 'لا توجد نسخة رسمية مجانية لهذا العمل على القنوات المرخّصة — جرّب المصادر أدناه أو المنصّات الرسمية.'
                : state.status === 'quota'
                  ? 'انتهت حصة YouTube المجانية لهذا اليوم — تعمل تلقائياً غداً.'
                  : 'تعذّر الوصول إلى YouTube الآن.'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => resolve(true)}
                className="h-8 px-3 rounded-full bg-muted/30 text-white/80 text-[10px] font-bold flex items-center gap-1">
                <RefreshCw size={11} /> إعادة المحاولة
              </button>
              {OFFICIAL_SEARCH.map(s => (
                <a key={s.name} href={s.url(title)} target="_blank" rel="noopener noreferrer"
                  className="h-8 px-2.5 inline-flex items-center rounded-full border border-border/40 bg-muted/20 text-[10px] font-bold text-white/70">
                  {s.name}
                </a>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Free key setup */}
      {openKey && (
        <div className="fixed inset-0 z-[190] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpenKey(false)} />
          <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-border/40 bg-card p-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-xl bg-red-500/15 flex items-center justify-center">
                <Youtube size={15} className="text-red-500" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-black text-white">مفتاح YouTube المجاني</p>
                <p className="text-[9.5px] text-muted-foreground">يُحفظ على جهازك فقط · يُستخدم لجلب قوائم الحلقات الرسمية</p>
              </div>
            </div>

            <ol className="text-[10.5px] leading-relaxed text-muted-foreground space-y-1 mb-3 list-decimal pr-4">
              <li>افتح <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer" className="text-neon underline">YouTube Data API v3</a> وفعّلها (مجاناً، بلا بطاقة).</li>
              <li>من «Credentials» أنشئ <b className="text-white/80">API key</b>.</li>
              <li>الصقه هنا — مرة واحدة فقط.</li>
            </ol>

            <input
              value={keyValue}
              onChange={e => { setKeyValue(e.target.value); setKeyError(null); }}
              placeholder="AIza…"
              dir="ltr"
              className="w-full h-10 rounded-xl bg-muted/25 border border-border/40 px-3 text-xs text-white font-mono mb-2 outline-none focus:border-neon/60"
            />

            {keyError && <p className="text-[10px] text-orange-400 mb-2">{keyError}</p>}

            {/* Captions language */}
            <div className="mb-3">
              <p className="text-[10px] font-bold text-white/60 mb-1.5">لغة الترجمة داخل المشغّل</p>
              <div className="flex gap-1.5">
                {[['ar', 'عربي'], ['en', 'English'], ['off', 'مغلقة']].map(([k, l]) => (
                  <button key={k} onClick={() => { setCc(k); setCcLang(k); }}
                    className={`flex-1 h-8 rounded-lg text-[10px] font-bold border ${cc === k
                      ? 'border-neon text-white bg-neon/20'
                      : 'border-border/40 bg-muted/20 text-white/55'}`}>
                    {l}
                  </button>
                ))}
              </div>
              <p className="text-[9px] text-muted-foreground/60 mt-1">
                يعمل تلقائياً إن كانت القناة توفّر هذه اللغة؛ وإلا يبقى خيار CC في المشغّل.
              </p>
            </div>

            {/* Extra channels */}
            <div className="mb-3">
              <p className="text-[10px] font-bold text-white/60 mb-1.5">قنوات إضافية (اختياري)</p>
              <textarea
                value={chanText}
                onChange={e => setChanText(e.target.value)}
                onBlur={() => setExtraChannelHandles(chanText)}
                rows={2}
                dir="ltr"
                placeholder={'@MuseAsia\n@AniOneAsia'}
                className="w-full rounded-xl bg-muted/25 border border-border/40 px-3 py-2 text-[11px] text-white font-mono outline-none focus:border-neon/60"
              />
              <p className="text-[9px] text-muted-foreground/60 mt-1">
                معرّفات قنوات YouTube المرخّصة التي تشاهدها (بـ @). تُفاتح عند البحث عن الحلقات.
              </p>
            </div>

            <div className="flex gap-2">
              <button onClick={saveKey} disabled={keyBusy || !keyValue.trim()}
                className="flex-1 h-10 rounded-xl bg-neon text-primary-foreground text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-40">
                {keyBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} حفظ وتشغيل
              </button>
              <button onClick={() => setOpenKey(false)} className="h-10 px-4 rounded-xl bg-muted/25 text-white/70 text-xs font-bold">إلغاء</button>
            </div>

            {getYtKey() && (
              <button onClick={() => { clearYtKey(); setState({ status: 'nokey' }); setOpenKey(false); }}
                className="mt-2 text-[9.5px] text-muted-foreground/70 hover:text-white">
                إزالة المفتاح من هذا الجهاز
              </button>
            )}
          </div>
        </div>
      )}

      {playing != null && (
        <YouTubePlayer
          episodes={episodes}
          index={playing}
          onIndex={(i) => { setPlaying(i); setOfficialContinue(malId, { index: i, n: episodes[i]?.n, videoId: episodes[i]?.videoId }); }}
          onClose={() => setPlaying(null)}
          title={title}
          channel={state.channel}
          malId={malId}
          ccLang={cc}
        />
      )}
    </div>
  );
}
