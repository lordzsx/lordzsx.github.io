import WorkThumb from '@/components/media/WorkThumb';
import LibraryMark from '@/components/media/LibraryMark';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getContinue, hydrateContinueFromCloud } from '@/lib/continueStore';
import { cardRelease } from '@/lib/cardRelease';
import { getSection } from '@/lib/storage';
import { useLang } from '@/lib/i18n';
import { detailPathFor } from '@/lib/workId';
import { newForYou } from '@/lib/newForYou';

/** Titles in progress that have released more than you have reached. */
export default function NewForYou() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);

  useEffect(() => {
    const read = () => setItems(newForYou(getContinue(), (type, malId) => {
      const item = getSection(type).find((i) => String(i.malId) === String(malId));
      const release = item && cardRelease(item, type);
      return release && !release.isTotal ? Number(release.number) : null;
    }));
    read();
    hydrateContinueFromCloud().then(read).catch(() => {});
  }, []);

  if (!items.length) return null;
  const en = lang === 'en';
  return (
    <section className="mb-4">
      <h2 className="mb-2 text-[15px] font-black">{en ? 'New for you' : 'جديد لك'}</h2>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {items.map((it) => (
          <button key={it.key} type="button" onClick={() => navigate(detailPathFor(it.type, it.malId))}
            className="flex w-56 flex-shrink-0 items-center gap-2 rounded-xl border border-border bg-card p-2 text-start">
            {it.imageUrl && <WorkThumb section={it.type} workId={it.malId} src={it.imageUrl} className="h-16 w-11 rounded-md object-cover" />}
            <span className="min-w-0">
              <bdi className="block truncate text-[13px] font-bold">{it.title}</bdi>
              <span className="text-[12px] font-bold text-primary">
                {en ? `${it.behind} new ${it.type === 'manga' ? 'chapters' : 'episodes'}` : `${it.behind} جديد`}
              </span>
              <LibraryMark section={it.type} workId={it.malId} className="ms-2 align-middle" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
