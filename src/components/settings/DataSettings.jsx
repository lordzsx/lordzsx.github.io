import { useRef, useState } from 'react';
import { CheckCircle, Download, ListPlus, Trash, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/components/ui/use-toast';
import { scopedMigrate } from '@/lib/accountScope';
import { useLang } from '@/lib/i18n';
import { clearAll as clearOfflineCache } from '@/lib/media/offlineCache';
import { exportData, importData } from '@/lib/storage';
import { Group, LinkRow } from './ui';

export function storageUsedKB() {
  try {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; }
    return Math.round((n * 2) / 1024);
  } catch { return 0; }
}

const CACHE_PREFIXES = ['zord_jikan_cache:', 'zord_feed:', 'zord_preview:'];

function clearCache() {
  clearOfflineCache().catch(() => {});
  try {
    localStorage.removeItem(scopedMigrate('zord_activity_log'));
    Object.keys(localStorage).filter((k) => CACHE_PREFIXES.some((p) => k.startsWith(p))).forEach((k) => localStorage.removeItem(k));
    // The sign-in session can live here when localStorage is full.
    Object.keys(sessionStorage).filter((k) => !/^sb-.*-auth-token$/.test(k)).forEach((k) => sessionStorage.removeItem(k));
  } catch { /* storage blocked */ }
}

export default function DataSettings() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [usedKB, setUsedKB] = useState(storageUsedKB);
  const [imported, setImported] = useState(false);
  const file = useRef(null);

  const onImport = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    try {
      await importData(picked);
      setImported(true);
      setTimeout(() => setImported(false), 3000);
    } catch {
      toast({ title: t('settings.import.invalidFileTitle'), description: t('settings.import.invalidFileDesc') });
    }
  };

  return (
    <>
      <Group>
        <LinkRow id="setting-settings.data.importList" icon={ListPlus} label={t('settings.data.importList')} sub={t('settings.data.importListSub')} data-route="/import" onClick={() => navigate('/import')} />
        <LinkRow id="setting-settings.data.export" icon={Download} label={t('settings.data.export')} sub={t('settings.data.exportSub')} onClick={exportData} />
        <LinkRow id="setting-settings.data.import" icon={Upload} label={t('settings.data.import')} sub={t('settings.data.importSub')} onClick={() => file.current?.click()} />
        <LinkRow id="setting-settings.data.clearCache" icon={Trash} label={t('settings.data.clearCache')} sub={t('settings.data.clearCacheSub')}
          onClick={() => { clearCache(); setUsedKB(storageUsedKB()); toast({ title: t('settings.cache.clearedTitle'), description: t('settings.cache.clearedDesc') }); }} />
      </Group>
      <input ref={file} type="file" accept=".json" onChange={onImport} className="hidden" />
      {imported && (
        <p role="status" className="mb-5 flex items-center gap-2 rounded-xl bg-primary/10 p-3 text-sm text-primary"><CheckCircle size={16} /> {t('settings.data.importSuccess')}</p>
      )}
      <Group note={t('settings.data.storageNote', { kb: `\u200e${usedKB}` })}>
        <div className="px-4 py-4">
          <div className="mb-2.5 flex items-center justify-between text-sm font-bold">
            <span>{t('settings.data.storageUsage')}</span>
            <span dir="ltr" className="tabular-nums text-muted-foreground">{usedKB} KB</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-background">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(2, (usedKB / 5120) * 100))}%` }} />
          </div>
        </div>
      </Group>
    </>
  );
}
