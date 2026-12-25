import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Wrench, History, SquarePen, ExternalLink, Loader2, ChevronRight } from 'lucide-react';
import { enterToSend } from '@/lib/enterToSend';
import { callOrion } from '@/lib/orion';
import { useLang } from '@/lib/i18n';

/**
 * Orion — the manager's workshop. A message here becomes a GitHub issue; the
 * automation that watches issues answers in a comment, and the answer shows up
 * as a reply. Nothing runs in the browser but the poll that waits for it.
 */

const LAST = 'zord_orion_last';
const POLL = 7000;

const timeOf = (at, lang) => {
  try { return new Date(at).toLocaleTimeString(lang === 'en' ? 'en-US' : 'ar', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
};
const lastIssue = () => { try { return Number(localStorage.getItem(LAST)) || 0; } catch { return 0; } };
const remember = (issue) => { try { issue ? localStorage.setItem(LAST, String(issue)) : localStorage.removeItem(LAST); } catch { /* full */ } };

function suggestions(t) {
  return [t('orion.suggestion.check'), t('orion.suggestion.fix'), t('orion.suggestion.feature')];
}

export default function OrionPanel({ open, onClose }) {
  const { t, dir, lang } = useLang();
  const [issue, setIssue] = useState(0);
  const [thread, setThread] = useState(null);
  const [threads, setThreads] = useState([]);
  const [listOpen, setListOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [askedAt, setAskedAt] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);
  const taRef = useRef(null);

  useEffect(() => {
    const el = taRef.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 132)}px`; }
  }, [input]);

  const openThread = useCallback(async (id) => {
    if (!id) return;
    setLoading(true); setError(''); setListOpen(false);
    try {
      const r = await callOrion('thread', { issue: id });
      setThread(r); setIssue(id); remember(id);
    } catch (e) { setError(e.message); }
    setLoading(false);
  }, []);

  const loadThreads = useCallback(async () => {
    try { const r = await callOrion('threads'); setThreads(r.threads || []); } catch { /* the list is a convenience */ }
  }, []);

  useEffect(() => {
    if (!open) return;
    const saved = lastIssue();
    if (saved) openThread(saved);
    loadThreads();
  }, [open, openThread, loadThreads]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread, busy]);

  // One poll while an answer is on its way: the run takes minutes, not seconds.
  useEffect(() => {
    if (!open || !issue || !askedAt) return undefined;
    const timer = setInterval(async () => {
      try {
        const r = await callOrion('thread', { issue });
        setThread(r);
        const answered = (r.messages || []).some((m) => !m.mine && new Date(m.at).getTime() >= askedAt);
        if (answered) { setAskedAt(0); loadThreads(); }
      } catch { /* keep waiting; the next tick retries */ }
    }, POLL);
    return () => clearInterval(timer);
  }, [open, issue, askedAt, loadThreads]);

  const send = async (value) => {
    const words = (value ?? input).trim();
    if (!words || busy) return;
    setError(''); setInput(''); setBusy(true);
    const at = Date.now();
    setThread((prev) => ({
      ...(prev || { issue, messages: [] }),
      messages: [...((prev?.messages) || []), { id: `local-${at}`, mine: true, text: words, at: new Date(at).toISOString() }],
    }));
    try {
      const r = await callOrion('send', { text: words, issue });
      if (r.issue && r.issue !== issue) { setIssue(r.issue); remember(r.issue); }
      setAskedAt(at);
      const fresh = await callOrion('thread', { issue: r.issue });
      setThread(fresh);
      loadThreads();
    } catch (e) {
      setError(e.message);
      setInput(words);
    }
    setBusy(false);
  };

  const start = () => {
    setIssue(0); setThread(null); setAskedAt(0); setError(''); setListOpen(false);
    remember(0);
  };

  const messages = thread?.messages || [];
  const waiting = !!askedAt;

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center" dir={dir}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
          <motion.div onClick={(e) => e.stopPropagation()}
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="flex w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
            style={{ height: 'min(92dvh, 820px)', background: 'linear-gradient(180deg,#0f1220 0%,#06070c 45%)', border: '1px solid rgba(139,92,246,0.32)' }}>

            <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(139,92,246,0.18)' }}>
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: 'radial-gradient(circle,#8b5cf6 0%,#3b1d70 100%)', boxShadow: '0 0 18px rgba(139,92,246,0.55)' }}>
                  <Wrench size={19} className="text-white" />
                </div>
                <div>
                  <p className="text-base font-black text-white">Orion</p>
                  <p className="text-[11px] text-violet-300/80">{t('orion.tagline')}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button aria-label={t('orion.threadsAria')} title={t('orion.threadsAria')} onClick={() => setListOpen((v) => !v)}
                  className={`rounded-xl p-2 hover:bg-white/5 ${listOpen ? 'text-violet-300' : 'text-white/60'}`}><History size={17} /></button>
                <button aria-label={t('orion.newAria')} title={t('orion.newAria')} onClick={start} className="rounded-xl p-2 text-white/60 hover:bg-white/5"><SquarePen size={17} /></button>
                <button aria-label={t('orion.closeAria')} onClick={onClose} className="rounded-xl p-2 text-white/60 hover:bg-white/5"><X size={18} /></button>
              </div>
            </div>

            {waiting && (
              <div className="flex items-center gap-2 px-4 py-2 text-[11px] font-bold text-violet-200/90" style={{ background: 'rgba(139,92,246,0.12)' }}>
                <Loader2 size={13} className="animate-spin" />
                <span>{t('orion.working')}</span>
              </div>
            )}

            {listOpen && (
              <div className="flex-1 overflow-y-auto p-3">
                <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-white/40">{t('orion.threadsTitle')}</p>
                {threads.length === 0 && <p className="px-1 py-6 text-center text-xs text-white/45">{t('orion.threadsEmpty')}</p>}
                {threads.map((th) => (
                  <button key={th.issue} onClick={() => openThread(th.issue)}
                    className={`mb-1.5 flex w-full items-center gap-2 rounded-2xl border px-3 py-2.5 text-start ${th.issue === issue ? 'border-violet-500/50 bg-violet-500/10' : 'border-white/8 bg-white/[0.03]'}`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white" dir="auto">{th.title || `#${th.issue}`}</p>
                      <p className="text-[10px] text-white/40">#{th.issue} · {timeOf(th.at, lang)}{th.state === 'closed' ? ` · ${t('orion.closed')}` : ''}</p>
                    </div>
                    <ChevronRight size={14} className="shrink-0 text-white/30 rtl:-scale-x-100" />
                  </button>
                ))}
              </div>
            )}

            {!listOpen && (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {!thread && !loading && (
                    <div className="pt-6 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl" style={{ background: 'radial-gradient(circle,#8b5cf6 0%,#3b1d70 100%)', boxShadow: '0 0 28px rgba(139,92,246,0.5)' }}>
                        <Wrench size={28} className="text-white" />
                      </div>
                      <p className="mt-3 text-base font-black text-white">{t('orion.emptyTitle')}</p>
                      <p className="mx-auto mt-1 max-w-[280px] text-xs leading-6 text-white/50">{t('orion.emptySub')}</p>
                      <div className="mt-5 space-y-2">
                        {suggestions(t).map((s) => (
                          <button key={s} onClick={() => send(s)} className="w-full rounded-2xl border border-violet-500/25 bg-violet-500/10 px-3 py-3 text-start text-xs font-bold leading-5 text-violet-50 active:scale-[0.99]">{s}</button>
                        ))}
                      </div>
                    </div>
                  )}

                  {loading && <div className="flex justify-center py-6"><Loader2 size={18} className="animate-spin text-violet-300" /></div>}

                  {messages.map((m) => (
                    <div key={m.id} className={`flex ${m.mine ? 'justify-start' : 'justify-end'}`}>
                      <div className={`selectable max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm leading-7 ${m.mine ? 'rounded-tr-md bg-white/10 text-white' : 'rounded-tl-md text-white'}`}
                        style={m.mine ? undefined : { background: 'linear-gradient(135deg,rgba(139,92,246,0.26),rgba(109,40,217,0.16))', border: '1px solid rgba(139,92,246,0.3)' }} dir="auto">
                        {m.mine ? <span className="whitespace-pre-wrap">{m.text}</span> : (
                          <ReactMarkdown
                            allowedElements={['p', 'strong', 'em', 'ul', 'ol', 'li', 'br', 'code', 'h3', 'h4', 'a']}
                            unwrapDisallowed
                            components={{
                              p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
                              ul: ({ children }) => <ul className="my-1 list-disc space-y-0.5 ps-5">{children}</ul>,
                              ol: ({ children }) => <ol className="my-1 list-decimal space-y-0.5 ps-5">{children}</ol>,
                              strong: ({ children }) => <strong className="font-black text-violet-100">{children}</strong>,
                              h3: ({ children }) => <p className="mt-1 font-black">{children}</p>,
                              h4: ({ children }) => <p className="mt-1 font-bold">{children}</p>,
                              a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-bold text-violet-300 underline">{children}</a>,
                            }}
                          >{m.text}</ReactMarkdown>
                        )}
                        <div className="mt-1.5 text-[9.5px] text-white/35">{timeOf(m.at, lang)}</div>
                      </div>
                    </div>
                  ))}

                  {busy && (
                    <div className="flex justify-end">
                      <div className="flex items-center gap-1.5 rounded-2xl px-4 py-3" style={{ background: 'rgba(139,92,246,0.15)' }} aria-label={t('orion.working')}>
                        {[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-violet-300" style={{ animationDelay: `${d * 140}ms` }} />)}
                      </div>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>

                {thread?.url && (
                  <a href={thread.url} target="_blank" rel="noopener noreferrer" className="mx-4 mb-1 flex items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2 text-[11px] font-bold text-white/60 hover:bg-white/5">
                    <ExternalLink size={12} /> {t('orion.openOnGithub')} #{issue}
                  </a>
                )}

                {error && <p className="mx-4 mb-1 rounded-xl bg-red-500/15 px-3 py-2 text-[11px] font-bold text-red-200">{error}</p>}

                <div className="flex items-end gap-2 p-3" style={{ borderTop: '1px solid rgba(139,92,246,0.18)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
                  <textarea ref={taRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)}
                    onKeyDown={enterToSend(() => send())} enterKeyHint="send"
                    placeholder={t('orion.placeholder')} className="flex-1 resize-none rounded-2xl border border-violet-500/25 bg-black/40 px-4 py-3 text-sm text-white outline-none focus:border-violet-500" dir="auto" />
                  <button aria-label={t('orion.sendAria')} onClick={() => send()} disabled={busy || !input.trim()} className="rounded-2xl p-3 text-white disabled:opacity-40" style={{ background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}>
                    <Send size={18} className="-scale-x-100" />
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
