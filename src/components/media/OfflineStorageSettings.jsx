/**
 * Settings → "التخزين دون اتصال": the cached-size pill, "clear all offline
 * cache", the library folder, and the Google Drive client ID.
 */
import { useEffect, useState } from 'react';
import { HardDrive, Trash2, FolderOpen, Cloud, X } from 'lucide-react';
import { usage, clearAll, formatBytes, OFFLINE_EVENT } from '@/lib/media/offlineCache';
import { getRootConfig, pickFolder, forgetSource, sourceKindLabel } from '@/lib/media/sources';
import { getDriveClientId, setDriveClientId } from '@/lib/media/drive';
import { retryWaiting } from '@/lib/media/slidingWindow';

export default function OfflineStorageSettings() {
  const [u, setU] = useState({ cached: 0, items: 0, quota: null, used: null });
  const [root, setRoot] = useState(getRootConfig);
  const [confirm, setConfirm] = useState(false);
  const [clientId, setClientId] = useState(getDriveClientId);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const load = () => usage().then(setU).catch(() => {});
    const onSrc = () => setRoot(getRootConfig());
    load();
    window.addEventListener(OFFLINE_EVENT, load);
    window.addEventListener('zord_media_sources_changed', onSrc);
    return () => { window.removeEventListener(OFFLINE_EVENT, load); window.removeEventListener('zord_media_sources_changed', onSrc); };
  }, []);

  const freeText = u.quota ? `المتاح للتطبيق ${formatBytes(Math.max(0, u.quota - (u.used || 0)))}` : '';

  return (
    <div className="space-y-3" dir="rtl">
      {/* storage pill */}
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-2 h-9 px-3.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-black">
          <HardDrive size={14} /> {formatBytes(u.cached)} • {u.items} {u.items === 1 ? 'ملف' : 'ملفات'}
        </span>
        <span className="text-[10.5px] text-muted-foreground">{freeText}</span>
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">
        تُحفظ تلقائياً الحلقة أو الفصل الحالي والتالي فقط للأعمال في «يشاهد حالياً» و«يقرأ حالياً»، ويُحذف كل جزء فور إنهائه.
      </p>
      {confirm ? (
        <div className="flex items-center gap-2">
          <button onClick={async () => { await clearAll(); setConfirm(false); }}
            className="flex-1 h-10 rounded-xl bg-orange-500/20 border border-orange-500/40 text-orange-300 text-xs font-black">تأكيد مسح الكل</button>
          <button onClick={() => setConfirm(false)} className="h-10 px-4 rounded-xl bg-muted/30 text-foreground text-xs font-bold">إلغاء</button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)} disabled={!u.items}
          className="w-full flex items-center justify-center gap-2 h-10 rounded-xl bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-bold disabled:opacity-40">
          <Trash2 size={14} /> مسح كل الملفات المحفوظة دون اتصال
        </button>
      )}

      {/* library folder */}
      <div className="pt-3 border-t border-border/30">
        <p className="text-xs font-bold text-foreground mb-1">مجلد المكتبة</p>
        <p className="text-[10.5px] text-muted-foreground mb-2">
          {root ? `${sourceKindLabel[root.kind]} • ${root.label}` : 'مجلد واحد فيه مجلد لكل عمل (يمكن أن يحتوي مجلدي Anime و Manga).'}
        </p>
        <div className="flex gap-2">
          <button onClick={async () => { const c = await pickFolder(null); if (c) { setRoot(c); retryWaiting(); } }}
            className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl bg-muted/30 border border-border/40 text-foreground text-xs font-bold">
            <FolderOpen size={14} /> {root ? 'تغيير المجلد' : 'اختيار مجلد'}
          </button>
          {root && (
            <button onClick={async () => { await forgetSource(null); setRoot(null); }} aria-label="إزالة"
              className="h-10 px-3 rounded-xl bg-muted/30 border border-border/40 text-muted-foreground"><X size={14} /></button>
          )}
        </div>
      </div>

      {/* Google Drive client id */}
      <div className="pt-3 border-t border-border/30">
        <p className="flex items-center gap-1.5 text-xs font-bold text-foreground mb-1"><Cloud size={13} /> Google Drive</p>
        <p className="text-[10.5px] text-muted-foreground mb-2 leading-relaxed">
          لربط مجلد من Drive يلزم معرّف عميل OAuth من نوع Web من Google Cloud، مع تفعيل Google Drive API وإضافة عنوان الموقع إلى Authorized JavaScript origins.
        </p>
        <div className="flex gap-2">
          <input value={clientId} onChange={e => { setClientId(e.target.value); setSaved(false); }} dir="ltr" placeholder="xxxxxxxx.apps.googleusercontent.com"
            className="flex-1 min-w-0 bg-muted/30 border border-border/40 rounded-xl px-3 h-10 text-[11px] text-foreground outline-none" />
          <button onClick={() => { setDriveClientId(clientId); setSaved(true); }}
            className="h-10 px-4 rounded-xl bg-neon text-primary-foreground text-xs font-bold">{saved ? 'تم' : 'حفظ'}</button>
        </div>
      </div>
    </div>
  );
}
