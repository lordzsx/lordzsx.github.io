/**
 * SourceBrowser — open a third-party site *for this exact work*, inside the app.
 *
 * It tries the site's own page in an embedded frame first. Most streaming and
 * manga sites send `X-Frame-Options`/CSP `frame-ancestors`, and a website cannot
 * force another origin into a frame — so when the frame is refused the sheet
 * switches to a clear "open it" panel instead of showing a blank box. Nothing is
 * proxied, scraped or re-hosted: the browser loads the site itself, just like a
 * new tab, with the work's title already searched.
 */
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { X, ExternalLink, Loader2, ShieldAlert, ChevronDown } from 'lucide-react';

export default function SourceBrowser({ open, sources = [], title = '', initialKey, extra = '', onClose }) {
  const [key, setKey] = useState(initialKey || sources[0]?.key);
  const [phase, setPhase] = useState('loading'); // loading | framed | blocked
  const [showList, setShowList] = useState(false);
  const timer = useRef(null);

  const active = sources.find(s => s.key === key) || sources[0];
  const url = active ? active.url(`${title}${extra ? ` ${extra}` : ''}`) : '';

  useEffect(() => { if (open) { setKey(initialKey || sources[0]?.key); setPhase('loading'); } },
    [open, initialKey, sources]);

  useEffect(() => {
    if (!open) return;
    setPhase('loading');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPhase(p => (p === 'framed' ? p : 'blocked')), 4000);
    return () => clearTimeout(timer.current);
  }, [open, key, url]);

  if (!open || !active) return null;

  return (
    <div className="fixed inset-0 z-[170] flex flex-col bg-black" dir="rtl">
      <div className="flex items-center gap-2 px-3 py-2.5 bg-card/95 border-b border-border/30" style={{ paddingTop: 'var(--safe-top)' }}>
        <button onClick={onClose} aria-label="إغلاق" className="w-9 h-9 rounded-full bg-muted/30 flex items-center justify-center text-white flex-shrink-0">
          <X size={18} />
        </button>
        <button onClick={() => setShowList(v => !v)} className="flex-1 min-w-0 text-right">
          <p className="text-white text-sm font-black truncate flex items-center gap-1">
            {active.name} <ChevronDown size={13} className="text-white/40 flex-shrink-0" />
          </p>
          <p className="text-white/45 text-[10px] truncate">{title}</p>
        </button>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="فتح في المتصفح"
          className="h-9 px-2.5 rounded-full bg-muted/30 text-white flex items-center gap-1 text-[10px] font-bold flex-shrink-0">
          <ExternalLink size={13} /> تبويب
        </a>
      </div>

      {showList && (
        <div className="bg-card/95 border-b border-border/30 px-3 py-2 flex flex-wrap gap-1.5">
          {sources.map(s => (
            <button key={s.key} onClick={() => { setKey(s.key); setShowList(false); }}
              className={`h-7 px-2.5 rounded-full text-[10px] font-bold border ${s.key === key
                ? 'border-neon bg-neon/20 text-white'
                : 'border-border/40 bg-muted/20 text-white/65'}`}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 relative min-h-0 bg-[#0b0b0b]">
        {phase === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/50 z-10 bg-[#0b0b0b]">
            <Loader2 size={20} className="animate-spin text-neon" />
            <p className="text-[11px]">جارٍ فتح {active.name}…</p>
          </div>
        )}

        <iframe
          key={`${key}-${url}`}
          src={url}
          title={active.name}
          onLoad={(e) => {
            // A frame that loaded stays; a refused one fires about:blank checks.
            try {
              const doc = e.currentTarget.contentDocument;
              // Cross-origin frames always throw here — that means it *did* load.
              if (doc) { setPhase('blocked'); return; }
            } catch { /* cross-origin → loaded */ }
            setPhase('framed');
            clearTimeout(timer.current);
          }}
          onError={() => setPhase('blocked')}
          referrerPolicy="no-referrer-when-downgrade"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          className={`absolute inset-0 w-full h-full bg-white ${phase === 'blocked' ? 'opacity-0 pointer-events-none' : ''}`}
          allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
        />

        {phase === 'blocked' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            className="absolute inset-0 flex items-center justify-center p-6">
            <div className="w-full max-w-sm rounded-3xl border border-border/40 bg-card p-5 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 flex items-center justify-center mb-3">
                <ShieldAlert size={22} className="text-amber-400" />
              </div>
              <p className="text-sm font-black text-white mb-1">{active.name} يمنع العرض داخل التطبيق</p>
              <p className="text-[10.5px] leading-relaxed text-muted-foreground mb-4">
                الموقع يمنع فتح صفحاته داخل إطار (X-Frame-Options)، وهذا قيد يفرضه الموقع نفسه ولا يمكن تجاوزه من التطبيق.
                افتحه في تبويب — التطبيق يبقى على نفس العمل عند العودة.
              </p>
              <a href={url} target="_blank" rel="noopener noreferrer"
                className="w-full h-11 rounded-2xl bg-neon text-primary-foreground font-black text-xs flex items-center justify-center gap-1.5">
                <ExternalLink size={14} /> فتح {active.name}
              </a>
              <div className="flex flex-wrap justify-center gap-1.5 mt-3">
                {sources.filter(s => s.key !== key).slice(0, 4).map(s => (
                  <button key={s.key} onClick={() => setKey(s.key)}
                    className="h-7 px-2.5 rounded-full border border-border/40 bg-muted/20 text-[10px] font-bold text-white/65">
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
