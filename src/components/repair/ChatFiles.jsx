import { useEffect, useState } from 'react';
import { FileText, ImageOff, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { fileLink } from '@/lib/teamWorkspace';

function ChatFile({ file, onRemove }) {
  const { lang } = useLang();
  const [url, setUrl] = useState('');
  const [lost, setLost] = useState(false);
  const picture = file.type?.startsWith('image/');
  useEffect(() => {
    let live = true;
    fileLink(file.path).then((u) => live && setUrl(u), () => live && setLost(true));
    return () => { live = false; };
  }, [file.path]);
  const body = picture && !lost
    ? <img src={url || undefined} alt={file.name} onError={() => url && setLost(true)} className={`rounded-xl bg-white/[0.06] object-cover ${onRemove ? 'h-14 w-14' : 'max-h-64 min-h-20 w-full min-w-20'}`} />
    : <span className="flex h-11 max-w-[220px] items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 text-[12px] font-bold text-white/85">{lost ? <ImageOff size={14} className="shrink-0" /> : <FileText size={14} className="shrink-0" />}<bdi className="truncate">{file.name}</bdi></span>;
  return (
    <div className="relative">
      {onRemove ? body : <a href={url || undefined} target="_blank" rel="noreferrer" aria-label={file.name}>{body}</a>}
      {onRemove && (
        <button type="button" onClick={() => onRemove(file.path)} aria-label={`${lang === 'en' ? 'Remove' : 'إزالة'} ${file.name}`}
          className="absolute -end-2 -top-2 grid h-7 w-7 place-items-center rounded-full border border-white/20 bg-black text-white"><X size={13} /></button>
      )}
    </div>
  );
}

/** Private files of a message. With onRemove they are still being chosen. */
export function FileList({ files, onRemove }) {
  if (!files?.length) return null;
  return <div className={`flex flex-wrap gap-2.5 ${onRemove ? 'pt-2' : 'mt-2'}`}>{files.map((f) => <ChatFile key={f.path} file={f} onRemove={onRemove} />)}</div>;
}
