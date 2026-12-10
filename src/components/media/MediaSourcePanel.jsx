/**
 * "ملفاتي" panel inside a work page: connects the user's own source (device
 * folder, Google Drive folder, or direct links), shows the auto-indexed
 * episodes / chapters with their status, and opens any of them on tap.
 */
import { useMemo, useState } from 'react';
import {
  FolderOpen, HardDrive, Link2, RefreshCw, CheckCircle2, DownloadCloud, Loader2, AlertTriangle,
  Eye, PlayCircle, BookOpen, ChevronDown, ChevronUp, Trash2, Cloud, Settings2,
} from 'lucide-react';
import { pickFolder, setDriveFolder, setWorkUrls, forgetSource, getWorkConfig, getRootConfig, sourceKindLabel, fsAccessSupported } from '@/lib/media/sources';
import { driveToken, driveFolderName, parseDriveFolderId, getDriveClientId } from '@/lib/media/drive';
import { isActive, retryWaiting } from '@/lib/media/slidingWindow';
import { formatBytes } from '@/lib/media/offlineCache';

const isDrive = (e) => e?.name === 'DriveAuthNeeded';

// Arabic counted nouns: 1 فصل، 2 فصلان، 3–10 فصول، 11+ فصلاً
function countAr(n, isAnime) {
  const [one, two, few, many] = isAnime ? ['حلقة', 'حلقتان', 'حلقات', 'حلقة'] : ['فصل', 'فصلان', 'فصول', 'فصلاً'];
  if (n === 1) return `${one} واحد${isAnime ? 'ة' : ''}`;
  if (n === 2) return two;
  return `${n} ${n >= 3 && n <= 10 ? few : many}`;
}

