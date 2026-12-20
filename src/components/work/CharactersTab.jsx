import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { useLang } from '../../lib/i18n';

const pic = (c) => c?.images?.webp?.image_url || c?.images?.jpg?.image_url || '';

function Card({ name, img, sub, onClick, wide }) {
  return (
    <button onClick={onClick}
      className={`relative flex-shrink-0 ${wide ? 'w-full' : 'w-[31vw] max-w-[150px]'} aspect-[3/4] rounded-2xl overflow-hidden bg-[#1a1d22] text-right active:scale-[0.97] transition-transform`}>
      {img ? <img decoding="async" src={img} alt={name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        : <span className="absolute inset-0 flex items-center justify-center text-3xl text-white/15 font-black">{name?.charAt(0)}</span>}
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 p-2.5">
        <span className="block text-white text-[13px] font-black leading-tight line-clamp-2" dir="auto">{name}</span>
        {sub && <span className="block text-white/60 text-[10px] mt-0.5 truncate" dir="auto">{sub}</span>}
      </span>
    </button>
  );
}

function Row({ title, count, expanded, onMore, children, t }) {
  return (
    <section className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-white text-lg font-black">{title}{count ? <span className="text-white/40 text-sm font-bold"> · {count}</span> : null}</h3>
        {onMore && <button onClick={onMore} className="text-sm font-bold text-[#6d8bff]">{expanded ? t('charactersTab.showLess') : t('charactersTab.showMore')}</button>}
      </div>
      {children}
    </section>
  );
}

/** Characters tab: every character (main + supporting) and the staff. */
export default function CharactersTab({ type, malId, characters = [], item, staff: staffProp = null }) {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const [staff, setStaff] = useState(() => staffProp || []);
  const [open, setOpen] = useState({ support: false, staff: false });

  useEffect(() => {
    let on = true;
    // AniList-only works have no MAL id and no Jikan staff endpoint; their
    // staff comes from the caller instead.
    if (!malId) { setStaff(staffProp || []); return () => { on = false; }; }
    setStaff([]);
    const path = type === 'anime' ? `/anime/${malId}/staff` : `/manga/${malId}/staff`;
    jikanGet(path).then(j => { if (on) setStaff(Array.isArray(j?.data) ? j.data : []); }).catch(() => {});
    return () => { on = false; };
  }, [type, malId, staffProp]);

  const main = characters.filter(c => c.role === 'Main');
  const support = characters.filter(c => c.role !== 'Main');
  const staffList = [
    ...staff.map(s => ({
      id: s.id || s.person?.mal_id,
      name: s.name || s.person?.name,
      img: s.img || pic(s.person),
      sub: s.sub || (s.positions || []).slice(0, 2).join('، '),
      url: s.url || s.person?.url,
    })),
    ...(item?.authors || []).map(a => ({ id: a.mal_id, name: a.name, img: '', sub: a.type === 'people' ? t('charactersTab.author') : '', url: a.url })),
  ].filter((person, i, list) => person.name && list.findIndex(p => p.name === person.name) === i);

  if (!characters.length && !staffList.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <Users size={36} className="text-white/15 mb-3" />
        <p className="text-white/50 text-sm">{t('charactersTab.noCharacters')}</p>
      </div>
    );
  }

  const charCard = (c, wide) => {
    const va = c.voice_actors?.find(v => v.language === 'Japanese');
    const malId = c.character?.mal_id;
    const url = c.character?.url;
    return <Card key={malId || c.character?.name} wide={wide} name={c.character?.name} img={pic(c.character)} sub={va?.person?.name}
      onClick={() => {
        if (malId) navigate(`/character/${malId}`);
        else if (url) window.open(url, '_blank', 'noopener,noreferrer');
      }} />;
  };

  return (
    <div dir={dir}>
      {main.length > 0 && (
        <Row title={t('charactersTab.mainCharacters')} count={main.length} t={t}>
          <div className="grid grid-cols-3 gap-2.5">{main.map(c => charCard(c, true))}</div>
        </Row>
      )}
      {support.length > 0 && (
        <Row title={t('charactersTab.supportCharacters')} count={support.length} expanded={open.support} onMore={support.length > 3 ? () => setOpen(o => ({ ...o, support: !o.support })) : null} t={t}>
          {open.support
            ? <div className="grid grid-cols-3 gap-2.5">{support.map(c => charCard(c, true))}</div>
            : <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">{support.slice(0, 12).map(c => charCard(c, false))}</div>}
        </Row>
      )}
      {staffList.length > 0 && (
        <Row title={t('charactersTab.staff')} count={staffList.length} expanded={open.staff} onMore={staffList.length > 3 ? () => setOpen(o => ({ ...o, staff: !o.staff })) : null} t={t}>
          {open.staff
            ? <div className="grid grid-cols-3 gap-2.5">{staffList.map((s, k) => <Card key={`${s.id}-${k}`} wide name={s.name} img={s.img} sub={s.sub} onClick={() => s.url && window.open(s.url, '_blank', 'noopener')} />)}</div>
            : <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">{staffList.slice(0, 12).map((s, k) => <Card key={`${s.id}-${k}`} name={s.name} img={s.img} sub={s.sub} onClick={() => s.url && window.open(s.url, '_blank', 'noopener')} />)}</div>}
        </Row>
      )}
    </div>
  );
}
