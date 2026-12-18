import { useState, useRef, useEffect } from 'react';
import { isWhitelisted } from '@/lib/contentFilter';
import { toast } from '@/components/ui/use-toast';
import ChangePassword from '@/components/ChangePassword';
import { Download, Upload, Trash2, CheckCircle, LogOut, UserCircle, Trash, Video, BookOpen, Shield, Lock, Unlock, Delete, Bell, UserX, Loader2, Palette, LayoutGrid, Type, Square, Sparkles, Star, Eye, Droplets, RotateCcw, Languages, Home as HomeIcon, Info, ChevronLeft, HardDrive, Mail, Database, User } from 'lucide-react';
import { ACCENTS, BACKGROUNDS, CARD_SIZES, FONT_SIZES, RADII, TITLE_LANGS, START_PAGES, useAppearance, setAppearance, resetAppearance } from '../lib/appearance';
import { APP_VERSION, APP_RELEASE_DATE } from '../lib/releaseNotes';
import { RELEASE_HISTORY } from '../lib/releaseHistory';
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
import { scopedMigrate } from '@/lib/accountScope';
import { LANGS, useLang } from '@/lib/i18n';
import { useNavigate } from 'react-router-dom';
import { setPin, clearPin, isPinEnabled, verifyPin } from '../components/PinLock';

const PLAYER_QUALITY_OPTIONS = ['تلقائي', '1080p', '720p', '480p'];
const MANGA_BG_OPTIONS = [
  { label: 'أسود AMOLED', value: '#000000' },
  { label: 'رمادي داكن', value: '#1c1c1e' },
  { label: 'فاتح', value: '#f2f2f2' },
];
const READER_MODES = [
  { id: 'rtl', label: 'يمين ← يسار' },
  { id: 'ltr', label: 'يسار → يمين' },
  { id: 'vertical', label: 'ويبتون' },
];
const SUBTITLE_SIZES = ['صغير', 'متوسط', 'كبير'];
const SUBTITLE_COLORS = [
  { label: 'أبيض', value: '#ffffff' },
  { label: 'أصفر', value: '#ffff00' },
  { label: 'أخضر', value: '#39FF14' },
];