export default function MediaSourcePanel({ type, malId, media, onOpen, accent = '#DC143C' }) {
  const { index, loading, error, errorName, offline, jobs, current, done, hasSource, rescan } = media;
  const [mode, setMode] = useState(null);          // null | 'drive' | 'urls'
  const [driveLink, setDriveLink] = useState('');
  const [urls, setUrls] = useState(() => (getWorkConfig(type, malId)?.urls || []).join('\n'));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const isAnime = type === 'anime';
  const unit = isAnime ? 'الحلقة' : 'الفصل';
  const workCfg = getWorkConfig(type, malId);
  const rootCfg = getRootConfig();
  const active = isActive(type, malId);
  const entries = index?.entries || [];
  // The window: the current item N (first indexed item at or after the saved
  // progress) and the one right after it.
  const curIdx = entries.findIndex(e => e.num >= current);
  const curNum = curIdx >= 0 ? entries[curIdx].num : null;
  const nextNum = curIdx >= 0 && curIdx + 1 < entries.length ? entries[curIdx + 1].num : null;

  const shown = useMemo(() => {
    if (expanded || entries.length <= 12) return entries;
    // around the current item first
    const i = Math.max(0, entries.findIndex(e => e.num >= current));
    const from = Math.max(0, Math.min(i - 3, entries.length - 12));
    return entries.slice(from, from + 12);
  }, [entries, expanded, current]);

  const run = async (fn) => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { setMsg(e?.message || 'حدث خطأ'); } finally { setBusy(false); }
  };

  const connectFolder = (forWork) => run(async () => {
    const cfg = await pickFolder(forWork ? { type, malId: String(malId) } : null);
    if (!cfg) return;
    await rescan(true);
    retryWaiting();
  });

  const connectDrive = (forWork) => run(async () => {
    const id = parseDriveFolderId(driveLink);
    if (!id) throw new Error('الصق رابط مجلد من Google Drive');
    await driveToken(true);
    const name = await driveFolderName(id);
    setDriveFolder(forWork ? { type, malId: String(malId) } : null, id, name);
    setMode(null);
    await rescan(true);
  });

  const saveUrls = () => run(async () => {
    setWorkUrls(type, String(malId), urls.split(/\s+/));
    setMode(null);
    await rescan(false);
  });

  const allowAccess = () => run(async () => {
    if (isDrive({ name: errorName })) await driveToken(true);
    await rescan(true);
    retryWaiting();
  });

  const removeWorkSource = () => run(async () => {
    await forgetSource({ type, malId: String(malId) });
    setShowMenu(false);
    await rescan(false);
  });

  const statusOf = (e) => {
    const j = jobs.get(e.num);
    return {
      done: done.has(e.num),
      isCurrent: e.num === curNum,
      isNext: e.num === nextNum,
      offline: offline.has(e.num),
      job: j,
    };
  };

  const sourceLine = workCfg
    ? `${sourceKindLabel[workCfg.kind]} • ${workCfg.label}`
    : rootCfg ? `${sourceKindLabel[rootCfg.kind]} • ${rootCfg.label}${index?.folder ? ` / ${index.folder}` : ''}` : '';

  return (
    <div className="rounded-2xl bg-[#161616] border border-white/5 p-4 mb-5" dir="rtl">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${accent}22`, color: accent }}>
          <HardDrive size={15} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-white">ملفاتي</p>
          <p className="text-[10.5px] text-muted-foreground truncate" dir="auto">
            {sourceLine || (isAnime ? 'شغّل حلقاتك من مجلدك أو من Google Drive' : 'اقرأ فصولك من مجلدك أو من Google Drive')}
          </p>
        </div>
        {hasSource && (
          <>
            <button onClick={() => run(() => rescan(true))} disabled={busy || loading} aria-label="إعادة الفحص"
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 text-white/70 disabled:opacity-40">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => setShowMenu(v => !v)} aria-label="خيارات المصدر"
              className={`w-8 h-8 rounded-lg flex items-center justify-center text-white/70 ${showMenu ? 'bg-white/15' : 'bg-white/5'}`}>
              <Settings2 size={14} />
            </button>
          </>
        )}
      </div>

      {(showMenu || !hasSource) && (
        <div className="space-y-2 mb-3">
          {!hasSource && (
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              اربط مجلد مكتبتك مرة واحدة وسيجد My Zord مجلد كل عمل تلقائياً ويرتّب {isAnime ? 'الحلقات' : 'الفصول'} بالترتيب (01، 02، 03…).
              {isAnime ? ' الصيغ: mp4 و mkv و webm.' : ' الصيغ: cbz و zip ومجلدات الصور.'}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {!rootCfg && <PanelButton disabled={busy} accent={accent} icon={FolderOpen} primary onClick={() => connectFolder(false)}>ربط مجلد المكتبة</PanelButton>}
            <PanelButton disabled={busy} accent={accent} icon={FolderOpen} onClick={() => connectFolder(true)}>مجلد لهذا العمل</PanelButton>
            <PanelButton disabled={busy} accent={accent} icon={Cloud} onClick={() => setMode(m => (m === 'drive' ? null : 'drive'))}>Google Drive</PanelButton>
            <PanelButton disabled={busy} accent={accent} icon={Link2} onClick={() => setMode(m => (m === 'urls' ? null : 'urls'))}>روابط مباشرة</PanelButton>
            {workCfg && <PanelButton disabled={busy} accent={accent} icon={Trash2} onClick={removeWorkSource}>إلغاء مصدر العمل</PanelButton>}
          </div>
          {!fsAccessSupported() && (
            <p className="text-[10px] text-amber-300/80 leading-relaxed">على هذا المتصفح يبقى المجلد متاحاً لهذه الجلسة فقط؛ الحلقة الحالية والتالية تُحفظان على الجهاز فتعملان حتى بعد إعادة التشغيل.</p>
          )}
          {mode === 'drive' && (
            <div className="space-y-2 rounded-xl bg-black/30 border border-white/5 p-3">
              {!getDriveClientId() && <p className="text-[10.5px] text-amber-300/90">أضف معرّف عميل Google (Client ID) من الإعدادات ← التخزين دون اتصال أولاً.</p>}
              <input value={driveLink} onChange={e => setDriveLink(e.target.value)} dir="ltr" placeholder="https://drive.google.com/drive/folders/…"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
              <div className="grid grid-cols-2 gap-2">
                {!rootCfg && <PanelButton disabled={busy} accent={accent} icon={Cloud} primary onClick={() => connectDrive(false)}>مجلد المكتبة</PanelButton>}
                <PanelButton disabled={busy} accent={accent} icon={Cloud} primary={!!rootCfg} onClick={() => connectDrive(true)}>لهذا العمل فقط</PanelButton>
              </div>
              <p className="text-[10px] text-muted-foreground">إذن قراءة فقط لمجلداتك. لا يُرفع أي شيء.</p>
            </div>
          )}
          {mode === 'urls' && (
            <div className="space-y-2 rounded-xl bg-black/30 border border-white/5 p-3">
              <textarea value={urls} onChange={e => setUrls(e.target.value)} dir="ltr" rows={4}
                placeholder={isAnime ? 'https://example.com/Show - 01.mp4\nhttps://example.com/Show - 02.mp4' : 'https://example.com/Chapter 1.cbz'}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none resize-y" />
              <PanelButton disabled={busy} accent={accent} icon={Link2} primary onClick={saveUrls}>حفظ الروابط</PanelButton>
              <p className="text-[10px] text-muted-foreground">رابط في كل سطر؛ يُستخرج رقم {unit} من اسم الملف.</p>
            </div>
          )}
        </div>
      )}

      {msg && <p className="text-[11px] font-bold text-red-400 mb-2">{msg}</p>}

      {hasSource && error && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2.5 mb-2">
          <AlertTriangle size={15} className="text-amber-400 flex-shrink-0" />
          <p className="flex-1 text-[11px] text-amber-200/90">{error}</p>
          {['PermissionNeeded', 'SourceOffline', 'DriveAuthNeeded'].includes(errorName) && (
            <button onClick={errorName === 'SourceOffline' ? () => connectFolder(!!workCfg) : allowAccess} disabled={busy}
              className="flex-shrink-0 px-3 h-8 rounded-lg text-[11px] font-bold text-white" style={{ background: accent }}>
              {errorName === 'SourceOffline' ? 'اختيار المجلد' : 'السماح'}
            </button>
          )}
        </div>
      )}

      {hasSource && loading && !entries.length && (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
          <Loader2 size={14} className="animate-spin" /> جاري فحص المجلد…
        </div>
      )}

      {hasSource && !loading && index?.status === 'no-match' && (
        <div className="rounded-xl bg-white/5 px-3 py-3 text-[11px] text-white/70 leading-relaxed">
          لم نجد مجلداً باسم هذا العمل داخل «{index.sourceLabel}». سمِّ المجلد باسم العمل، أو اختر مجلده مباشرة.
          <div className="mt-2"><PanelButton disabled={busy} accent={accent} icon={FolderOpen} primary onClick={() => connectFolder(true)}>اختيار مجلد هذا العمل</PanelButton></div>
        </div>
      )}
      {hasSource && !loading && index?.status === 'empty' && (
        <p className="rounded-xl bg-white/5 px-3 py-3 text-[11px] text-white/70">وجدنا المجلد «{index.folder || index.sourceLabel}» لكن لا توجد فيه {isAnime ? 'حلقات (mp4 / mkv / webm)' : 'فصول (cbz / zip / مجلدات صور)'}.</p>
      )}

      {entries.length > 0 && (
        <>
          <div className="flex items-center justify-between mb-2 px-0.5">
            <p className="text-[11px] font-bold text-white/70">{countAr(entries.length, isAnime)} • الحالي: {unit} {curNum ?? current}</p>
            <p className={`text-[10px] font-bold ${active ? 'text-emerald-400' : 'text-muted-foreground'}`}>
              {active ? 'الحفظ التلقائي: الحالي + التالي' : `الحفظ التلقائي يعمل في «${isAnime ? 'يشاهد حالياً' : 'يقرأ حالياً'}»`}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {shown.map(e => {
              const st = statusOf(e);
              return (
                <button key={e.num} onClick={() => onOpen(e)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#1c1c1c] border text-right transition-colors ${st.isCurrent ? '' : 'border-white/5 hover:border-white/15'}`}
                  style={st.isCurrent ? { borderColor: `${accent}99` } : undefined}>
                  <span className="flex-shrink-0 w-10 h-8 rounded-lg flex items-center justify-center text-[12px] font-black tabular-nums"
                    style={st.isCurrent ? { background: accent, color: '#fff' } : { background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.8)' }}>
                    {e.num}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[11.5px] font-bold text-white/90 truncate" dir="auto">{e.name}</span>
                    <span className="flex flex-wrap items-center gap-1 mt-1">
                      {st.done && <Badge color="#9ca3af" icon={Eye}>{isAnime ? 'شوهدت' : 'مقروء'}</Badge>}
                      {st.isCurrent && <Badge color={accent} icon={isAnime ? PlayCircle : BookOpen}>الحالي</Badge>}
                      {st.isNext && <Badge color="#60a5fa">التالي</Badge>}
                      {st.offline && <Badge color="#22c55e" icon={CheckCircle2}>محفوظ دون اتصال</Badge>}
                      {st.job === 'downloading' && <Badge color="#f59e0b" icon={DownloadCloud} spin>يتم الحفظ…</Badge>}
                      {st.job === 'queued' && <Badge color="#f59e0b">بالانتظار</Badge>}
                      {st.job === 'needs-source' && <Badge color="#f97316">يحتاج إذن المصدر</Badge>}
                      {st.job === 'no-space' && <Badge color="#ef4444">لا توجد مساحة</Badge>}
                      {st.job === 'error' && <Badge color="#ef4444">فشل الحفظ</Badge>}
                      {e.size ? <span className="text-[9.5px] text-white/35">{formatBytes(e.size)}</span> : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {entries.length > 12 && (
            <button onClick={() => setExpanded(v => !v)} className="w-full mt-2 flex items-center justify-center gap-1 text-[11px] font-bold text-white/60 py-1.5">
              {expanded ? <><ChevronUp size={13} /> عرض أقل</> : <><ChevronDown size={13} /> عرض الكل ({entries.length})</>}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function PanelButton({ icon: Icon, children, onClick, primary, disabled, accent }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl text-xs font-bold border transition-colors disabled:opacity-50 ${primary ? 'text-white border-transparent' : 'bg-[#1c1c1c] border-white/10 text-white/85 hover:border-white/20'}`}
      style={primary ? { background: accent } : undefined}>
      <Icon size={14} /> {children}
    </button>
  );
}

function Badge({ color, icon: Icon, children, spin }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded" style={{ background: `${color}22`, color }}>
      {Icon && <Icon size={10} className={spin ? 'animate-pulse' : ''} />} {children}
    </span>
  );
}
