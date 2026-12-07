import { useEffect, useRef, useState } from 'react';
import { BookOpen, Film, FileText, FolderOpen, Loader2, X, ShieldCheck } from 'lucide-react';
import MangaReader from '../components/MangaReader';
import VideoPlayer from '../components/VideoPlayer';
import { subtitleFileToUrl, guessSubtitleLang } from '../lib/subtitles';

const IMG = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
// natural sort: page2 < page10
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/**
 * "ملفاتي" — read comics (.cbz / .zip / images) and watch videos (.mp4 / .webm)
 * with .srt / .vtt subtitles straight from this device. Nothing is uploaded;
 * files are opened in the browser and released when closed.
 */
export default function LocalFiles() {
  const [comic, setComic] = useState(null);   // { name, pages: [blobUrl] }
  const [video, setVideo] = useState(null);   // { url, title, subs: [] }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [pendingSubs, setPendingSubs] = useState([]);
  const urlsRef = useRef([]);

  const track = (u) => { urlsRef.current.push(u); return u; };
  const releaseAll = () => { urlsRef.current.forEach(u => URL.revokeObjectURL(u)); urlsRef.current = []; };
  useEffect(() => () => releaseAll(), []);

  const openComic = async (files) => {
    setError('');
    const list = [...files];
    if (!list.length) return;
    setBusy('comic');
    try {
      let pages = [];
      let name = list[0].name;
      if (list.length === 1 && /\.(cbz|zip)$/i.test(list[0].name)) {
        const { default: JSZip } = await import('jszip');
        const zip = await JSZip.loadAsync(list[0]);
        const entries = Object.values(zip.files).filter(f => !f.dir && IMG.test(f.name) && !/(^|\/)(__MACOSX|\.)/.test(f.name));
        entries.sort((a, b) => natural(a.name, b.name));
        for (const e of entries) {
          const blob = await e.async('blob');
          const type = /\.png$/i.test(e.name) ? 'image/png' : /\.webp$/i.test(e.name) ? 'image/webp' : /\.gif$/i.test(e.name) ? 'image/gif' : 'image/jpeg';
          pages.push(track(URL.createObjectURL(new Blob([blob], { type }))));
        }
        name = name.replace(/\.(cbz|zip)$/i, '');
      } else {
        const imgs = list.filter(f => IMG.test(f.name)).sort((a, b) => natural(a.name, b.name));
        pages = imgs.map(f => track(URL.createObjectURL(f)));
        name = `${imgs.length} صورة`;
      }
      if (!pages.length) throw new Error('لم نجد صوراً داخل الملف. استخدم ملف .cbz أو .zip يحتوي صور الصفحات.');
      setComic({ name, pages });
    } catch (e) {
      setError(e?.message || 'تعذّر فتح الملف');
    } finally {
      setBusy('');
    }
  };

  const addSubs = async (files) => {
    const out = [];
    for (const f of [...files]) {
      if (!/\.(srt|vtt)$/i.test(f.name)) continue;
      const lang = await guessSubtitleLang(f);
      out.push({ lang, label: lang === 'ar' ? 'العربية' : 'English', url: track(await subtitleFileToUrl(f)), name: f.name });
    }
    setPendingSubs(prev => [...prev.filter(p => !out.some(o => o.lang === p.lang)), ...out]);
  };

  const openVideo = (files) => {
    setError('');
    const f = [...files].find(x => /^video\//.test(x.type) || /\.(mp4|webm|m4v|mov|mkv)$/i.test(x.name));
    if (!f) { setError('اختر ملف فيديو (.mp4 أو .webm)'); return; }
    setVideo({ url: track(URL.createObjectURL(f)), title: f.name.replace(/\.[^.]+$/, ''), subs: pendingSubs });
  };

  const Card = ({ icon: Icon, title, sub, accept, multiple, onFiles, loading, color }) => (
    <label className="relative flex items-center gap-3 rounded-3xl border border-border/40 bg-card p-4 cursor-pointer active:scale-[0.99] transition-transform">
      <span className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: `${color}22` }}>
        {loading ? <Loader2 size={22} className="animate-spin" style={{ color }} /> : <Icon size={22} style={{ color }} />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-black text-foreground">{title}</span>
        <span className="block text-[11px] text-muted-foreground">{sub}</span>
      </span>
      <FolderOpen size={18} className="text-muted-foreground flex-shrink-0" />
      <input type="file" className="hidden" accept={accept} multiple={multiple} onChange={e => { onFiles(e.target.files); e.target.value = ''; }} />
    </label>
  );

  return (
    <div className="p-4 lg:p-8 max-w-2xl mx-auto pb-28" dir="rtl">
      <h2 className="text-xl font-black text-foreground">ملفاتي</h2>
      <p className="text-[11px] text-muted-foreground mb-4">اقرأ وشاهد ملفات من جهازك مباشرة داخل My Zord</p>

      <div className="space-y-3">
        <Card icon={BookOpen} color="#3b82f6" title="فتح مانجا أو مانهوا" sub="ملف .cbz أو .zip، أو مجموعة صور" accept=".cbz,.zip,image/*" multiple
          onFiles={openComic} loading={busy === 'comic'} />

        <div className="rounded-3xl border border-border/40 bg-card p-4 space-y-3">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 bg-violet-500/15"><Film size={22} className="text-violet-400" /></span>
            <span className="flex-1">
              <span className="block text-sm font-black text-foreground">تشغيل فيديو</span>
              <span className="block text-[11px] text-muted-foreground">أضف ملفات الترجمة أولاً (اختياري)، ثم اختر الفيديو</span>
            </span>
          </div>
          <label className="flex items-center justify-center gap-2 h-10 rounded-xl bg-muted/30 border border-border/40 text-xs font-bold text-foreground cursor-pointer">
            <FileText size={14} /> إضافة ترجمة (.srt / .vtt)
            <input type="file" className="hidden" accept=".srt,.vtt" multiple onChange={e => { addSubs(e.target.files); e.target.value = ''; }} />
          </label>
          {pendingSubs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pendingSubs.map(s => (
                <span key={s.lang} className="flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-lg bg-muted/40 text-foreground">
                  {s.lang === 'ar' ? 'AR' : 'EN'} • <span className="max-w-[140px] truncate" dir="ltr">{s.name}</span>
                  <button onClick={() => setPendingSubs(p => p.filter(x => x.lang !== s.lang))} aria-label="إزالة"><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
          <label className="flex items-center justify-center gap-2 h-11 rounded-xl bg-violet-600 text-white text-sm font-black cursor-pointer">
            <Film size={16} /> اختر ملف الفيديو
            <input type="file" className="hidden" accept="video/*,.mp4,.webm,.m4v,.mov,.mkv" onChange={e => { openVideo(e.target.files); e.target.value = ''; }} />
          </label>
        </div>
      </div>

      {error && <p className="mt-3 text-xs font-bold text-red-400">{error}</p>}

      <p className="mt-5 flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
        <ShieldCheck size={14} className="text-neon flex-shrink-0 mt-0.5" />
        الملفات تُفتح على جهازك فقط ولا تُرفع لأي خادم. ملفات .mkv قد لا تعمل في كل المتصفحات؛ يفضّل .mp4.
      </p>

      {video && (
        <div className="fixed inset-0 z-[140] bg-black flex flex-col justify-center p-2" style={{ paddingTop: 'var(--safe-top)' }}>
          <VideoPlayer local={video} animeTitle={video.title} onBack={() => setVideo(null)} />
        </div>
      )}

      {comic && (
        <MangaReader
          pages={comic.pages}
          chapterTitle={comic.name}
          attribution={{ source: 'ملف من جهازك', name: comic.name }}
          onClose={() => setComic(null)}
        />
      )}
    </div>
  );
}