function ToggleSwitch({ value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`w-12 h-6 rounded-full transition-colors relative ${value ? 'bg-primary/70' : 'bg-muted/50'}`}
    >
      <div className={`w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition-all ${value ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

function SettingRow({ icon, label, sub, children, stack = false }) {
  return (
    <div className={`py-3 border-t border-border/20 first:border-0 first:pt-0 ${stack ? 'space-y-2.5' : 'flex items-center justify-between gap-3'}`}>
      <div className="flex items-center gap-3 min-w-0">
        {icon && <span className="w-8 h-8 rounded-xl bg-muted/40 flex items-center justify-center flex-shrink-0">{icon}</span>}
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">{label}</p>
          {sub && <p className="text-[10.5px] text-muted-foreground leading-snug">{sub}</p>}
        </div>
      </div>
      <div className={stack ? '' : 'flex-shrink-0'}>{children}</div>
    </div>
  );
}

function Segmented({ options, value, onChange }) {
  return (
    <div className="flex rounded-xl p-0.5 bg-muted/30 border border-border/40">
      {options.map(o => (
        <button key={o.id} onClick={() => onChange(o.id)}
          className={`flex-1 px-3 py-1.5 rounded-[10px] text-xs font-bold transition-all whitespace-nowrap ${value === o.id ? 'bg-neon text-primary-foreground shadow' : 'text-muted-foreground hover:text-foreground'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Section({ id, title, icon: Icon, children, delay = 0, tone }) {
  return (
    <motion.section id={id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
      className={`scroll-mt-28 rounded-3xl bg-card border p-4 lg:p-5 mb-3 ${tone === 'danger' ? 'border-red-500/25' : 'border-border/50'}`}>
      <h3 className={`text-[13px] font-black mb-3 flex items-center gap-2 ${tone === 'danger' ? 'text-red-400' : 'text-foreground'}`}>
        {Icon && <Icon size={16} className={tone === 'danger' ? 'text-red-400' : 'text-neon'} />} {title}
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
  ['language', 'settings.section.language'], ['appearance', 'settings.section.appearance'],
  ['content', 'settings.section.content'], ['player', 'settings.section.player'],
  ['data', 'settings.section.data'], ['security', 'settings.section.security'],
  ['account', 'settings.section.account'], ['about', 'settings.section.about'],
];

export default function Settings() {
  const navigate = useNavigate();
  const [importStatus, setImportStatus] = useState(null);

  // Security state
  const [pinEnabled, setPinEnabled] = useState(() => isPinEnabled());
  const [pinStep, setPinStep] = useState(null); // 'set1' | 'set2' | 'disable'
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [autoLock, setAutoLock] = useState(() => {
    const v = localStorage.getItem('zord_autolock');
    return !v || v === 'never' ? 'immediately' : v;
  });

  const AUTO_LOCK_OPTIONS = [
    { value: 'immediately', label: 'فوراً عند الخروج' },
    { value: '1', label: 'بعد دقيقة' },
    { value: '5', label: 'بعد 5 دقائق' },
    { value: '15', label: 'بعد 15 دقيقة' },
    { value: '30', label: 'بعد 30 دقيقة' },
    { value: '60', label: 'بعد ساعة' },
    { value: 'restart', label: 'عند إعادة التشغيل فقط' },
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
    if (pinInput.length !== 4) { setPinError('الرمز يجب أن يكون 4 أرقام'); return; }
    if (pinStep === 'set1') { setPinStep('set2'); setPinConfirm(''); return; }
    if (pinConfirm !== pinInput) { setPinError('الرمزان غير متطابقين'); setPinConfirm(''); return; }
    setPin(pinInput);
    setPinEnabled(true);
    setPinStep(null); setPinInput(''); setPinConfirm(''); setPinError('');
  };

  const handleDisablePin = () => {
    if (!verifyPin(pinInput)) { setPinError('رمز خاطئ'); setPinInput(''); return; }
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
            style={{ borderColor: '#DC143C', background: value.length > i ? '#DC143C' : 'transparent' }} />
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

  // Delete account (permanent, remote) — two-stage confirmation
  const [deleteStep, setDeleteStep] = useState(0); // 0 = none, 1 = warning, 2 = type DELETE
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('zord_theme') || 'dark');
  const fileRef = useRef(null);

  // Player prefs
  const [playerQuality, setPlayerQuality] = useState(() => localStorage.getItem('zord_quality') || 'تلقائي');
  const [autoPlay, setAutoPlay] = useState(() => localStorage.getItem('zord_autoplay') !== 'false');
  const [subtitleSize, setSubtitleSize] = useState(() => localStorage.getItem('zord_sub_size') || 'متوسط');
  const [subtitleColor, setSubtitleColor] = useState(() => localStorage.getItem('zord_sub_color') || '#ffffff');
  const [subtitleBg, setSubtitleBg] = useState(() => localStorage.getItem('zord_sub_bg') !== 'false');

  // Manga prefs
  const [mangaReadMode, setMangaReadMode] = useState(() => localStorage.getItem('zord_manga_mode') || 'vertical');
  const [mangaFlipDir, setMangaFlipDir] = useState(() => localStorage.getItem('zord_manga_flip') || 'rtl');
  const [dataSaver, setDataSaver] = useState(() => localStorage.getItem('zord_data_saver') === 'true');
  const [chLangPref, setChLangPref] = useState(chapterLangPref);
  const [readerMode, setReaderMode] = useState(() => {
    const m = localStorage.getItem('zord_reader_mode') || 'vertical';
    if (m === 'paged') return localStorage.getItem('zord_reader_rtl') === 'false' ? 'ltr' : 'rtl';
    return m;
  });
  const [mangaBg, setMangaBg] = useState(() => localStorage.getItem('zord_manga_bg') || '#000000');

  const savePref = (key, val) => localStorage.setItem(key, String(val));

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importData(file);
    } catch {
      toast({ title: 'الملف غير صالح', description: 'اختر ملف نسخة احتياطية بصيغة JSON صدّرته من My Zord.' });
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
    localStorage.removeItem('zord_activity_log');
    try {
      Object.keys(localStorage).filter(k => k.startsWith('zord_jikan_cache:')).forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
    } catch {}
    toast({ title: 'تم مسح ذاكرة التخزين المؤقت', description: 'مكتبتك وحسابك لم يتأثرا.' });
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
      setDeleteError('تعذر حذف الحساب. يرجى المحاولة مرة أخرى.');
    }
  };

  const ap = useAppearance();
  const { lang, dir, setLang, t } = useLang();
  const [me, setMe] = useState(null);
  useEffect(() => { base44.auth.me().then(setMe).catch(() => {}); }, []);
  const [storageKB, setStorageKB] = useState(storageUsedKB);
  const latest = RELEASE_HISTORY[0];
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="p-4 lg:p-8 max-w-2xl mx-auto pb-28 lg:pb-10" dir={dir}>
      <div className="mb-3">
        <h2 className="text-xl font-black text-foreground">{t('settings.title')}</h2>
        <p className="text-[11px] text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      {/* Quick jump */}
      <div className="sticky z-20 -mx-4 px-4 py-2 mb-2 flex gap-1.5 overflow-x-auto no-scrollbar"
        style={{ top: 'var(--header-offset)', background: 'hsl(var(--background) / 0.92)', backdropFilter: 'blur(16px)' }}>
        {SECTIONS.map(([id, labelKey]) => (
          <button key={id} onClick={() => jump(id)} className="flex-shrink-0 px-3 h-7 rounded-full text-[11px] font-bold bg-muted/30 text-muted-foreground border border-border/40 hover:text-foreground">
            {t(labelKey)}
          </button>
        ))}
      </div>

      {/* ── Language ── */}
      <Section id="language" title={t('settings.section.language')} icon={Languages}>
        <SettingRow icon={<Languages size={15} className="text-neon" />} label={t('settings.language.label')} sub={t('settings.language.sub')} stack>
          <Segmented options={LANGS.map(l => ({ id: l.id, label: l.nativeLabel }))} value={lang} onChange={setLang} />
        </SettingRow>
      </Section>

      {/* ── Appearance ── */}
      <Section id="appearance" title={t('settings.section.appearance')} icon={Palette}>
        {/* Live preview */}
        <div className="rounded-2xl border border-border/40 p-3 mb-3 bg-background">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-bold text-muted-foreground">معاينة مباشرة</span>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-neon text-primary-foreground">زر رئيسي</span>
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

        <SettingRow icon={<Palette size={15} className="text-neon" />} label="اللون الرئيسي" sub={ACCENTS.find(a => a.id === ap.accent)?.label} stack>
          <div className="flex flex-wrap gap-2.5">
            {ACCENTS.map(a => (
              <button key={a.id} onClick={() => setAppearance({ accent: a.id })} aria-label={a.label} title={a.label}
                className={`w-9 h-9 rounded-full transition-all ${ap.accent === a.id ? 'ring-2 ring-offset-2 ring-offset-card ring-white scale-110' : 'opacity-80 hover:opacity-100'}`}
                style={{ background: `rgb(${a.rgb})`, boxShadow: `0 0 14px rgb(${a.rgb} / 0.45)` }} />
            ))}
          </div>
        </SettingRow>

        <SettingRow icon={<Droplets size={15} className="text-sky-400" />} label="الخلفية" sub="لون خلفية التطبيق" stack>
          <div className="grid grid-cols-3 gap-2">
            {BACKGROUNDS.map(b => (
              <button key={b.id} onClick={() => setAppearance({ background: b.id })}
                className={`rounded-xl border p-2 flex items-center gap-2 transition-all ${ap.background === b.id ? 'border-neon' : 'border-border/40'}`}>
                <span className="w-6 h-6 rounded-lg border border-white/15" style={{ background: b.swatch }} />
                <span className="text-xs font-bold text-foreground">{b.label}</span>
              </button>
            ))}
          </div>
        </SettingRow>

        <SettingRow icon={<LayoutGrid size={15} className="text-violet-400" />} label="حجم البطاقات" sub="عدد الأعمال في كل صف" stack>
          <Segmented options={CARD_SIZES} value={ap.cardSize} onChange={v => setAppearance({ cardSize: v })} />
        </SettingRow>

        <SettingRow icon={<Type size={15} className="text-amber-400" />} label="حجم الخط" stack>
          <Segmented options={FONT_SIZES} value={ap.fontSize} onChange={v => setAppearance({ fontSize: v })} />
        </SettingRow>

        <SettingRow icon={<Square size={15} className="text-pink-400" />} label="شكل الزوايا" stack>
          <Segmented options={RADII} value={ap.radius} onChange={v => setAppearance({ radius: v })} />
        </SettingRow>

        <SettingRow icon={<Star size={15} className="text-yellow-400" />} label="إظهار التقييم على البطاقات">
          <ToggleSwitch value={ap.showScores} onChange={v => setAppearance({ showScores: v })} />
        </SettingRow>
        <SettingRow icon={<Eye size={15} className="text-sky-400" />} label="إظهار الأسماء تحت البطاقات">
          <ToggleSwitch value={ap.showTitles} onChange={v => setAppearance({ showTitles: v })} />
        </SettingRow>
        <SettingRow icon={<Sparkles size={15} className="text-neon" />} label="الحركات والانتقالات" sub="أوقفها لتطبيق أسرع وأخف">
          <ToggleSwitch value={ap.motion} onChange={v => setAppearance({ motion: v })} />
        </SettingRow>
        <SettingRow icon={<Droplets size={15} className="text-violet-400" />} label="تأثير الزجاج" sub="ضبابية خلف الشريط والقوائم">
          <ToggleSwitch value={ap.glass} onChange={v => setAppearance({ glass: v })} />
        </SettingRow>

        <button onClick={() => { resetAppearance(); toast({ title: 'تمت استعادة المظهر الافتراضي' }); }}
          className="mt-2 w-full flex items-center justify-center gap-2 h-10 rounded-xl text-xs font-bold text-muted-foreground border border-border/40 hover:text-foreground">
          <RotateCcw size={14} /> استعادة المظهر الافتراضي
        </button>
      </Section>

      {/* ── Content & browsing ── */}
      <Section id="content" title={t('settings.section.content')} icon={LayoutGrid} delay={0.03}>
        <SettingRow icon={<Languages size={15} className="text-sky-400" />} label="لغة أسماء الأعمال" sub="تُستخدم في البطاقات وصفحات الأعمال" stack>
          <Segmented options={TITLE_LANGS} value={ap.titleLang} onChange={v => setAppearance({ titleLang: v })} />
        </SettingRow>
        <SettingRow icon={<HomeIcon size={15} className="text-neon" />} label="صفحة البداية" sub="الصفحة التي تفتح عند تشغيل التطبيق">
          <select value={ap.startPage} onChange={e => setAppearance({ startPage: e.target.value })}
            className="bg-muted/30 border border-border/40 text-foreground text-xs font-bold rounded-xl px-3 py-2 outline-none">
            {START_PAGES.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </SettingRow>
        <SettingRow icon={<Video size={15} className="text-red-500" />} label="فيديو الافتتاحية" sub="يُعرض مرة واحدة فقط عند أول تشغيل للتطبيق">
          <button onClick={() => window.dispatchEvent(new Event('zord_play_intro'))} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-muted/30 text-foreground">شاهد</button>
        </SettingRow>
        <SettingRow icon={<HardDrive size={15} className="text-orange-400" />} label="توفير البيانات" sub="صور أصغر في البطاقات وصفحات المانجا">
          <ToggleSwitch value={dataSaver} onChange={v => { setDataSaver(v); savePref('zord_data_saver', v); }} />
        </SettingRow>
        <SettingRow icon={<Bell size={15} className="text-violet-400" />} label="الإشعارات" sub="إشعارات الجهاز وتنبيهات الحلقات والفصول">
          <button onClick={() => navigate('/notifications')} className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-muted/30 text-foreground">
            فتح <ChevronLeft size={13} />
          </button>
        </SettingRow>
      </Section>

      {/* ── Player & reader ── */}
      <Section id="player" title={t('settings.section.player')} icon={Video} delay={0.06}>
        <SettingRow label="التشغيل التلقائي" sub="تشغيل الحلقة التالية تلقائياً">
          <ToggleSwitch value={autoPlay} onChange={v => { setAutoPlay(v); savePref('zord_autoplay', v); }} />
        </SettingRow>
        <SettingRow label="حجم خط الترجمة">
          <div className="flex gap-1">
            {SUBTITLE_SIZES.map(sz => (
              <button key={sz} onClick={() => { setSubtitleSize(sz); savePref('zord_sub_size', sz); }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${subtitleSize === sz ? 'bg-neon text-primary-foreground' : 'bg-muted/30 text-muted-foreground'}`}>
                {sz}
              </button>
            ))}
          </div>
        </SettingRow>
        <SettingRow label="لون الترجمة">
          <div className="flex gap-2">
            {SUBTITLE_COLORS.map(c => (
              <button key={c.value} onClick={() => { setSubtitleColor(c.value); savePref('zord_sub_color', c.value); }}
                className={`w-7 h-7 rounded-full border-2 transition-all ${subtitleColor === c.value ? 'border-neon scale-110' : 'border-border/40'}`}
                style={{ background: c.value }} title={c.label} aria-label={c.label} />
            ))}
          </div>
        </SettingRow>
        <SettingRow label="خلفية الترجمة" sub="صندوق داكن خلف النص">
          <ToggleSwitch value={subtitleBg} onChange={v => { setSubtitleBg(v); savePref('zord_sub_bg', v); }} />
        </SettingRow>
        <SettingRow icon={<Languages size={15} className="text-blue-400" />} label="لغة الفصول" sub="التلقائي يتبع لغة التطبيق" stack>
          <Segmented options={CHAPTER_LANGS.map(l => ({ ...l, label: l.id === 'auto' ? 'تلقائي' : l.label }))} value={chLangPref} onChange={v => { setChLangPref(v); localStorage.setItem(scopedMigrate('zord_ch_lang'), String(v)); }} />
        </SettingRow>
        <SettingRow icon={<BookOpen size={15} className="text-blue-400" />} label="طريقة قراءة المانجا" sub="يمكن تغييرها أيضاً من داخل القارئ" stack>
          <Segmented options={READER_MODES} value={readerMode} onChange={v => { setReaderMode(v); savePref('zord_reader_mode', v); }} />
        </SettingRow>
        <SettingRow icon={<BookOpen size={15} className="text-blue-400" />} label="خلفية قارئ المانجا" sub="لون المسافات بين الصفحات">
          <div className="flex gap-2">
            {MANGA_BG_OPTIONS.map(c => (
              <button key={c.value} onClick={() => { setMangaBg(c.value); savePref('zord_manga_bg', c.value); }}
                className={`w-7 h-7 rounded-full border-2 transition-all ${mangaBg === c.value ? 'border-neon scale-110' : 'border-border/40'}`}
                style={{ background: c.value }} title={c.label} aria-label={c.label} />
            ))}
          </div>
        </SettingRow>
      </Section>

      {/* ── Data ── */}
      <Section id="data" title={t('settings.section.data')} icon={Database} delay={0.09}>
        <div className="grid grid-cols-3 gap-2">
          {[
            { icon: Download, label: 'تصدير', sub: 'ملف JSON', onClick: exportData, cls: 'text-neon' },
            { icon: Upload, label: 'استيراد', sub: 'من ملف', onClick: () => fileRef.current?.click(), cls: 'text-blue-400' },
            { icon: Trash, label: 'مسح المؤقت', sub: 'الكاش والسجل', onClick: () => { handleClearCache(); setStorageKB(storageUsedKB()); }, cls: 'text-orange-400' },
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
            <CheckCircle size={16} />تم استيراد البيانات بنجاح
          </motion.div>
        )}
        <p className="text-[10.5px] text-muted-foreground mt-3">مكتبتك محفوظة في حسابك وتتزامن بين أجهزتك. المساحة المستخدمة على هذا الجهاز: {storageKB} KB</p>
      </Section>

      {/* ── Security ── */}
      <Section id="security" title={t('settings.section.security')} icon={Shield} delay={0.12}>
        <ChangePassword />

        {/* PIN toggle */}
        <SettingRow
          icon={pinEnabled ? <Lock size={18} className="text-green-400" /> : <Unlock size={18} className="text-muted-foreground" />}
          label="رمز المرور (PIN)"
          sub={pinEnabled ? 'رمز مرور مفعّل' : '4 أرقام لحماية التطبيق'}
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
                <PinDigitEntry value={pinInput} onChange={setPinInput} label="أدخل رمز المرور الجديد" />
              )}
              {pinStep === 'set2' && (
                <PinDigitEntry value={pinConfirm} onChange={setPinConfirm} label="أعد إدخال الرمز للتأكيد" />
              )}
              {pinStep === 'disable' && (
                <PinDigitEntry value={pinInput} onChange={setPinInput} label="أدخل رمز المرور الحالي لإلغاء التفعيل" />
              )}
              {pinError && <p className="text-red-400 text-xs text-center mb-2">{pinError}</p>}
              <div className="flex gap-2 mt-2">
                <button onClick={() => { setPinStep(null); setPinInput(''); setPinConfirm(''); setPinError(''); }}
                  className="flex-1 py-2 rounded-xl border border-border/30 text-xs text-muted-foreground">إلغاء</button>
                <button
                  onClick={pinStep === 'disable' ? handleDisablePin : handleSetPin}
                  disabled={(pinStep === 'set1' && pinInput.length < 4) || (pinStep === 'set2' && pinConfirm.length < 4) || (pinStep === 'disable' && pinInput.length < 4)}
                  className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-40"
                >
                  {pinStep === 'set1' ? 'التالي' : pinStep === 'set2' ? 'تفعيل' : 'إلغاء التفعيل'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Auto-lock */}
        {pinEnabled && (
          <SettingRow icon={<Lock size={18} className="text-blue-400" />} label="القفل التلقائي">
            <select
              value={autoLock}
              onChange={e => { setAutoLock(e.target.value); localStorage.setItem('zord_autolock', e.target.value); }}
              className="appearance-none bg-muted/30 border border-border/40 text-foreground text-xs rounded-lg px-3 py-1.5 outline-none cursor-pointer"
            >
              {AUTO_LOCK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </SettingRow>
        )}
      </Section>

      {/* ── Account ── */}
      <Section id="account" title={t('settings.section.account')} icon={User} delay={0.15}>
        <div className="space-y-2">
          <button onClick={() => navigate('/profile')} className="w-full flex items-center gap-3 rounded-2xl border border-border/40 bg-muted/20 p-3 text-right">
            <UserCircle size={18} className="text-neon" />
            <div className="flex-1 min-w-0"><p className="text-sm font-bold">الملف الشخصي</p><p className="text-[10.5px] text-muted-foreground truncate">{me?.email || 'الاسم والصورة والإحصائيات'}</p></div>
            <ChevronLeft size={15} className="text-muted-foreground/50" />
          </button>
          <button onClick={() => setShowPermReq(true)} className="w-full flex items-center gap-3 rounded-2xl border border-border/40 bg-muted/20 p-3 text-right">
            <Lock size={18} className="text-yellow-400" />
            <div className="flex-1"><p className="text-sm font-bold">طلب صلاحية</p><p className="text-[10.5px] text-muted-foreground">اطلب دوراً أو صلاحية من المشرفين</p></div>
            <ChevronLeft size={15} className="text-muted-foreground/50" />
          </button>
          {isAdmin && (
            <button onClick={() => navigate('/admin')} className="w-full flex items-center gap-3 rounded-2xl border border-crimson/30 bg-crimson/10 p-3 text-right text-crimson">
              <Shield size={18} />
              <div className="flex-1"><p className="text-sm font-bold">لوحة الإدارة</p><p className="text-[10.5px] text-crimson/70">المستخدمون والصلاحيات والسجلات</p></div>
              <ChevronLeft size={15} />
            </button>
          )}
          {isAdmin && <AnnouncePanel />}
          {isAdmin && <ClearWhatsAppPanel />}
          <button onClick={handleLogout} className="w-full flex items-center gap-3 rounded-2xl border border-red-500/30 p-3 text-right text-red-400 hover:bg-red-500/10">
            <LogOut size={18} />
            <div className="flex-1"><p className="text-sm font-bold">تسجيل الخروج</p><p className="text-[10.5px] text-red-400/70">الخروج من الحساب الحالي</p></div>
          </button>
        </div>
      </Section>

      {/* ── About ── */}
      <Section id="about" title={t('settings.section.about')} icon={Info} delay={0.18}>
        <div className="flex items-center gap-3 mb-3">
          <img decoding="async" src="/my-zord-logo-160.jpg" alt="My Zord" className="w-14 h-14 rounded-2xl" />
          <div>
            <p className="text-base font-black"><span className="text-white">My </span><span style={{ color: '#E8203A' }}>Zord</span></p>
            <p className="text-[11px] text-muted-foreground">أرشيفك الشخصي للأنمي والمانجا والمانهوا والمانها</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] mb-3">
          {[
            ['الإصدار', APP_VERSION],
            ['تاريخ الإصدار', APP_RELEASE_DATE],
            ['رقم البناء', String(BUILD_ID).slice(-6)],
            ['مصادر البيانات', 'Jikan • AniList • Kitsu'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-muted/25 border border-border/30 px-3 py-2">
              <p className="text-muted-foreground">{k}</p>
              <p className="font-bold text-foreground truncate" dir="auto">{v}</p>
            </div>
          ))}
        </div>
        {isWhitelisted() && (
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-3 mb-3 text-[11px] leading-relaxed text-amber-200/90">
            للحساب المصرّح: اضغط مطولاً على شعار My Zord أعلى التطبيق لمدة ثانية لتفعيل المحتوى الإضافي لهذه الجلسة فقط. سيختفي بعد إغلاق التطبيق.
          </div>
        )}
        {latest && (
          <details className="rounded-2xl border border-border/40 bg-muted/15 p-3 mb-2">
            <summary className="text-xs font-black text-foreground cursor-pointer">ما الجديد في {latest.version}</summary>
            {latest.summary && <p className="mt-2 text-[11px] font-bold text-foreground/80 leading-relaxed">{latest.summary}</p>}
            <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground list-disc pr-4">
              {[...(latest.features || []), ...(latest.improvements || []), ...(latest.fixes || [])].slice(0, 12).map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </details>
        )}
        <div className="mb-3"><CommunityLinks /></div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => navigate('/about')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><Info size={14} /> عن My Zord</button>
          <button onClick={() => navigate('/contact')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><Mail size={14} /> تواصل معنا</button>
          <button onClick={() => navigate('/about#help')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><BookOpen size={14} /> المساعدة</button>
          <button onClick={() => navigate('/about#privacy')} className="flex items-center justify-center gap-1.5 min-h-10 rounded-xl text-xs font-bold bg-muted/30 text-foreground"><Shield size={14} /> الخصوصية والشروط</button>
        </div>
      </Section>

      {/* ── Danger zone ── */}
      <Section title="منطقة الخطر" icon={Trash2} tone="danger" delay={0.2}>
        {!showConfirmClear ? (
          <Button onClick={() => setShowConfirmClear(true)} variant="outline" className="w-full h-12 justify-start gap-3 border-crimson/30 hover:bg-crimson/10 rounded-xl text-crimson">
            <Trash2 size={18} />
            <div className="text-right"><p className="text-sm font-medium">مسح جميع البيانات</p><p className="text-[10px] text-crimson/60">هذا الإجراء لا يمكن التراجع عنه</p></div>
          </Button>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-crimson">هل أنت متأكد؟ سيتم حذف جميع بياناتك نهائياً.</p>
            <div className="flex gap-2">
              <Button onClick={handleClearAll} className="flex-1 bg-crimson text-white hover:bg-crimson/90 rounded-xl h-11">نعم، احذف الكل</Button>
              <Button onClick={() => setShowConfirmClear(false)} variant="outline" className="flex-1 border-border/50 rounded-xl h-11">إلغاء</Button>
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
              <p className="text-sm font-medium">Delete Account</p>
              <p className="text-[10px] text-red-500/60">حذف الحساب نهائياً من النظام</p>
            </div>
          </Button>
        )}

        {deleteStep === 1 && (
          <div className="space-y-3 rounded-xl bg-red-500/5 border border-red-500/30 p-4">
            <p className="text-sm font-bold text-red-400">⚠️ حذف الحساب نهائياً</p>
            <p className="text-xs text-muted-foreground leading-5">
              سيتم حذف حسابك نهائياً من النظام بالإضافة إلى جميع بياناتك المرتبطة (المكتبة، المفضلة، السجل، التفضيلات). هذا الإجراء لا يمكن التراجع عنه.
            </p>
            <div className="flex gap-2">
              <Button onClick={() => setDeleteStep(2)} className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-xl h-10">متابعة</Button>
              <Button onClick={() => { setDeleteStep(0); setDeleteError(''); }} variant="outline" className="flex-1 border-border/50 rounded-xl h-10">إلغاء</Button>
            </div>
          </div>
        )}

        {deleteStep === 2 && (
          <div className="space-y-3 rounded-xl bg-red-500/5 border border-red-500/30 p-4">
            <p className="text-xs text-muted-foreground">
              للتأكيد، اكتب <span className="font-black text-red-400 tracking-widest">DELETE</span> بالأحرف الإنجليزية:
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
                {deleting ? <Loader2 size={16} className="animate-spin mx-auto" /> : 'حذف الحساب نهائياً'}
              </Button>
              <Button
                onClick={() => { setDeleteStep(0); setDeleteConfirmText(''); setDeleteError(''); }}
                variant="outline"
                disabled={deleting}
                className="flex-1 border-border/50 rounded-xl h-11"
              >
                إلغاء
              </Button>
            </div>
          </div>
        )}
      </Section>

      <PermissionRequestModal open={showPermReq} onClose={() => setShowPermReq(false)} />
    </div>
  );
}
