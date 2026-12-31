import Volume from './Volume';
import { LIBRARY_ICONS, libraryLabel } from './LibraryMark';
import { useLibraryEntry } from '@/lib/libraryMarks';
import { usePrimaryCover } from '@/lib/covers';
import { useLang } from '@/lib/i18n';

/**
 * A Volume that shows the work's library status, for shelves that draw their
 * own card instead of PosterCard. The status takes the tab; whatever the page
 * wanted there moves to the other corner.
 * @param {any} props
 */
export default function WorkVolume({ section, workId, item = null, tab = null, tabAccent = false, corner = null, ...rest }) {
  const { t, lang } = useLang();
  const entry = useLibraryEntry(section, workId, item);
  const newest = usePrimaryCover(section, workId);
  if (!entry) return <Volume {...rest} newest={newest} tab={tab} tabAccent={tabAccent} corner={corner} />;
  return (
    <Volume {...rest} newest={newest} tone={entry.color} tab={libraryLabel(entry, lang, t)} tabIcon={LIBRARY_ICONS[entry.icon]} corner={corner ?? tab} />
  );
}
