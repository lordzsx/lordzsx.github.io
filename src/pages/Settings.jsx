import { useState, useRef, useEffect } from 'react';
import { Download, Upload, Trash2, CheckCircle, Moon, Sun, Globe, LogOut, UserCircle, Trash, Video, BookOpen, ChevronDown, Shield, Lock, Unlock, Eye, EyeOff, Delete, Bell, Smartphone, UserX, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { exportData, importData, saveData, clearUserData } from '../lib/storage';
import { base44 } from '@/api/base44Client';
import { canAccessAdmin } from '@/lib/auditLog';
import PermissionRequestModal from '@/components/admin/PermissionRequestModal';
import { useNavigate } from 'react-router-dom';
import { setPin, clearPin, isPinEnabled, verifyPin } from '../components/PinLock';

const PLAYER_QUALITY_OPTIONS = ['تلقائي', '1080p', '720p', '480p'];
const MANGA_BG_OPTIONS = [
  { label: 'أسود', value: '#000000' },
  { label: 'رمادي داكن', value: '#1a1a1a' },
  { label: 'أبيض', value: '#ffffff' },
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

function SettingRow({ icon, label, sub, children }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-t border-border/20 first:border-0">
      <div className="flex items-center gap-3">
        {icon}
        <div>
          <p className="text-sm font-medium text-foreground">{label}</p>
          {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const [importStatus, setImportStatus] = useState(null);

  // Security state
  const [pinEnabled, setPinEnabled] = useState(() => isPinEnabled());
  const [pinStep, setPinStep] = useState(null); // 'set1' | 'set2' | 'disable'
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [autoLock, setAutoLock] = useState(() => localStorage.getItem('zord_autolock') || 'never');

  const AUTO_LOCK_OPTIONS = [
    { value: 'immediately', label: 'فوراً عند الخروج' },
    { value: '1', label: 'بعد دقيقة' },
    { value: '5', label: 'بعد 5 دقائق' },
    { value: '15', label: 'بعد 15 دقيقة' },
    { value: '30', label: 'بعد 30 دقيقة' },
    { value: '60', label: 'بعد ساعة' },
    { value: 'restart', label: 'عند إعادة التشغيل فقط' },
    { value: 'never', label: 'بدون قفل تلقائي' },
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
  const [lang, setLang] = useState(() => localStorage.getItem('zord_lang') || 'ar');
  const fileRef = useRef(null);

  // Player prefs
  const [playerQuality, setPlayerQuality] = useState(() => localStorage.getItem('zord_quality') || 'تلقائي');
  const [autoPlay, setAutoPlay] = useState(() => localStorage.getItem('zord_autoplay') === 'true');
  const [subtitleSize, setSubtitleSize] = useState(() => localStorage.getItem('zord_sub_size') || 'متوسط');
  const [subtitleColor, setSubtitleColor] = useState(() => localStorage.getItem('zord_sub_color') || '#ffffff');
  const [subtitleBg, setSubtitleBg] = useState(() => localStorage.getItem('zord_sub_bg') !== 'false');

  // Manga prefs
  const [mangaReadMode, setMangaReadMode] = useState(() => localStorage.getItem('zord_manga_mode') || 'vertical');
  const [mangaFlipDir, setMangaFlipDir] = useState(() => localStorage.getItem('zord_manga_flip') || 'rtl');
  const [dataSaver, setDataSaver] = useState(() => localStorage.getItem('zord_data_saver') === 'true');
  const [mangaBg, setMangaBg] = useState(() => localStorage.getItem('zord_manga_bg') || '#000000');

  const savePref = (key, val) => localStorage.setItem(key, String(val));

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await importData(file);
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
    localStorage.removeItem('zord_activity_log');
    alert('تم مسح التخزين المؤقت بنجاح');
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

  return (
    <div className="p-4 lg:p-8 max-w-2xl pb-28 lg:pb-10" dir="rtl">
      <h2 className="text-lg font-bold text-foreground mb-6">الإعدادات</h2>

      {/* Appearance & Language */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4 space-y-1">
        <h3 className="text-sm font-bold text-foreground mb-2">المظهر واللغة</h3>

        <SettingRow
          icon={theme === 'dark' ? <Moon size={18} className="text-blue-400" /> : <Sun size={18} className="text-yellow-400" />}
          label="المظهر"
          sub={theme === 'dark' ? 'وضع داكن' : 'وضع فاتح'}
        >
          <ToggleSwitch value={theme === 'dark'} onChange={v => { const n = v ? 'dark' : 'light'; setTheme(n); localStorage.setItem('zord_theme', n); document.documentElement.classList.toggle('light', !v); }} />
        </SettingRow>

        <SettingRow icon={<Globe size={18} className="text-primary" />} label="اللغة" sub={lang === 'ar' ? 'العربية' : 'English'}>
          <div className="flex rounded-xl overflow-hidden border border-border/40">
            {['ar', 'en'].map(l => (
              <button
                key={l}
                onClick={() => { setLang(l); localStorage.setItem('zord_lang', l); }}
                className={`px-3 py-1.5 text-xs font-bold transition-all ${lang === l ? 'bg-primary text-primary-foreground' : 'bg-muted/20 text-muted-foreground'}`}
              >
                {l === 'ar' ? 'عربي' : 'EN'}
              </button>
            ))}
          </div>
        </SettingRow>
      </motion.div>

      {/* Data Management */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">إدارة البيانات</h3>

        <Button onClick={exportData} variant="outline" className="w-full h-12 justify-start gap-3 bg-muted/20 border-border/50 hover:bg-muted/40 rounded-xl">
          <Download size={18} className="text-primary" />
          <div className="text-right"><p className="text-sm font-medium">تصدير البيانات</p><p className="text-[10px] text-muted-foreground">حفظ نسخة احتياطية كملف JSON</p></div>
        </Button>

        <Button onClick={() => fileRef.current?.click()} variant="outline" className="w-full h-12 justify-start gap-3 bg-muted/20 border-border/50 hover:bg-muted/40 rounded-xl">
          <Upload size={18} className="text-blue-400" />
          <div className="text-right"><p className="text-sm font-medium">استيراد البيانات</p><p className="text-[10px] text-muted-foreground">استعادة من ملف JSON</p></div>
        </Button>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImport} className="hidden" />

        <Button onClick={handleClearCache} variant="outline" className="w-full h-12 justify-start gap-3 bg-muted/20 border-border/50 hover:bg-muted/40 rounded-xl">
          <Trash size={18} className="text-orange-400" />
          <div className="text-right"><p className="text-sm font-medium">مسح التخزين المؤقت</p><p className="text-[10px] text-muted-foreground">مسح سجل النشاط والكاش</p></div>
        </Button>

        {importStatus === 'success' && (
          <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-primary text-sm p-3 rounded-lg bg-primary/10">
            <CheckCircle size={16} />تم استيراد البيانات بنجاح!
          </motion.div>
        )}
      </motion.div>

      {/* Video Player Settings */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4 space-y-1">
        <div className="flex items-center gap-2 mb-3">
          <Video size={16} className="text-primary" />
          <h3 className="text-sm font-bold text-foreground">تفضيلات مشغل الفيديو</h3>
        </div>

        {/* Quality */}
        <SettingRow label="الجودة الافتراضية" sub="جودة تشغيل الفيديو">
          <div className="relative">
            <select
              value={playerQuality}
              onChange={e => { setPlayerQuality(e.target.value); savePref('zord_quality', e.target.value); }}
              className="appearance-none bg-muted/30 border border-border/40 text-foreground text-xs rounded-lg px-3 pr-7 py-1.5 outline-none cursor-pointer"
            >
              {PLAYER_QUALITY_OPTIONS.map(q => <option key={q} value={q}>{q}</option>)}
            </select>
            <ChevronDown size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
        </SettingRow>

        {/* Auto-play */}
        <SettingRow label="التشغيل التلقائي" sub="تشغيل الحلقة التالية تلقائياً">
          <ToggleSwitch value={autoPlay} onChange={v => { setAutoPlay(v); savePref('zord_autoplay', v); }} />
        </SettingRow>

        {/* Subtitle size */}
        <SettingRow label="حجم خط الترجمة">
          <div className="flex gap-1">
            {SUBTITLE_SIZES.map(s => (
              <button key={s} onClick={() => { setSubtitleSize(s); savePref('zord_sub_size', s); }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${subtitleSize === s ? 'bg-primary text-primary-foreground' : 'bg-muted/20 text-muted-foreground'}`}>
                {s}
              </button>
            ))}
          </div>
        </SettingRow>

        {/* Subtitle color */}
        <SettingRow label="لون الترجمة">
          <div className="flex gap-2">
            {SUBTITLE_COLORS.map(c => (
              <button key={c.value} onClick={() => { setSubtitleColor(c.value); savePref('zord_sub_color', c.value); }}
                className={`w-6 h-6 rounded-full border-2 transition-all ${subtitleColor === c.value ? 'border-primary scale-110' : 'border-border/40'}`}
                style={{ background: c.value }} title={c.label} />
            ))}
          </div>
        </SettingRow>

        {/* Subtitle background */}
        <SettingRow label="خلفية الترجمة" sub="صندوق أسود خلف النص">
          <ToggleSwitch value={subtitleBg} onChange={v => { setSubtitleBg(v); savePref('zord_sub_bg', v); }} />
        </SettingRow>
      </motion.div>

      {/* Manga Reader Settings */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4 space-y-1">
        <div className="flex items-center gap-2 mb-3">
          <BookOpen size={16} className="text-blue-400" />
          <h3 className="text-sm font-bold text-foreground">إعدادات قارئ المانجا</h3>
        </div>

        {/* Read mode */}
        <SettingRow label="وضع القراءة">
          <div className="flex gap-1">
            {[{ v: 'vertical', l: 'عمودي' }, { v: 'horizontal', l: 'أفقي' }].map(m => (
              <button key={m.v} onClick={() => { setMangaReadMode(m.v); savePref('zord_manga_mode', m.v); }}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all ${mangaReadMode === m.v ? 'bg-primary text-primary-foreground' : 'bg-muted/20 text-muted-foreground'}`}>
                {m.l}
              </button>
            ))}
          </div>
        </SettingRow>

        {/* Flip direction */}
        <SettingRow label="اتجاه التقليب">
          <div className="flex gap-1">
            {[{ v: 'rtl', l: 'يمين←يسار' }, { v: 'ltr', l: 'يسار←يمين' }].map(d => (
              <button key={d.v} onClick={() => { setMangaFlipDir(d.v); savePref('zord_manga_flip', d.v); }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${mangaFlipDir === d.v ? 'bg-primary text-primary-foreground' : 'bg-muted/20 text-muted-foreground'}`}>
                {d.l}
              </button>
            ))}
          </div>
        </SettingRow>

        {/* Data saver */}
        <SettingRow label="توفير البيانات" sub="تحميل صور بجودة أقل">
          <ToggleSwitch value={dataSaver} onChange={v => { setDataSaver(v); savePref('zord_data_saver', v); }} />
        </SettingRow>

        {/* Manga bg */}
        <SettingRow label="خلفية القارئ" sub="لون المسافات بين الصفحات">
          <div className="flex gap-2">
            {MANGA_BG_OPTIONS.map(c => (
              <button key={c.value} onClick={() => { setMangaBg(c.value); savePref('zord_manga_bg', c.value); }}
                className={`w-6 h-6 rounded-full border-2 transition-all ${mangaBg === c.value ? 'border-primary scale-110' : 'border-border/40'}`}
                style={{ background: c.value }} title={c.label} />
            ))}
          </div>
        </SettingRow>
      </motion.div>



      {/* Notifications shortcut */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4">
        <Button onClick={() => navigate('/notifications')} variant="outline" className="w-full h-12 justify-start gap-3 bg-muted/20 border-border/50 hover:bg-muted/40 rounded-xl">
          <Bell size={18} style={{ color: '#7B2FBE' }} />
          <div className="text-right"><p className="text-sm font-medium">الإشعارات</p><p className="text-[10px] text-muted-foreground">إشعارات الجهاز · تنبيهات الحلقات</p></div>
        </Button>
      </motion.div>

      {/* Administration & permission requests */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.19 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">الإدارة والصلاحيات</h3>
        <Button onClick={() => setShowPermReq(true)} variant="outline" className="w-full h-12 justify-start gap-3 bg-muted/20 border-border/50 hover:bg-muted/40 rounded-xl">
          <Lock size={18} className="text-yellow-400" />
          <div className="text-right"><p className="text-sm font-medium">طلب صلاحية جديدة</p><p className="text-[10px] text-muted-foreground">اطلب دوراً أو صلاحية من المشرفين</p></div>
        </Button>
        {isAdmin && (
          <Button onClick={() => navigate('/admin')} variant="outline" className="w-full h-12 justify-start gap-3 bg-crimson/10 border-crimson/30 hover:bg-crimson/20 rounded-xl text-crimson">
            <Shield size={18} />
            <div className="text-right"><p className="text-sm font-medium">لوحة الإدارة</p><p className="text-[10px] text-crimson/60">إدارة المستخدمين والصلاحيات والسجلات</p></div>
          </Button>
        )}
      </motion.div>

      {/* Account */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">الحساب</h3>

        <Button onClick={() => navigate('/profile')} variant="outline" className="w-full h-12 justify-start gap-3 bg-muted/20 border-border/50 hover:bg-muted/40 rounded-xl">
          <UserCircle size={18} className="text-primary" />
          <div className="text-right"><p className="text-sm font-medium">تعديل الملف الشخصي</p><p className="text-[10px] text-muted-foreground">الاسم والصورة الشخصية</p></div>
        </Button>

        <Button onClick={handleLogout} variant="outline" className="w-full h-12 justify-start gap-3 border-red-500/30 hover:bg-red-500/10 rounded-xl text-red-400">
          <LogOut size={18} />
          <div className="text-right"><p className="text-sm font-medium">تسجيل الخروج</p><p className="text-[10px] text-red-400/60">الخروج من الحساب الحالي</p></div>
        </Button>
      </motion.div>

      {/* Security & Privacy */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="rounded-2xl bg-card border border-border/50 p-5 mb-4">
        <div className="flex items-center gap-2 mb-4">
          <Shield size={16} className="text-red-400" />
          <h3 className="text-sm font-bold text-foreground">الأمان والخصوصية</h3>
        </div>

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
      </motion.div>

      {/* Danger zone */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="rounded-2xl bg-card border border-crimson/20 p-5">
        <h3 className="text-sm font-bold text-crimson mb-3">منطقة الخطر</h3>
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
      </motion.div>

      <PermissionRequestModal open={showPermReq} onClose={() => setShowPermReq(false)} />
    </div>
  );
}