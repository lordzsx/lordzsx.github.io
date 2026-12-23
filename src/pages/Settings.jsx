import { useState, useRef, useEffect, cloneElement, isValidElement } from 'react';
import { isWhitelisted } from '@/lib/contentFilter';
import { toast } from '@/components/ui/use-toast';
import ChangePassword from '@/components/ChangePassword';
import { Download, Upload, Trash2, CheckCircle, LogOut, Trash, Video, BookOpen, Shield, Lock, Unlock, Delete, Bell, UserX, Loader2, Palette, LayoutGrid, Type, Square, Sparkles, Star, Eye, Droplets, RotateCcw, Languages, Home as HomeIcon, Info, ChevronLeft, HardDrive, Mail, Database, User, Search, X, SlidersHorizontal, Keyboard } from 'lucide-react';
import { ACCENTS, BACKGROUNDS, CARD_SIZES, FONT_SIZES, RADII, TITLE_LANGS, START_PAGES, useAppearance, setAppearance, resetAppearance } from '../lib/appearance';
import { APP_VERSION, APP_RELEASE_DATE } from '../lib/releaseNotes';
import { RELEASE_HISTORY, localizeEntry } from '../lib/releaseHistory';
import CommunityLinks from '@/components/community/CommunityLinks';
import AnnouncePanel from '@/components/community/AnnouncePanel';
import ClearWhatsAppPanel from '@/components/community/ClearWhatsAppPanel';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { exportData, importData, saveData, clearUserData } from '../lib/storage';
import { base44 } from '@/api/base44Client';
import { canAccessAdmin } from '@/lib/auditLog';
import PermissionRequestModal from '@/components/admin/PermissionRequestModal';
import { clearAll as clearOfflineCache } from '@/lib/media/offlineCache';
import { CHAPTER_LANGS, chapterLangPref } from '@/lib/chapterLang';
import { LANGS, useLang } from '@/lib/i18n';
import { scopedMigrate } from '@/lib/accountScope';
import { useNavigate } from 'react-router-dom';
import { setPin, clearPin, isPinEnabled, verifyPin } from '../components/PinLock';
import { shortcutLabel } from '@/lib/playerShortcuts';
import { getPref, setPref } from '@/lib/prefs';

const PLAYER_QUALITY_OPTIONS = ['تلقائي', '1080p', '720p', '480p'];
const MANGA_BG_VALUES = ['#000000', '#1c1c1e', '#f2f2f2'];
const READER_MODE_IDS = ['rtl', 'ltr', 'vertical'];
const SUBTITLE_SIZES = ['sm', 'md', 'lg'];
const SUBTITLE_COLOR_VALUES = ['#ffffff', '#ffff00', '#39FF14'];

function subSizeLabel(sz, t) {
  const map = {
    sm: t('settings.subtitleSize.small'),
    md: t('settings.subtitleSize.medium'),
    lg: t('settings.subtitleSize.large'),
  };
  return map[sz] || sz;
}

