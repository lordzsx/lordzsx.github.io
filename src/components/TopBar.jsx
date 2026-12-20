import { useState, useRef } from 'react';
import { getNotifications, markAllRead } from '../lib/storage';
import { isBlockedNotification } from '../lib/contentFilter';
import { Search, Download, Upload, X, Bell } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { exportData, importData } from '../lib/storage';

const PAGE_TITLES = {
  '/': 'الأنمي',
  '/manga': 'المانجا',
  '/rating': 'التقييم',
  '/characters': 'الشخصيات',
  '/favorites': 'المفضلة',
  '/game-progress': 'وضع اللانهاية',
  '/settings': 'الإعدادات',
};

export default function TopBar() {
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState(() => getNotifications().filter(n => !isBlockedNotification(n)));
  const fileRef = useRef(null);
  const pageTitle = PAGE_TITLES[location.pathname] || '';
  const unreadCount = notifications.filter(n => !n.read).length;

  const openNotifications = () => {
    setNotifOpen(v => !v);
    markAllRead();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await importData(file);
    window.location.reload();
  };

  return (
    <header className="fixed top-0 left-0 right-0 lg:right-64 z-40 h-14 glass-heavy border-b border-border/30 flex items-center px-3 gap-2">
      {/* Left: Export/Import */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={exportData}
          className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors text-xs text-muted-foreground hover:text-foreground border border-border/40"
        >
          <Download size={14} className="text-neon" />
          <span className="hidden sm:inline">تصدير</span>
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors text-xs text-muted-foreground hover:text-foreground border border-border/40"
        >
          <Upload size={14} className="text-blue-400" />
          <span className="hidden sm:inline">استيراد</span>
        </button>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
      </div>

      {/* Center: Search */}
      <div className="flex-1 mx-2">
        <AnimatePresence mode="wait">
          {searchOpen ? (
            <motion.div
              initial={{ opacity: 0, scaleX: 0.9 }}
              animate={{ opacity: 1, scaleX: 1 }}
              exit={{ opacity: 0, scaleX: 0.9 }}
              className="flex items-center gap-2 bg-muted/30 rounded-xl px-3 h-9 border border-neon/20"
            >
              <Search size={15} className="text-neon flex-shrink-0" />
              <input
                autoFocus
                value={searchVal}
                onChange={e => setSearchVal(e.target.value)}
                placeholder={`بحث في ${pageTitle}...`}
                className="flex-1 bg-transparent text-sm outline-none text-foreground placeholder:text-muted-foreground/50"
              />
              <button onClick={() => { setSearchOpen(false); setSearchVal(''); }}>
                <X size={14} className="text-muted-foreground" />
              </button>
            </motion.div>
          ) : (
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              onClick={() => setSearchOpen(true)}
              className="w-full flex items-center gap-2 bg-muted/20 rounded-xl px-3 h-9 border border-border/30 hover:border-neon/20 transition-colors"
            >
              <Search size={15} className="text-muted-foreground/50" />
              <span className="text-sm text-muted-foreground/40">بحث في {pageTitle}...</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Notifications */}
      <div className="relative">
        <button
          onClick={openNotifications}
          className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-muted/30 border border-border/40 hover:bg-muted/50 transition-colors"
        >
          <Bell size={15} className="text-muted-foreground" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-crimson text-white text-[9px] font-bold flex items-center justify-center">{unreadCount}</span>
          )}
        </button>
        {notifOpen && (
          <div className="absolute left-0 top-11 w-72 glass-heavy rounded-2xl border border-border/40 overflow-hidden z-50">
            <div className="px-4 py-3 border-b border-border/30 flex items-center justify-between">
              <p className="text-xs font-bold text-foreground">التنبيهات</p>
              <button onClick={() => setNotifOpen(false)} className="text-muted-foreground"><X size={13} /></button>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">لا توجد تنبيهات</p>
              ) : notifications.map(n => (
                <div key={n.id} className="px-4 py-3 border-b border-border/20 last:border-0">
                  <p className="text-xs text-foreground">{n.message}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(n.createdAt).toLocaleDateString('ar-u-nu-latn')}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: Logo */}
      <Link to="/" className="flex-shrink-0">
        <span className="text-base font-black text-neon tracking-tight">My Zord</span>
      </Link>
    </header>
  );
}