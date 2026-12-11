import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Sparkles, Trash2, ShieldCheck, BarChart3, MessageCircle, Copy, Check, Lightbulb, Compass, Flame, Heart } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { getSection, getFavorites } from '@/lib/storage';

/**
 * Nova — the AI companion. Chats through the `nova-chat` Supabase function
 * (Gemini). The user picks what Nova may see: nothing, a short library
 * summary, or the full library list. History is kept per account on this device.
 */

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/nova-chat`;
const PRIVACY = [
  { value: 'none', title: 'لا شيء', desc: 'Nova يجيب بدون معرفة مكتبتك' },
  { value: 'summary', title: 'ملخص المكتبة', desc: 'أعداد وتصنيفات وأكثر ما تحب، بدون القائمة كاملة' },
  { value: 'full', title: 'المكتبة كاملة', desc: 'العناوين والحالات والتقدم لأفضل اقتراحات' },
];
const SUGGESTIONS = [
  { text: 'اقترح لي أنمي يشبه ما أحبه', Icon: Lightbulb },
  { text: 'ما الذي أتابعه الآن وتوقفت عنه؟', Icon: Compass },
  { text: 'أعطني مانهوا أكشن قصيرة', Icon: Flame },
  { text: 'حلّل ذوقي في الأنمي', Icon: Heart },
];
const timeOf = (t) => { try { return new Date(t).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

function storeKey(uid, k) { return `zord_nova_${k}_${uid || 'guest'}`; }
function load(uid, k, d) { try { return JSON.parse(localStorage.getItem(storeKey(uid, k))) ?? d; } catch { return d; } }
function save(uid, k, v) { try { localStorage.setItem(storeKey(uid, k), JSON.stringify(v)); } catch { /* full */ } }

function libraryStats() {
  const anime = getSection('anime') || [];
  const manga = getSection('manga') || [];
  const all = [...anime, ...manga];
  const by = (list, s) => list.filter((i) => i.status === s).length;
  const genres = {};
  all.forEach((i) => String(i.genre || '').split(/[,،]/).map((g) => g.trim()).filter(Boolean).forEach((g) => { genres[g] = (genres[g] || 0) + 1; }));
  const scored = all.filter((i) => Number(i.score) > 0);
  return {
    anime: anime.length, manga: manga.length,
    watching: by(anime, 'يشاهد حالياً'), reading: by(manga, 'يقرأ حالياً'),
    completed: all.filter((i) => i.status === 'مكتمل').length,
    dropped: all.filter((i) => i.status === 'متروك').length,
    favorites: (getFavorites() || []).length,
    avgScore: scored.length ? (scored.reduce((a, i) => a + Number(i.score), 0) / scored.length).toFixed(1) : null,
    topGenres: Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 6),
  };
}

function librarySnapshot(mode) {
  if (mode === 'none') return '';
  const s = libraryStats();
  const head = `Anime: ${s.anime}, Manga/Manhwa/Manhua: ${s.manga}, watching: ${s.watching}, reading: ${s.reading}, completed: ${s.completed}, dropped: ${s.dropped}, favorites: ${s.favorites}, average score: ${s.avgScore ?? 'n/a'}. Top genres: ${s.topGenres.map(([g, n]) => `${g} (${n})`).join(', ')}.`;
  if (mode === 'summary') return head;
  const line = (i, sec) => `- [${sec}] ${i.title} | ${i.type || ''} | ${i.status || ''}${i.score ? ` | score ${i.score}` : ''}`;
  const rows = [...(getSection('anime') || []).map((i) => line(i, 'anime')), ...(getSection('manga') || []).map((i) => line(i, 'manga'))];
  return `${head}\n${rows.slice(0, 300).join('\n')}`;
}

export default function NovaPanel({ open, onClose }) {
  const [uid, setUid] = useState(null);
  const [consent, setConsent] = useState(null);
  const [privacy, setPrivacy] = useState('summary');
  const [spoilers, setSpoilers] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('chat');
  const endRef = useRef(null);
  const taRef = useRef(null);
  const [copied, setCopied] = useState(-1);
  const copy = (text, i) => { navigator.clipboard?.writeText(text).then(() => { setCopied(i); setTimeout(() => setCopied(-1), 1400); }).catch(() => {}); };
  useEffect(() => { const el = taRef.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 120)}px`; } }, [input]);

  useEffect(() => {
    if (!open) return;
    supabase.auth.getSession().then(({ data }) => {
      const id = data.session?.user?.id || null;
      setUid(id);
      setConsent(load(id, 'consent', false));
      setPrivacy(load(id, 'privacy', 'summary'));
      setSpoilers(load(id, 'spoilers', false));
      setMessages(load(id, 'history', []));
    });
  }, [open]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);
  const stats = useMemo(() => (open ? libraryStats() : null), [open, tab]);

  const accept = () => {
    save(uid, 'consent', true); save(uid, 'privacy', privacy); save(uid, 'spoilers', spoilers);
    setConsent(true);
  };

  const send = async (text) => {
    const t = (text ?? input).trim();
    if (!t || busy) return;
    const next = [...messages, { role: 'user', text: t, at: Date.now() }];
    setMessages(next); setInput(''); setBusy(true);
    let reply; let sources = [];
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch(FN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${data.session?.access_token || ''}`,
        },
        body: JSON.stringify({
          messages: next.map(({ role, text: m }) => ({ role, text: m })),
          library: librarySnapshot(privacy),
          profile: { spoilers: spoilers ? 'allowed when asked' : 'never' },
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.text) { reply = j.text; sources = Array.isArray(j.sources) ? j.sources.filter(x => /^https:\/\//.test(x?.url)) : []; }
      else if (j.error === 'not_configured') reply = 'Nova جاهز لكن مفتاح الذكاء الاصطناعي لم يُضبط بعد على الخادم. سيعمل فور إضافته.';
      else if (j.error === 'rate_limited') reply = 'Nova مشغول الآن أو انتهت حصته اليومية المجانية. حاول بعد قليل.';
      else if (res.status === 401) reply = 'سجّل الدخول أولاً لتتحدث مع Nova.';
      else reply = 'تعذّر الوصول إلى Nova الآن. حاول مرة أخرى بعد قليل.';
    } catch {
      reply = 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.';
    }
    const done = [...next, { role: 'assistant', text: reply, sources, at: Date.now() }].slice(-60);
    setMessages(done); save(uid, 'history', done); setBusy(false);
  };

  const clear = () => { setMessages([]); save(uid, 'history', []); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center" dir="rtl"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
          <motion.div onClick={(e) => e.stopPropagation()}
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
            style={{ height: 'min(88dvh, 760px)', background: 'linear-gradient(180deg,#120a1f 0%,#07050c 40%)', border: '1px solid rgba(139,92,246,0.35)' }}>

            {/* header */}
            <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(139,92,246,0.2)' }}>
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: 'radial-gradient(circle,#8b5cf6 0%,#4c1d95 100%)', boxShadow: '0 0 18px rgba(139,92,246,0.6)' }}>
                  <Sparkles size={20} className="text-white" fill="white" />
                </div>
                <div>
                  <p className="text-base font-black text-white">Nova</p>
                  <p className="text-[11px] text-violet-300/80">رفيقك الذكي في My Zord</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {consent && (
                  <>
                    <div className="flex rounded-xl p-0.5 bg-white/5 border border-white/10">
                      {[['chat', 'محادثة', MessageCircle], ['stats', 'تحليل', BarChart3]].map(([k, label, Ic]) => (
                        <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${tab === k ? 'bg-violet-600 text-white' : 'text-violet-200/70'}`}>
                          <Ic size={13} /> {label}
                        </button>
                      ))}
                    </div>
                    <button aria-label="الخصوصية" title="تغيير ما يراه Nova" onClick={() => setConsent(false)} className="rounded-xl p-2 text-violet-200/70 hover:bg-white/5"><ShieldCheck size={16} /></button>
                  </>
                )}
                <button aria-label="إغلاق" onClick={onClose} className="mr-1 rounded-xl p-2 text-white/70 hover:bg-white/5"><X size={18} /></button>
              </div>
            </div>

            {/* consent */}
            {consent === false && (
              <div className="flex-1 overflow-y-auto p-5">
                <div className="mb-4 flex items-center gap-2 text-violet-200"><ShieldCheck size={18} /><p className="text-sm font-bold">قبل أن تبدأ</p></div>
                <p className="text-sm leading-7 text-white/75">
                  Nova يستخدم نموذج Gemini من Google للرد عليك. رسائلك، وما تسمح به من مكتبتك، تُرسل إلى Google عبر خادم My Zord لتوليد الرد.
                  لا تُرسل كلمات المرور أو بريدك. اختر ما يراه Nova:
                </p>
                <div className="mt-4 space-y-2">
                  {PRIVACY.map((p) => (
                    <button key={p.value} onClick={() => setPrivacy(p.value)}
                      className={`w-full rounded-2xl border px-4 py-3 text-right ${privacy === p.value ? 'border-violet-500 bg-violet-500/15' : 'border-white/10 bg-white/[0.03]'}`}>
                      <p className="text-sm font-bold text-white">{p.title}</p>
                      <p className="text-[11px] text-white/55">{p.desc}</p>
                    </button>
                  ))}
                </div>
                <label className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 px-4 py-3">
                  <span className="text-sm text-white">السماح بحرق الأحداث عند طلبي فقط</span>
                  <input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} className="h-5 w-5 accent-violet-600" />
                </label>
                <button onClick={accept} className="mt-5 w-full rounded-2xl py-3 text-sm font-black text-white" style={{ background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}>حفظ والمتابعة</button>
                <button onClick={() => { save(uid, 'consent', false); save(uid, 'history', []); setMessages([]); onClose(); }} className="mt-2 w-full rounded-2xl py-2.5 text-xs font-bold text-white/60">إلغاء الموافقة وحذف المحادثات</button>
              </div>
            )}

            {/* stats */}
            {consent && tab === 'stats' && stats && (
              <div className="flex-1 overflow-y-auto p-4">
                <div className="grid grid-cols-3 gap-2">
                  {[['أنمي', stats.anime], ['مانجا', stats.manga], ['مكتمل', stats.completed], ['أشاهد', stats.watching], ['أقرأ', stats.reading], ['متروك', stats.dropped]].map(([k, v]) => (
                    <div key={k} className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-3 text-center">
                      <p className="text-xl font-black text-white">{v}</p><p className="text-[11px] text-violet-200/70">{k}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-violet-200/80">متوسط تقييمك: <b className="text-white">{stats.avgScore ?? '—'}</b> • المفضلة: <b className="text-white">{stats.favorites}</b></p>
                <p className="mt-4 mb-2 text-sm font-bold text-white">تصنيفاتك الأكثر</p>
                {stats.topGenres.length === 0 && <p className="text-xs text-white/50">أضف أعمالاً لمكتبتك لتظهر هنا.</p>}
                {stats.topGenres.map(([g, n]) => (
                  <div key={g} className="mb-1.5 flex items-center gap-2 text-xs text-white/80">
                    <span className="w-24 truncate">{g}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-500" style={{ width: `${(n / stats.topGenres[0][1]) * 100}%` }} /></div>
                    <span className="w-6 text-white/50">{n}</span>
                  </div>
                ))}
                <button onClick={() => { setTab('chat'); send('حلّل ذوقي بناءً على مكتبتي واقترح 5 أعمال جديدة'); }}
                  className="mt-5 w-full rounded-2xl py-3 text-sm font-black text-white" style={{ background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}>اطلب من Nova تحليلاً واقتراحات</button>
              </div>
            )}

            {/* chat */}
            {consent && tab === 'chat' && (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {messages.length === 0 && (
                    <div className="pt-4 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl" style={{ background: 'radial-gradient(circle,#8b5cf6 0%,#4c1d95 100%)', boxShadow: '0 0 28px rgba(139,92,246,0.55)' }}>
                        <Sparkles size={30} className="text-white" fill="white" />
                      </div>
                      <p className="mt-3 text-base font-black text-white">مرحباً! أنا Nova</p>
                      <p className="mt-1 text-xs text-white/55">اسألني عن أي أنمي أو مانجا، أو اطلب اقتراحات من ذوقك.</p>
                      <div className="mt-5 grid grid-cols-2 gap-2">
                        {SUGGESTIONS.map(({ text, Icon }) => (
                          <button key={text} onClick={() => send(text)} className="flex flex-col items-start gap-2 rounded-2xl border border-violet-500/25 bg-violet-500/10 p-3 text-right active:scale-[0.97]">
                            <Icon size={16} className="text-violet-300" />
                            <span className="text-xs font-bold leading-5 text-violet-50">{text}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {messages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}>
                      <div className={`selectable max-w-[85%] ${m.role === 'user' ? 'whitespace-pre-wrap' : ''} rounded-2xl px-3.5 py-2.5 text-sm leading-7 ${m.role === 'user' ? 'rounded-tr-md bg-white/10 text-white' : 'rounded-tl-md text-white'}`}
                        style={m.role === 'user' ? undefined : { background: 'linear-gradient(135deg,rgba(139,92,246,0.28),rgba(109,40,217,0.18))', border: '1px solid rgba(139,92,246,0.3)' }} dir="auto">
                        {m.role === 'user' ? m.text : (
                          <ReactMarkdown
                            allowedElements={['p', 'strong', 'em', 'ul', 'ol', 'li', 'br', 'code', 'h3', 'h4']}
                            unwrapDisallowed
                            components={{
                              p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
                              ul: ({ children }) => <ul className="list-disc ps-5 space-y-0.5 my-1">{children}</ul>,
                              ol: ({ children }) => <ol className="list-decimal ps-5 space-y-0.5 my-1">{children}</ol>,
                              strong: ({ children }) => <strong className="font-black text-violet-100">{children}</strong>,
                              h3: ({ children }) => <p className="font-black mt-1">{children}</p>,
                              h4: ({ children }) => <p className="font-bold mt-1">{children}</p>,
                            }}
                          >{m.text}</ReactMarkdown>
                        )}
                        <div className="mt-1.5 flex items-center justify-between gap-3 text-[9.5px] text-white/35">
                          <span>{timeOf(m.at)}</span>
                          {m.role !== 'user' && (
                            <button onClick={() => copy(m.text, i)} aria-label="نسخ" className="flex items-center gap-1 hover:text-white/70">
                              {copied === i ? <><Check size={11} /> تم النسخ</> : <><Copy size={11} /> نسخ</>}
                            </button>
                          )}
                        </div>
                        {m.role !== 'user' && m.sources?.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                            {m.sources.map((src, k) => (
                              <a key={k} href={src.url} target="_blank" rel="noopener noreferrer"
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-violet-100 hover:bg-white/15">{src.title}</a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {busy && (
                    <div className="flex justify-end"><div className="flex items-center gap-1.5 rounded-2xl px-4 py-3" style={{ background: 'rgba(139,92,246,0.15)' }} aria-label="Nova يكتب">{[0, 1, 2].map(d => <span key={d} className="h-2 w-2 rounded-full bg-violet-300 animate-bounce" style={{ animationDelay: `${d * 140}ms` }} />)}</div></div>
                  )}
                  <div ref={endRef} />
                </div>
                <div className="flex items-end gap-2 p-3" style={{ borderTop: '1px solid rgba(139,92,246,0.2)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
                  {messages.length > 0 && <button aria-label="مسح المحادثة" onClick={clear} className="rounded-xl p-2.5 text-white/50 hover:text-red-400"><Trash2 size={18} /></button>}
                  <textarea ref={taRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                    placeholder="اكتب رسالتك لـ Nova…" className="flex-1 resize-none rounded-2xl border border-violet-500/25 bg-black/40 px-4 py-3 text-sm text-white outline-none focus:border-violet-500" dir="auto" />
                  <button aria-label="إرسال" onClick={() => send()} disabled={busy || !input.trim()} className="rounded-2xl p-3 text-white disabled:opacity-40" style={{ background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}>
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