function ToggleSwitch({ value, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!value}
      aria-label={label}
      onClick={() => onChange(!value)}
      className={`before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] w-12 h-6 rounded-full transition-colors relative ${value ? 'bg-primary/70' : 'bg-muted/50'}`}
    >
      <div className={`w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition-all ${value ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

function SettingRow({ icon, label, sub, children, stack = false }) {
  return (
    <div className={`border-t border-border/20 py-3 first:border-0 first:pt-0 ${stack ? 'space-y-2.5' : 'flex items-center justify-between gap-3'}`}>
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-neon/15 bg-neon/[0.07]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-foreground">{label}</p>
          {sub && <p className="text-[10.5px] leading-snug text-muted-foreground">{sub}</p>}
        </div>
      </div>
      {/* The switch has no text of its own: it is announced by the row's label. */}
      <div className={stack ? '' : 'flex-shrink-0'}>
        {isValidElement(children) && children.type === ToggleSwitch ? cloneElement(children, { label }) : children}
      </div>
    </div>
  );
}

function Segmented({ options, value, onChange }) {
  return (
    <div className="flex rounded-xl p-0.5 bg-muted/30 border border-border/40">
      {options.map(o => (
        <button key={o.id} onClick={() => onChange(o.id)}
          className={`min-h-9 flex-1 px-3 py-1.5 rounded-[10px] text-xs font-bold transition-all whitespace-nowrap ${value === o.id ? 'bg-neon text-primary-foreground shadow' : 'text-muted-foreground hover:text-foreground'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Section({ id, title, icon: Icon, children, delay = 0, tone, hidden = false }) {
  if (hidden) return null;
  const danger = tone === 'danger';
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className={`relative mb-3 scroll-mt-32 overflow-hidden rounded-3xl border bg-card/80 p-4 lg:p-5 ${danger ? 'border-red-500/25' : 'border-border/50'}`}
    >
      <span className={`pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${danger ? 'via-red-500/50' : 'via-neon/55'}`} />
      <h3 className={`mb-3 flex items-center gap-2.5 text-[13px] font-black ${danger ? 'text-red-400' : 'text-foreground'}`}>
        {Icon && (
          <span className={`flex h-8 w-8 items-center justify-center rounded-xl border ${danger ? 'border-red-500/25 bg-red-500/10' : 'border-neon/20 bg-neon/10'}`}>
            <Icon size={15} className={danger ? 'text-red-400' : 'text-neon'} />
          </span>
        )}
        {title}
      </h3>
      {children}
    </motion.section>
  );
}

function storageUsedKB() {
  try {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; }
    return Math.round((n * 2) / 1024);
  } catch { return 0; }
}

/* global __APP_BUILD__ */
const BUILD_ID = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';
const SECTIONS = [
  ['language', 'settings.section.language', 'language arabic english اللغة العربية الإنجليزية'],
  ['appearance', 'settings.section.appearance', 'theme color accent background cards font radius motion glass المظهر اللون الخلفية الخط'],
  ['content', 'settings.section.content', 'titles start page data saver notifications المحتوى العناوين الإشعارات'],
  ['player', 'settings.section.player', 'video player subtitles manga reader audio المشغل الترجمة القارئ'],
  ['shortcuts', 'settings.section.shortcuts', 'shortcuts keyboard keys controls mouse gestures اختصارات لوحة المفاتيح التحكم الماوس الإيماءات'],
  ['data', 'settings.section.data', 'export import backup cache storage البيانات تصدير استيراد النسخ'],
  ['security', 'settings.section.security', 'pin password lock auto lock الأمان كلمة المرور القفل'],
  ['account', 'settings.section.account', 'permission admin logout الحساب الصلاحيات الخروج'],
  ['about', 'settings.section.about', 'version build sources community about help privacy عن التطبيق الإصدار'],
  ['danger', 'settings.danger.title', 'delete clear all account danger حذف مسح الحساب الخطر'],
];

export default function Settings() {
  const navigate = useNavigate();
  const { lang, dir, setLang, t } = useLang();
  const [importStatus, setImportStatus] = useState(null);
  const [query, setQuery] = useState('');
  const [activeSection, setActiveSection] = useState('language');

  // Security state
  const [pinEnabled, setPinEnabled] = useState(() => isPinEnabled());
  const [pinStep, setPinStep] = useState(null); // 'set1' | 'set2' | 'disable'
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [autoLock, setAutoLock] = useState(() => {
    const v = getPref('autolock', 'immediately');
    return !v || v === 'never' ? 'immediately' : v;
  });

  const AUTO_LOCK_OPTIONS = [
    { value: 'immediately', label: t('settings.autoLock.immediately') },
    { value: '1', label: t('settings.autoLock.after1') },
    { value: '5', label: t('settings.autoLock.after5') },
    { value: '15', label: t('settings.autoLock.after15') },
    { value: '30', label: t('settings.autoLock.after30') },
    { value: '60', label: t('settings.autoLock.after60') },
    { value: 'restart', label: t('settings.autoLock.restart') },
  ];

  const handlePinDigit = (d, field) => {
    if (field === 'input') {
      if (pinInput.length < 4) setPinInput(p => p + d);
    } else {
      if (pinConfirm.length < 4) setPinConfirm(p => p + d);
    }
    setPinError('');
  };

  const handleSetPin = () => {
    if (pinInput.length !== 4) { setPinError(t('settings.pin.mustBe4Digits')); return; }
    if (pinStep === 'set1') { setPinStep('set2'); setPinConfirm(''); return; }
    if (pinConfirm !== pinInput) { setPinError(t('settings.pin.mismatch')); setPinConfirm(''); return; }
    setPin(pinInput);
    setPinEnabled(true);
    setPinStep(null); setPinInput(''); setPinConfirm(''); setPinError('');
  };

  const handleDisablePin = () => {
    if (!verifyPin(pinInput)) { setPinError(t('settings.pin.wrongCode')); setPinInput(''); return; }
    clearPin();
    setPinEnabled(false);
    setPinStep(null); setPinInput(''); setPinError('');
  };

  const PinDigitEntry = ({ value, onChange, label }) => (
    <div className="mb-4">
      <p className="text-xs text-muted-foreground mb-3 text-center">{label}</p>
      <div className="flex gap-3 justify-center mb-3">
        {[0,1,2,3].map(i => (
          <div key={i} className="w-3.5 h-3.5 rounded-full border-2 transition-all"
            style={{ borderColor: 'rgb(var(--neon-rgb))', background: value.length > i ? 'rgb(var(--neon-rgb))' : 'transparent' }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 max-w-[220px] mx-auto">
        {['1','2','3','4','5','6','7','8','9','','0','del'].map((d, i) => {
          if (d === '') return <div key={i} />;
          if (d === 'del') return (
            <button key={i} onClick={() => onChange(v => v.slice(0, -1))}
              className="h-12 rounded-xl flex items-center justify-center bg-white/5 border border-white/10">
              <Delete size={16} className="text-white/60" />
            </button>
          );
          return (
            <button key={i} onClick={() => { if (value.length < 4) { onChange(v => v + d); setPinError(''); } }}
              className="h-12 rounded-xl flex items-center justify-center bg-white/5 border border-white/10 active:bg-white/10">
              <span className="text-lg font-bold text-white">{d}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showPermReq, setShowPermReq] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { canAccessAdmin().then(setIsAdmin); }, []);

  useEffect(() => {
    const sections = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean);
    if (!sections.length) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveSection(visible.target.id);
    }, { rootMargin: '-140px 0px -55% 0px', threshold: [0.1, 0.5] });
    sections.forEach(section => observer.observe(section));
    return () => observer.disconnect();
  }, [query]);

  // Delete account (permanent, remote) — two-stage confirmation
  const [deleteStep, setDeleteStep] = useState(0); // 0 = none, 1 = warning, 2 = type DELETE
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [theme, setTheme] = useState(() => getPref('theme', 'dark'));
  const fileRef = useRef(null);

  // Player prefs
  const [playerQuality, setPlayerQuality] = useState(() => getPref('quality', 'تلقائي'));
  const [autoPlay, setAutoPlay] = useState(() => getPref('autoplay', true) !== false);
  const [subtitleSize, setSubtitleSize] = useState(() => getPref('subSize', 'md'));
  const [subtitleStyle, setSubtitleStyle] = useState(() => getPref('subStyle', 'broadcast'));
  const [subtitleFont, setSubtitleFont] = useState(() => getPref('subFont', 'tajawal'));
  const [subtitleColor, setSubtitleColor] = useState(() => getPref('subColor', '#ffffff'));
  const [subtitleBg, setSubtitleBg] = useState(() => getPref('subBg', true) !== false);

  // Manga prefs
  const [mangaReadMode, setMangaReadMode] = useState(() => getPref('mangaMode', 'vertical'));
  const [mangaFlipDir, setMangaFlipDir] = useState(() => getPref('mangaFlip', 'rtl'));
  const [dataSaver, setDataSaver] = useState(() => getPref('dataSaver', false) === true);
  const [chLangPref, setChLangPref] = useState(chapterLangPref);
  const [readerMode, setReaderMode] = useState(() => {
    const m = getPref('readerMode', 'vertical');
    if (m === 'paged') return getPref('readerRtl', true) === false ? 'ltr' : 'rtl';
    return m;
  });
  const [mangaBg, setMangaBg] = useState(() => getPref('mangaBg', '#000000'));

  const savePref = (key, val) => setPref(key, val);

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importData(file);
    } catch {
      toast({ title: t('settings.import.invalidFileTitle'), description: t('settings.import.invalidFileDesc') });
      e.target.value = '';
      return;
    }
    setImportStatus('success');
    setTimeout(() => setImportStatus(null), 3000);
    e.target.value = '';
  };

  const handleClearAll = () => {
    saveData({ anime: [], manga: [], characters: [], favorites: [], gameProgress: [] });
    setShowConfirmClear(false);
    window.location.reload();
  };

  const handleClearCache = () => {
    clearOfflineCache().catch(() => {});
    localStorage.removeItem(scopedMigrate('zord_activity_log'));
    try {
      Object.keys(localStorage).filter(k => k.startsWith('zord_jikan_cache:')).forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
    } catch {}
    toast({ title: t('settings.cache.clearedTitle'), description: t('settings.cache.clearedDesc') });
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('zord_theme', next);
    document.documentElement.classList.toggle('light', next === 'light');
  };

  const handleLogout = () => base44.auth.logout('/');

  // Wipe all local data tied to this account (prefs + library sections + PIN)
  const wipeLocalAccountData = () => {
    try {
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('zord_') || k.startsWith('user_')) localStorage.removeItem(k);
      });
      clearUserData();
      clearPin();
    } catch {}
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await base44.functions.invoke('delete-account');
      const data = res?.data ?? res;
      if (!data || data.success === false) throw new Error(data?.error || 'failed');
      // Remote delete succeeded → wipe local + sign out
      wipeLocalAccountData();
      base44.auth.logout('/');
    } catch (err) {
      setDeleting(false);
      setDeleteError(t('settings.danger.deleteAccountFailed'));
    }
  };

  const ap = useAppearance();
  const [storageKB, setStorageKB] = useState(storageUsedKB);
  const latest = localizeEntry(RELEASE_HISTORY[0], lang);
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const normalizedQuery = query.trim().toLowerCase();
  const sectionMatch = (id) => {
    if (!normalizedQuery) return true;
    const section = SECTIONS.find(([sid]) => sid === id);
    if (!section) return true;
    return `${t(section[1])} ${section[2] || ''}`.toLowerCase().includes(normalizedQuery);
  };
  const activeLang = LANGS.find(l => l.id === lang)?.nativeLabel || lang;
  const activeAccent = ACCENTS.find(a => a.id === ap.accent);

  return (
    <div className="p-4 lg:p-8 max-w-2xl mx-auto pb-28 lg:pb-10" dir={dir}>
      {/* Header card */}
      <div className="relative mb-3 overflow-hidden rounded-3xl border border-border/50 bg-card/80 p-4">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 130% at 0% 0%, rgb(var(--neon-rgb) / 0.14), transparent 62%)' }} />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-neon/25 bg-neon/10">
            <SlidersHorizontal size={19} className="text-neon" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-black text-foreground">{t('settings.title')}</h2>
            <p className="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">{t('settings.subtitle')}</p>
          </div>
          <span className="flex-shrink-0 rounded-full border border-neon/25 bg-neon/10 px-2 py-1 text-[9.5px] font-black text-neon">v{APP_VERSION}</span>
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-2">
          <button onClick={() => jump('language')} className="rounded-2xl border border-border/35 bg-background/45 p-2.5 text-start active:scale-[0.98]">
            <p className="text-[9px] font-bold text-muted-foreground">{t('settings.heroLanguage')}</p>
            <p className="mt-0.5 truncate text-[11px] font-black text-foreground">{activeLang}</p>
          </button>
          <button onClick={() => jump('data')} className="rounded-2xl border border-border/35 bg-background/45 p-2.5 text-start active:scale-[0.98]">
            <p className="text-[9px] font-bold text-muted-foreground">{t('settings.heroStorage')}</p>
            <p className="mt-0.5 truncate text-[11px] font-black text-foreground">{storageKB} KB</p>
          </button>
          <button onClick={() => jump('appearance')} className="rounded-2xl border border-border/35 bg-background/45 p-2.5 text-start active:scale-[0.98]">
            <p className="text-[9px] font-bold text-muted-foreground">{t('settings.heroAccent')}</p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] font-black text-foreground">
              <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: 'rgb(var(--neon-rgb))' }} />
              {activeAccent ? t(activeAccent.labelKey) : '—'}
            </p>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-3">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={t('settings.searchPlaceholder')}
          className="h-10 w-full rounded-2xl border border-border/45 bg-muted/20 pl-9 pr-9 text-[12px] font-bold text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-neon/45"
        />
        {query && (
          <button onClick={() => setQuery('')} aria-label={t('settings.cancel')} className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.06] text-muted-foreground">
            <X size={13} />
          </button>
        )}
      </div>

      {/* Quick jump */}
      <div className="sticky z-20 -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 py-2 no-scrollbar"
        style={{ top: 'var(--header-offset)', background: 'hsl(var(--background) / 0.98)' }}>
        {SECTIONS.filter(([id]) => sectionMatch(id)).map(([id, labelKey]) => (
          <button key={id} onClick={() => { setActiveSection(id); jump(id); }} aria-pressed={activeSection === id}
            className={`h-7 flex-shrink-0 rounded-full border px-3 text-[11px] font-bold transition-colors ${activeSection === id ? 'border-neon/35 bg-neon/10 text-neon' : 'border-border/40 bg-muted/30 text-muted-foreground hover:text-foreground'}`}>
            {t(labelKey)}
          </button>
        ))}
      </div>

      {normalizedQuery && SECTIONS.every(([id]) => !sectionMatch(id)) && (
        <div className="rounded-3xl border border-dashed border-border/50 bg-card/60 px-4 py-10 text-center">
          <Search size={22} className="mx-auto mb-2 text-muted-foreground/40" />
          <p className="text-sm font-bold text-foreground">{t('settings.searchEmpty')}</p>
        </div>
      )}

      {/* ── Language ── */}
      <Section hidden={!sectionMatch('language')} id="language" title={t('settings.section.language')} icon={Languages}>
        <SettingRow icon={<Languages size={15} className="text-neon" />} label={t('settings.language.label')} sub={t('settings.language.sub')} stack>
          <Segmented options={LANGS.map(l => ({ id: l.id, label: l.nativeLabel }))} value={lang} onChange={setLang} />
        </SettingRow>
      </Section>

      {/* ── Appearance ── */}
      <Section hidden={!sectionMatch('appearance')} id="appearance" title={t('settings.section.appearance')} icon={Palette}>
        {/* Live preview */}
        <div className="rounded-2xl border border-border/40 p-3 mb-3 bg-background">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-bold text-muted-foreground">{t('settings.appearance.livePreview')}</span>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-neon text-primary-foreground">{t('settings.appearance.primaryButton')}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[0, 1, 2, 3].map(i => (
              <div key={i}>
                <div className="aspect-[2/3] rounded-xl relative overflow-hidden border border-border/40"
                  style={{ background: `linear-gradient(160deg, rgb(var(--neon-rgb) / ${0.35 - i * 0.07}), hsl(var(--card)) 70%)` }}>
                  <span data-score className="absolute bottom-1 left-1 text-[9px] font-black text-white bg-black/60 rounded px-1">{(8.9 - i * 0.3).toFixed(1)}</span>
                </div>
                <div data-card-title className="h-2 rounded bg-muted/60 mt-1.5 w-4/5" />
              </div>
            ))}
          </div>
        </div>

        <SettingRow icon={<Palette size={15} className="text-neon" />} label={t('settings.appearance.accentColor')} sub={t(ACCENTS.find(a => a.id === ap.accent)?.labelKey)} stack>
          <div className="flex flex-wrap gap-2.5">
            {ACCENTS.map(a => (
              <button key={a.id} onClick={() => setAppearance({ accent: a.id })} aria-label={t(a.labelKey)} title={t(a.labelKey)}
                className={`w-9 h-9 rounded-full transition-all ${ap.accent === a.id ? 'ring-2 ring-offset-2 ring-offset-card ring-white scale-110' : 'opacity-80 hover:opacity-100'}`}
                style={{ background: `rgb(${a.rgb})`, boxShadow: `0 0 14px rgb(${a.rgb} / 0.45)` }} />
            ))}
          </div>
        </SettingRow>

        <SettingRow icon={<Droplets size={15} className="text-sky-400" />} label={t('settings.appearance.background')} sub={t('settings.appearance.backgroundSub')} stack>
          <div className="grid grid-cols-3 gap-2">
            {BACKGROUNDS.map(b => (
              <button key={b.id} onClick={() => setAppearance({ background: b.id })}
                className={`rounded-xl border p-2 flex items-center gap-2 transition-all ${ap.background === b.id ? 'border-neon' : 'border-border/40'}`}>
                <span className="w-6 h-6 rounded-lg border border-white/15" style={{ background: b.swatch }} />
                <span className="text-xs font-bold text-foreground">{t(b.labelKey)}</span>
              </button>
            ))}
          </div>
        </SettingRow>

        <SettingRow icon={<LayoutGrid size={15} className="text-violet-400" />} label={t('settings.appearance.cardSize')} sub={t('settings.appearance.cardSizeSub')} stack>
          <Segmented options={CARD_SIZES.map(o => ({ ...o, label: t(o.labelKey) }))} value={ap.cardSize} onChange={v => setAppearance({ cardSize: v })} />
        </SettingRow>

        <SettingRow icon={<Type size={15} className="text-amber-400" />} label={t('settings.appearance.fontSize')} stack>
          <Segmented options={FONT_SIZES.map(o => ({ ...o, label: t(o.labelKey) }))} value={ap.fontSize} onChange={v => setAppearance({ fontSize: v })} />
        </SettingRow>

        <SettingRow icon={<Square size={15} className="text-pink-400" />} label={t('settings.appearance.radius')} stack>
          <Segmented options={RADII.map(o => ({ ...o, label: t(o.labelKey) }))} value={ap.radius} onChange={v => setAppearance({ radius: v })} />
        </SettingRow>

        <SettingRow icon={<Star size={15} className="text-yellow-400" />} label={t('settings.appearance.showScores')}>
          <ToggleSwitch value={ap.showScores} onChange={v => setAppearance({ showScores: v })} />
        </SettingRow>
        <SettingRow icon={<Eye size={15} className="text-sky-400" />} label={t('settings.appearance.showTitles')}>
          <ToggleSwitch value={ap.showTitles} onChange={v => setAppearance({ showTitles: v })} />
        </SettingRow>
        <SettingRow icon={<Sparkles size={15} className="text-neon" />} label={t('settings.appearance.motion')} sub={t('settings.appearance.motionSub')}>
          <ToggleSwitch value={ap.motion} onChange={v => setAppearance({ motion: v })} />
        </SettingRow>
        <SettingRow icon={<Droplets size={15} className="text-violet-400" />} label={t('settings.appearance.glass')} sub={t('settings.appearance.glassSub')}>
          <ToggleSwitch value={ap.glass} onChange={v => setAppearance({ glass: v })} />
        </SettingRow>

        <button onClick={() => { resetAppearance(); toast({ title: t('settings.appearance.resetToast') }); }}
          className="mt-2 w-full flex items-center justify-center gap-2 h-10 rounded-xl text-xs font-bold text-muted-foreground border border-border/40 hover:text-foreground">
          <RotateCcw size={14} /> {t('settings.appearance.resetButton')}
        </button>
      </Section>

      {/* ── Content & browsing ── */}
      <Section hidden={!sectionMatch('content')} id="content" title={t('settings.section.content')} icon={LayoutGrid} delay={0.03}>
        <SettingRow icon={<Languages size={15} className="text-sky-400" />} label={t('settings.content.titleLang')} sub={t('settings.content.titleLangSub')} stack>
          <Segmented options={TITLE_LANGS.map(o => ({ ...o, label: t(o.labelKey) }))} value={ap.titleLang} onChange={v => setAppearance({ titleLang: v })} />
        </SettingRow>
        <SettingRow icon={<HomeIcon size={15} className="text-neon" />} label={t('settings.content.startPage')} sub={t('settings.content.startPageSub')}>
          <select value={ap.startPage} onChange={e => setAppearance({ startPage: e.target.value })}
            className="bg-muted/30 border border-border/40 text-foreground text-xs font-bold rounded-xl px-3 py-2 outline-none">
            {START_PAGES.map(o => <option key={o.id} value={o.id}>{t(o.labelKey)}</option>)}
          </select>
        </SettingRow>
        <SettingRow icon={<Video size={15} className="text-red-500" />} label={t('settings.content.introVideo')} sub={t('settings.content.introVideoSub')}>
          <button onClick={() => window.dispatchEvent(new Event('zord_play_intro'))} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-muted/30 text-foreground">{t('settings.content.watch')}</button>
        </SettingRow>
        <SettingRow icon={<HardDrive size={15} className="text-orange-400" />} label={t('settings.content.dataSaver')} sub={t('settings.content.dataSaverSub')}>
          <ToggleSwitch value={dataSaver} onChange={v => { setDataSaver(v); savePref('dataSaver', v); }} />
        </SettingRow>
        <SettingRow icon={<Bell size={15} className="text-violet-400" />} label={t('settings.content.notifications')} sub={t('settings.content.notificationsSub')}>
          <button onClick={() => navigate('/notifications')} className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-muted/30 text-foreground">
            {t('settings.content.open')} <ChevronLeft size={13} />
          </button>
        </SettingRow>
      </Section>

      {/* ── Player & reader ── */}
      <Section hidden={!sectionMatch('player')} id="player" title={t('settings.section.player')} icon={Video} delay={0.06}>
        <SettingRow label={t('settings.player.autoPlay')} sub={t('settings.player.autoPlaySub')}>
          <ToggleSwitch value={autoPlay} onChange={v => { setAutoPlay(v); savePref('autoplay', v); }} />
        </SettingRow>
        <SettingRow label={t('settings.player.subtitleSize')}>
          <div className="flex gap-1">
            {SUBTITLE_SIZES.map(sz => (
              <button key={sz} onClick={() => { setSubtitleSize(sz); savePref('subSize', sz); }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${subtitleSize === sz ? 'bg-neon text-primary-foreground' : 'bg-muted/30 text-muted-foreground'}`}>
                {subSizeLabel(sz, t)}
              </button>
            ))}
          </div>
        </SettingRow>
        <SettingRow label={t('settings.player.subtitleStyle')} stack>
          <Segmented
            options={[
              { id: 'broadcast', label: t('videoPlayer.styleBroadcast') },
              { id: 'official', label: t('videoPlayer.styleOfficial') },
              { id: 'outline', label: t('videoPlayer.styleOutline') },
              { id: 'box', label: t('videoPlayer.styleBox') },
              { id: 'clean', label: t('videoPlayer.styleClean') },
            ]}
            value={subtitleStyle}
            onChange={(v) => { setSubtitleStyle(v); savePref('subStyle', v); if (v === 'broadcast') { setSubtitleBg(true); savePref('subBg', true); } }}
          />
        </SettingRow>
        <SettingRow label={t('settings.player.subtitleFont')} stack>
          <Segmented
            options={[
              { id: 'tajawal', label: lang === 'ar' ? 'طجوال' : 'Tajawal' },
              { id: 'cairo', label: 'Cairo' },
              { id: 'kufi', label: lang === 'ar' ? 'كوفي' : 'Kufi' },
              { id: 'naskh', label: lang === 'ar' ? 'نسخ' : 'Naskh' },
              { id: 'system', label: lang === 'ar' ? 'النظام' : 'System' },
            ]}
            value={subtitleFont}
            onChange={(v) => { setSubtitleFont(v); savePref('subFont', v); }}
          />
        </SettingRow>
        <SettingRow label={t('settings.player.subtitleColor')}>
          <div className="flex gap-2">
            {SUBTITLE_COLOR_VALUES.map(value => {
              const label = { '#ffffff': t('settings.subtitleColor.white'), '#ffff00': t('settings.subtitleColor.yellow'), '#39FF14': t('settings.subtitleColor.green') }[value];
              return (
                <button key={value} onClick={() => { setSubtitleColor(value); savePref('subColor', value); }}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${subtitleColor === value ? 'border-neon scale-110' : 'border-border/40'}`}
                  style={{ background: value }} title={label} aria-label={label} />
              );
            })}
          </div>
        </SettingRow>
        <SettingRow label={t('settings.player.subtitleBg')} sub={t('settings.player.subtitleBgSub')}>
          <ToggleSwitch value={subtitleBg} onChange={v => { setSubtitleBg(v); savePref('subBg', v); }} />
        </SettingRow>
        <SettingRow icon={<Languages size={15} className="text-blue-400" />} label={t('settings.player.chapterLang')} sub={t('settings.player.chapterLangSub')} stack>
          <Segmented options={CHAPTER_LANGS.map(l => ({ ...l, label: l.id === 'auto' ? t('settings.player.auto') : l.label }))} value={chLangPref} onChange={v => { setChLangPref(v); setPref('chLang', v); }} />
        </SettingRow>
        <SettingRow icon={<BookOpen size={15} className="text-blue-400" />} label={t('settings.player.mangaReadMode')} sub={t('settings.player.mangaReadModeSub')} stack>
          <Segmented options={READER_MODE_IDS.map(id => ({ id, label: t(`settings.readerMode.${id}`) }))} value={readerMode} onChange={v => { setReaderMode(v); savePref('readerMode', v); }} />
        </SettingRow>
        <SettingRow icon={<BookOpen size={15} className="text-blue-400" />} label={t('settings.player.mangaReaderBg')} sub={t('settings.player.mangaReaderBgSub')}>
          <div className="flex gap-2">
            {MANGA_BG_VALUES.map(value => {
              const label = { '#000000': t('settings.mangaBg.amoled'), '#1c1c1e': t('settings.mangaBg.dark'), '#f2f2f2': t('settings.mangaBg.light') }[value];
              return (
                <button key={value} onClick={() => { setMangaBg(value); savePref('mangaBg', value); }}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${mangaBg === value ? 'border-neon scale-110' : 'border-border/40'}`}
                  style={{ background: value }} title={label} aria-label={label} />
              );
            })}
          </div>
        </SettingRow>
      </Section>

      {/* ── Controls & Shortcuts ── */}
      <Section hidden={!sectionMatch('shortcuts')} id="shortcuts" title={t('settings.section.shortcuts')} icon={Keyboard} delay={0.075}>
        <SettingRow icon={<Keyboard size={15} className="text-neon" />} label={t('settings.shortcuts.label')} sub={t('settings.shortcuts.sub')}>
          <button
            onClick={() => window.dispatchEvent(new Event('zord-open-shortcuts'))}
            className="flex items-center gap-1.5 rounded-xl border border-neon/30 bg-neon/10 px-3 py-1.5 text-[11px] font-black text-neon transition-transform active:scale-95"
          >
            <Keyboard size={13} /> {t('settings.shortcuts.open')}
          </button>
        </SettingRow>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            ['playPause', t('settings.shortcuts.play')],
            ['toggleSubLang', t('settings.shortcuts.subtitles')],
            ['fullscreen', t('settings.shortcuts.screen')],
            ['jumpForward', t('settings.shortcuts.seek')],
          ].map(([id, label]) => (
            <div key={id} className="flex items-center justify-between gap-2 rounded-xl border border-border/35 bg-muted/15 px-2.5 py-2">
              <span className="truncate text-[10px] font-bold text-muted-foreground">{label}</span>
              <kbd dir="ltr" className="rounded-md border border-white/10 bg-background/70 px-1.5 py-0.5 text-[9.5px] font-black text-foreground">{shortcutLabel(id)}</kbd>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{t('settings.shortcuts.hint')}</p>
      </Section>

      {/* ── Data ── */}
      <Section hidden={!sectionMatch('data')} id="data" title={t('settings.section.data')} icon={Database} delay={0.09}>
        <div className="grid grid-cols-3 gap-2">
          {[
            { icon: Download, label: t('settings.data.export'), sub: t('settings.data.exportSub'), onClick: exportData, cls: 'text-neon' },
            { icon: Upload, label: t('settings.data.import'), sub: t('settings.data.importSub'), onClick: () => fileRef.current?.click(), cls: 'text-blue-400' },
            { icon: Trash, label: t('settings.data.clearCache'), sub: t('settings.data.clearCacheSub'), onClick: () => { handleClearCache(); setStorageKB(storageUsedKB()); }, cls: 'text-orange-400' },
          ].map(({ icon: I, label, sub, onClick, cls }) => (
            <button key={label} onClick={onClick} className="rounded-2xl border border-border/40 bg-muted/20 py-3 flex flex-col items-center gap-1 active:scale-95 transition-transform">
              <I size={18} className={cls} />
              <span className="text-xs font-bold text-foreground">{label}</span>
              <span className="text-[9.5px] text-muted-foreground">{sub}</span>
            </button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
        {importStatus === 'success' && (
          <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-neon text-sm p-3 rounded-xl bg-neon/10 mt-3">
            <CheckCircle size={16} />{t('settings.data.importSuccess')}
          </motion.div>
        )}
        <div className="mt-3 rounded-2xl border border-border/35 bg-background/45 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold text-muted-foreground">{t('settings.data.storageUsage')}</span>
            <span className="text-[10.5px] font-black text-foreground tabular-nums">{storageKB} KB</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div className="h-full rounded-full bg-neon" style={{ width: `${Math.min(100, Math.max(2, (storageKB / 5120) * 100))}%` }} />
          </div>
          <p className="mt-2 text-[10px] leading-snug text-muted-foreground">{t('settings.data.storageNote', { kb: storageKB })}</p>
        </div>
      </Section>

      {/* ── Security ── */}
      <Section hidden={!sectionMatch('security')} id="security" title={t('settings.section.security')} icon={Shield} delay={0.12}>
        <ChangePassword />

        {/* PIN toggle */}
        <SettingRow
          icon={pinEnabled ? <Lock size={18} className="text-green-400" /> : <Unlock size={18} className="text-muted-foreground" />}
          label={t('settings.security.pinLabel')}
          sub={pinEnabled ? t('settings.security.pinEnabledSub') : t('settings.security.pinDisabledSub')}
        >
          <ToggleSwitch value={pinEnabled} onChange={v => {
            if (v) { setPinStep('set1'); setPinInput(''); setPinConfirm(''); setPinError(''); }
            else { setPinStep('disable'); setPinInput(''); setPinError(''); }
          }} />
        </SettingRow>

        {/* PIN setup UI */}
        <AnimatePresence>
          {pinStep && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mt-4 bg-[#111] rounded-2xl p-4 border border-border/20">
              {pinStep === 'set1' && (
                <PinDigitEntry value={pinInput} onChange={setPinInput} label={t('settings.pin.enterNew')} />
              )}
              {pinStep === 'set2' && (
                <PinDigitEntry value={pinConfirm} onChange={setPinConfirm} label={t('settings.pin.confirmNew')} />
              )}
              {pinStep === 'disable' && (
                <PinDigitEntry value={pinInput} onChange={setPinInput} label={t('settings.pin.enterCurrent')} />
              )}
              {pinError && <p className="text-red-400 text-xs text-center mb-2">{pinError}</p>}
              <div className="flex gap-2 mt-2">
                <button onClick={() => { setPinStep(null); setPinInput(''); setPinConfirm(''); setPinError(''); }}
                  className="flex-1 py-2 rounded-xl border border-border/30 text-xs text-muted-foreground">{t('settings.cancel')}</button>
                <button
                  onClick={pinStep === 'disable' ? handleDisablePin : handleSetPin}
                  disabled={(pinStep === 'set1' && pinInput.length < 4) || (pinStep === 'set2' && pinConfirm.length < 4) || (pinStep === 'disable' && pinInput.length < 4)}
                  className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-40"
                >
                  {pinStep === 'set1' ? t('settings.pin.next') : pinStep === 'set2' ? t('settings.pin.activate') : t('settings.pin.deactivate')}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Auto-lock */}
        {pinEnabled && (
          <SettingRow icon={<Lock size={18} className="text-blue-400" />} label={t('settings.security.autoLock')}>
            <select
              value={autoLock}
              onChange={e => { setAutoLock(e.target.value); setPref('autolock', e.target.value); }}
              className="appearance-none bg-muted/30 border border-border/40 text-foreground text-xs rounded-lg px-3 py-1.5 outline-none cursor-pointer"
            >
              {AUTO_LOCK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </SettingRow>
        )}
      </Section>

      {/* ── Account ── */}
      <Section hidden={!sectionMatch('account')} id="account" title={t('settings.section.account')} icon={User} delay={0.15}>
        <div className="space-y-2">
          <button onClick={() => setShowPermReq(true)} className="w-full flex items-center gap-3 rounded-2xl border border-border/40 bg-muted/20 p-3 text-right">
            <Lock size={18} className="text-yellow-400" />
            <div className="flex-1"><p className="text-sm font-bold">{t('settings.account.requestPermission')}</p><p className="text-[10.5px] text-muted-foreground">{t('settings.account.requestPermissionSub')}</p></div>
            <ChevronLeft size={15} className="text-muted-foreground/50" />
          </button>
          {isAdmin && (
            <button onClick={() => navigate('/admin')} className="w-full flex items-center gap-3 rounded-2xl border border-crimson/30 bg-crimson/10 p-3 text-right text-crimson">
              <Shield size={18} />
              <div className="flex-1"><p className="text-sm font-bold">{t('settings.account.adminPanel')}</p><p className="text-[10.5px] text-crimson/70">{t('settings.account.adminPanelSub')}</p></div>
              <ChevronLeft size={15} />
            </button>
          )}
          {isAdmin && <AnnouncePanel />}
          {isAdmin && <ClearWhatsAppPanel />}
          <button onClick={handleLogout} className="w-full flex items-center gap-3 rounded-2xl border border-red-500/30 p-3 text-right text-red-400 hover:bg-red-500/10">
            <LogOut size={18} />
            <div className="flex-1"><p className="text-sm font-bold">{t('settings.account.logout')}</p><p className="text-[10.5px] text-red-400/70">{t('settings.account.logoutSub')}</p></div>
          </button>
        </div>
      </Section>

      {/* ── About ── */}
      <Section hidden={!sectionMatch('about')} id="about" title={t('settings.section.about')} icon={Info} delay={0.18}>
        <div className="flex items-center gap-3 mb-3">
          <img decoding="async" src="/my-zord-logo-160.jpg" alt="My Zord" className="w-14 h-14 rounded-2xl" />
          <div>
            <p className="text-base font-black"><span className="text-white">My </span><span style={{ color: 'rgb(var(--neon-rgb))' }}>Zord</span></p>
            <p className="text-[11px] text-muted-foreground">{t('settings.about.tagline')}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] mb-3">
          {[
            [t('settings.about.version'), APP_VERSION],
            [t('settings.about.releaseDate'), APP_RELEASE_DATE],
            [t('settings.about.buildNumber'), String(BUILD_ID).slice(-6)],
            [t('settings.about.dataSources'), 'Jikan • AniList • Kitsu'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-muted/25 border border-border/30 px-3 py-2">
              <p className="text-muted-foreground">{k}</p>
              <p className="font-bold text-foreground truncate" dir="auto">{v}</p>
            </div>
          ))}
        </div>
        {isWhitelisted() && (
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-3 mb-3 text-[11px] leading-relaxed text-amber-200/90">
            {t('settings.about.whitelistNote')}
          </div>
        )}
        {latest && (
          <details className="rounded-2xl border border-border/40 bg-muted/15 p-3 mb-2">
            <summary className="text-xs font-black text-foreground cursor-pointer">{t('settings.about.whatsNew', { version: latest.version })}</summary>
            {latest.summary && <p className="mt-2 text-[11px] font-bold text-foreground/80 leading-relaxed">{latest.summary}</p>}
            <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground list-disc pr-4">
              {[...(latest.features || []), ...(latest.improvements || []), ...(latest.fixes || [])].slice(0, 12).map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </details>
        )}
        <div className="mb-3"><CommunityLinks /></div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => navigate('/about')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><Info size={14} /> {t('settings.about.aboutLink')}</button>
          <button onClick={() => navigate('/contact')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><Mail size={14} /> {t('settings.about.contactLink')}</button>
          <button onClick={() => navigate('/about#help')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><BookOpen size={14} /> {t('settings.about.helpLink')}</button>
          <button onClick={() => navigate('/about#privacy')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><Shield size={14} /> {t('settings.about.privacyLink')}</button>
        </div>
      </Section>

      {/* ── Danger zone ── */}
      <Section id="danger" hidden={!sectionMatch('danger')} title={t('settings.danger.title')} icon={Trash2} tone="danger" delay={0.2}>
        {!showConfirmClear ? (
          <Button onClick={() => setShowConfirmClear(true)} variant="outline" className="w-full h-12 justify-start gap-3 border-crimson/30 hover:bg-crimson/10 rounded-xl text-crimson">
            <Trash2 size={18} />
            <div className="text-right"><p className="text-sm font-medium">{t('settings.danger.clearAll')}</p><p className="text-[10px] text-crimson/60">{t('settings.danger.irreversible')}</p></div>
          </Button>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-crimson">{t('settings.danger.clearAllConfirm')}</p>
            <div className="flex gap-2">
              <Button onClick={handleClearAll} className="flex-1 bg-crimson text-white hover:bg-crimson/90 rounded-xl h-11">{t('settings.danger.confirmYes')}</Button>
              <Button onClick={() => setShowConfirmClear(false)} variant="outline" className="flex-1 border-border/50 rounded-xl h-11">{t('settings.cancel')}</Button>
            </div>
          </div>
        )}

        {/* ── Delete Account (permanent, remote) — separate from local data wipe ── */}
        <div className="border-t border-crimson/15 my-4" />

        {deleteStep === 0 && (
          <Button
            onClick={() => { setDeleteStep(1); setDeleteError(''); setDeleteConfirmText(''); }}
            variant="outline"
            className="w-full h-12 justify-start gap-3 border-red-500/50 hover:bg-red-500/10 rounded-xl text-red-500"
          >
            <UserX size={18} />
            <div className="text-right">
              <p className="text-sm font-medium">{t('settings.danger.deleteAccount')}</p>
              <p className="text-[10px] text-red-500/60">{t('settings.danger.deleteAccountSub')}</p>
            </div>
          </Button>
        )}

        {deleteStep === 1 && (
          <div className="space-y-3 rounded-xl bg-red-500/5 border border-red-500/30 p-4">
            <p className="text-sm font-bold text-red-400">⚠️ {t('settings.danger.deleteAccountWarningTitle')}</p>
            <p className="text-xs text-muted-foreground leading-5">
              {t('settings.danger.deleteAccountWarningBody')}
            </p>
            <div className="flex gap-2">
              <Button onClick={() => setDeleteStep(2)} className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-xl h-10">{t('settings.danger.proceed')}</Button>
              <Button onClick={() => { setDeleteStep(0); setDeleteError(''); }} variant="outline" className="flex-1 border-border/50 rounded-xl h-10">{t('settings.cancel')}</Button>
            </div>
          </div>
        )}

        {deleteStep === 2 && (
          <div className="space-y-3 rounded-xl bg-red-500/5 border border-red-500/30 p-4">
            <p className="text-xs text-muted-foreground">
              {t('settings.danger.typeToConfirm')} <span className="font-black text-red-400 tracking-widest">DELETE</span>
            </p>
            <input
              value={deleteConfirmText}
              onChange={e => setDeleteConfirmText(e.target.value)}
              disabled={deleting}
              placeholder="DELETE"
              dir="ltr"
              className="w-full bg-background border border-border/40 rounded-xl px-3 h-11 text-sm text-foreground outline-none text-center tracking-widest font-bold"
            />
            {deleteError && <p className="text-xs text-red-400 text-center">{deleteError}</p>}
            <div className="flex gap-2">
              <Button
                onClick={handleDeleteAccount}
                disabled={deleting || deleteConfirmText !== 'DELETE'}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-xl h-11 disabled:opacity-40"
              >
                {deleting ? <Loader2 size={16} className="animate-spin mx-auto" /> : t('settings.danger.deleteButton')}
              </Button>
              <Button
                onClick={() => { setDeleteStep(0); setDeleteConfirmText(''); setDeleteError(''); }}
                variant="outline"
                disabled={deleting}
                className="flex-1 border-border/50 rounded-xl h-11"
              >
                {t('settings.cancel')}
              </Button>
            </div>
          </div>
        )}
      </Section>

      <PermissionRequestModal open={showPermReq} onClose={() => setShowPermReq(false)} />
    </div>
  );
}
