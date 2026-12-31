import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, History, SquarePen, ExternalLink, Loader2, ChevronRight, ScanSearch, Bug, Sparkles, Copy, Check, RotateCcw, GitPullRequest, Zap, Hammer } from 'lucide-react';
import OrionMark from './OrionMark';
import { enterToSend } from '@/lib/enterToSend';
import { callOrion, askOrion } from '@/lib/orion';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';
import { ZSpinner } from '@/components/LogoLoader';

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

const PULL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/(\d+)/g;

/** Pull requests the agent mentioned, newest first, one card each. */
function pullsOf(messages) {
  const found = new Map();
  for (const m of messages || []) {
    for (const url of String(m.text || '').match(PULL) || []) {
      const n = url.match(/\/pull\/(\d+)$/)?.[1];
      if (n && !found.has(n)) found.set(n, url);
    }
  }
  return [...found].map(([n, url]) => ({ n, url })).sort((a, b) => Number(b.n) - Number(a.n));
}

function suggestions(t) {
  return [
    { text: t('orion.suggestion.check'), Icon: ScanSearch },
    { text: t('orion.suggestion.fix'), Icon: Bug },
    { text: t('orion.suggestion.feature'), Icon: Sparkles },
  ];
}

export default function OrionPanel({ open, onClose }) {
  useBackClose(open, onClose);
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
  const [copied, setCopied] = useState('');
  const [lastFailed, setLastFailed] = useState('');
  const [mode, setMode] = useState('chat');
  const [chat, setChat] = useState([]);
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

  // The run takes minutes, not seconds. While a reply is expected the thread is
  // polled often; otherwise slowly, so a request reopened later still updates.
  useEffect(() => {
    if (!open || !issue) return undefined;
    const tick = async () => {
      try {
        const r = await callOrion('thread', { issue });
        setThread(r);
        if (askedAt && (r.messages || []).some((m) => !m.mine && new Date(m.at).getTime() >= askedAt)) {
          setAskedAt(0);
          loadThreads();
        }
      } catch { /* keep waiting; the next tick retries */ }
    };
    const timer = setInterval(tick, askedAt ? POLL : POLL * 3);
    return () => clearInterval(timer);
  }, [open, issue, askedAt, loadThreads]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const copy = async (m) => {
    try {
      await navigator.clipboard.writeText(m.text || '');
      setCopied(m.id);
      setTimeout(() => setCopied(''), 1600);
    } catch { /* clipboard blocked by the browser */ }
  };

  // Chat mode answers from the same model Nova uses, in seconds. Work mode
  // hands the words to the agent that edits the code.
  const quick = async (words) => {
    const at = Date.now();
    const next = [...chat, { id: `u-${at}`, mine: true, text: words, at: new Date(at).toISOString() }];
    setChat(next);
    setBusy(true);
    try {
      const reply = await askOrion(next);
      setChat((prev) => [...prev, { id: `a-${Date.now()}`, mine: false, text: reply, at: new Date().toISOString() }]);
    } catch (e) {
      setError(e.message);
      setLastFailed(words);
      setInput(words);
      setChat((prev) => prev.filter((m) => m.id !== `u-${at}`));
    }
    setBusy(false);
  };

  const send = async (value) => {
    const words = (value ?? input).trim();
    if (!words || busy) return;
    setError('');
    if (mode === 'chat') { setInput(''); await quick(words); return; }
    setInput(''); setBusy(true);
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
      setLastFailed(words);
      setInput(words);
    }
    setBusy(false);
  };

  const start = () => {
    setIssue(0); setThread(null); setAskedAt(0); setError(''); setListOpen(false);
    remember(0);
  };

  const messages = mode === 'chat' ? chat : (thread?.messages || []);
  const waiting = !!askedAt;
  const pulls = pullsOf(messages);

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
                <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: 'radial-gradient(circle,#6d28d9 0%,#2a1152 100%)', boxShadow: '0 0 20px rgba(139,92,246,0.5)' }}>
                  <motion.span aria-hidden="true" className="absolute inset-0 rounded-2xl border border-violet-300/30"
                    animate={{ rotate: 360 }} transition={{ duration: 18, repeat: Infinity, ease: 'linear' }} />
                  <OrionMark size={22} className="relative" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-base font-black text-white">Orion</p>
                    <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-black ${waiting ? 'bg-amber-400/20 text-amber-200' : thread ? 'bg-emerald-400/15 text-emerald-300' : 'bg-white/10 text-white/50'}`}>
                      {waiting ? t('orion.statusWaiting') : thread ? t('orion.statusDone') : t('orion.statusNew')}
                    </span>
                  </div>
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

            <div role="group" aria-label={t('orion.modeAria')} className="flex items-center gap-1 px-4 pt-2">
              {[['chat', t('orion.modeChat'), Zap], ['work', t('orion.modeWork'), Hammer]].map(([id, label, Icon]) => (
                <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-black transition ${mode === id ? 'bg-violet-500/25 text-violet-100' : 'text-white/45 hover:bg-white/5'}`}>
                  <Icon size={12} />{label}
                </button>
              ))}
            </div>

            {mode === 'work' && waiting && (
              <div className="relative overflow-hidden px-4 py-2" style={{ background: 'rgba(139,92,246,0.12)' }}>
                <div className="flex items-center gap-2 text-[11px] font-bold text-violet-100">
                  <Loader2 size={13} className="animate-spin" />
                  <span>{t('orion.working')}</span>
                </div>
                <motion.span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px]"
                  style={{ background: 'linear-gradient(90deg,transparent,#c4b5fd,transparent)' }}
                  animate={{ x: ['-100%', '100%'] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }} />
              </div>
            )}

            {listOpen && (
              <div className="flex-1 overflow-y-auto p-3">
                <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-white/40">{t('orion.threadsTitle')}</p>
                {threads.length === 0 && <p className="px-1 py-6 text-center text-xs text-white/45">{t('orion.threadsEmpty')}</p>}
                {threads.map((th) => (
                  <button key={th.issue} onClick={() => openThread(th.issue)}
                    className={`mb-1.5 flex w-full items-center gap-2 rounded-2xl border px-3 py-2.5 text-start ${th.issue === issue ? 'border-violet-500/50 bg-violet-500/10' : 'border-white/8 bg-white/[0.03]'}`}>
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${th.state === 'closed' ? 'bg-white/25' : 'bg-emerald-400'}`} />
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
                  {messages.length === 0 && !loading && (
                    <div className="pt-6 text-center">
                      <div className="relative mx-auto h-20 w-20">
                        <motion.span aria-hidden="true" className="absolute inset-0 rounded-full border border-violet-400/25"
                          animate={{ rotate: 360 }} transition={{ duration: 22, repeat: Infinity, ease: 'linear' }} />
                        <motion.span aria-hidden="true" className="absolute inset-2 rounded-full border border-violet-300/20"
                          animate={{ rotate: -360 }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }} />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'radial-gradient(circle,#7c3aed 0%,#2a1152 100%)', boxShadow: '0 0 30px rgba(139,92,246,0.55)' }}>
                            <OrionMark size={30} />
                          </div>
                        </div>
                      </div>
                      <p className="mt-4 text-base font-black text-white">{t('orion.emptyTitle')}</p>
                      <p className="mx-auto mt-1 max-w-[290px] text-xs leading-6 text-white/50">{t('orion.emptySub')}</p>
                      <div className="mt-5 space-y-2">
                        {suggestions(t).map(({ text, Icon }) => (
                          <button key={text} onClick={() => send(text)}
                            className="flex w-full items-center gap-3 rounded-2xl border border-violet-500/20 bg-violet-500/[0.08] px-3.5 py-3 text-start transition active:scale-[0.99] hover:border-violet-400/40 hover:bg-violet-500/15">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-violet-500/20 text-violet-200"><Icon size={15} /></span>
                            <span className="text-xs font-bold leading-5 text-violet-50">{text}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {loading && <div className="flex justify-center py-6"><ZSpinner /></div>}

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
                        <div className="mt-1.5 flex items-center gap-2 text-[9.5px] text-white/35">
                          <span>{timeOf(m.at, lang)}</span>
                          {!m.mine && (
                            <button type="button" onClick={() => copy(m)} className="flex items-center gap-1 rounded-md px-1 py-0.5 font-bold text-white/40 hover:bg-white/10 hover:text-white/75">
                              {copied === m.id ? <><Check size={10} />{t('orion.copied')}</> : <><Copy size={10} />{t('orion.copy')}</>}
                            </button>
                          )}
                        </div>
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

                {pulls.length > 0 && (
                  <div className="mx-4 mb-1 space-y-1.5">
                    {pulls.map((p) => (
                      <a key={p.n} href={p.url} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-[11px] font-bold text-emerald-100 hover:bg-emerald-400/15">
                        <GitPullRequest size={13} />
                        <span className="flex-1">{t('orion.prTitle')} #{p.n}</span>
                        <ExternalLink size={11} className="opacity-60" />
                      </a>
                    ))}
                  </div>
                )}

                {mode === 'work' && thread?.url && (
                  <a href={thread.url} target="_blank" rel="noopener noreferrer" className="mx-4 mb-1 flex items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2 text-[11px] font-bold text-white/60 hover:bg-white/5">
                    <ExternalLink size={12} /> {t('orion.openOnGithub')} #{issue}
                  </a>
                )}

                {error && (
                  <div className="mx-4 mb-1 flex items-center gap-2 rounded-xl bg-red-500/15 px-3 py-2 text-[11px] font-bold text-red-200">
                    <span className="flex-1">{error}</span>
                    {lastFailed && (
                      <button type="button" onClick={() => { setError(''); send(lastFailed); }}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-red-500/25 px-2 py-1"><RotateCcw size={11} />{t('orion.retry')}</button>
                    )}
                  </div>
                )}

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
