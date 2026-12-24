import { lazy, Suspense } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import PageNotFound from '@/lib/PageNotFound';

// Downloaded only after the account has been checked.
const AdminConsole = lazy(() => import('@/components/admin/AdminConsole'));

function Checking() {
  const { t } = useLang();
  return <div role="status" aria-label={t('admin.checking')} className="flex justify-center py-24"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>;
}

/** The gate. Accounts without access get the ordinary "page not found". */
export default function Admin() {
  const { t, dir } = useLang();
  const { me, sections, checking, failed, recheck } = useAdminAccess();
  if (sections.length) {
    return <Suspense fallback={<Checking />}><AdminConsole me={me} sections={sections} /></Suspense>;
  }
  if (checking) return <Checking />;
  if (failed) {
    return (
      <div dir={dir} className="flex flex-col items-center gap-4 px-6 py-24 text-center">
        <p className="text-sm font-bold text-foreground">{t('admin.checkFailed')}</p>
        <button type="button" onClick={recheck} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-foreground"><RefreshCw size={15} />{t('admin.retry')}</button>
      </div>
    );
  }
  return <PageNotFound />;
}
