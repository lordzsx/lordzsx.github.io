import { getSynopsisAr } from '../lib/synopsisAr';
import { useState, useEffect } from 'react';
import { jikanGet } from '../lib/jikan';
import { anilistCharacter } from '../lib/anilist';
import { useParams, useNavigate } from 'react-router-dom';
import ImageViewer from '@/components/ImageViewer';
import { ArrowRight, Eye, EyeOff, Sword, User, Mic } from 'lucide-react';

const ROLE_MAP = { Main: 'بطل رئيسي', Supporting: 'شخصية مساندة', Villain: 'شرير' };

export default function CharacterDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [char, setChar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showSpoiler, setShowSpoiler] = useState(false);
  const [arabicAbout, setArabicAbout] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [pics, setPics] = useState([]);
  const [viewer, setViewer] = useState(false);

  // Every official picture of the character, largest size available
  useEffect(() => {
    setPics([]);
    if (String(id).startsWith('al-')) return;
    jikanGet(`/characters/${id}/pictures`)
      .then(j => setPics((j?.data || []).map(p => p.jpg?.large_image_url || p.jpg?.image_url || p.webp?.large_image_url).filter(Boolean)))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setLoading(true);
    // "al-123" = an AniList character (shown when MAL/Jikan was unavailable)
    const load = String(id).startsWith('al-')
      ? anilistCharacter(String(id).slice(3)).then(data => ({ data }))
      : jikanGet(`/characters/${id}/full`);
    load
      .then(json => {
        const data = json?.data && !Array.isArray(json.data) ? json.data : null;
        setChar(data);
        setLoading(false);
        if (data?.about && !String(id).startsWith('al-')) {
          setTranslating(true);
          getSynopsisAr('character', id)
            .then(res => { if (res) setArabicAbout(res); })
            .catch(() => {})
            .finally(() => setTranslating(false));
        }
      })
      .catch(() => setLoading(false));
  }, [id]);

  if (loading) return (
    <div className="min-h-dvh flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-muted border-t-red-500 rounded-full animate-spin" />
    </div>
  );

  if (!char) return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-4">
      <p className="text-muted-foreground">تعذّر تحميل بيانات الشخصية</p>
      <button onClick={() => navigate(-1)} className="text-red-400 text-sm">رجوع</button>
    </div>
  );

  const image = char.images?.jpg?.image_url || char.images?.webp?.image_url;
  const va = char.voices?.find(v => v.language === 'Japanese');
  const anime = char.anime?.[0];
  const manga = char.manga?.[0];
  const work = anime || manga;
  const role = char.anime?.[0]?.role || char.manga?.[0]?.role;

  // Parse nicknames / name parts
  const nameEn = char.name || '';
  const nameJa = char.name_kanji || '';

  // Parse about for abilities/stats keywords
  const aboutText = arabicAbout || char.about || '';

  const gallery = [...new Set([...(pics.length ? [...pics].reverse() : []), char.images?.jpg?.image_url].filter(Boolean))];

  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir="rtl">
      <ImageViewer images={gallery} imageUrl={image} title={nameEn} open={viewer} onClose={() => setViewer(false)} />
      {/* Back */}
      <button
        onClick={() => navigate(-1)}
        className="fixed right-4 z-50 w-11 h-11 rounded-full bg-red-600 flex items-center justify-center shadow-lg shadow-red-900/50"
        style={{ top: 'calc(var(--safe-top) + 12px)' }}
      >
        <ArrowRight size={20} className="text-white" />
      </button>

      {/* Hero */}
      <div className="relative min-h-[280px] overflow-hidden">
        {image && (
          <>
            <img decoding="async" src={image} alt="" className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-40" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/70 to-background" />
          </>
        )}
        <div className="relative z-10 flex items-end gap-4 px-4 pt-16 pb-6 max-w-xl mx-auto">
          {/* Text */}
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-black text-white leading-tight mb-0.5">{nameEn}</h1>
            {nameJa && <p className="text-sm text-white/50 mb-2">{nameJa}</p>}
            {role && (
              <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-red-600/30 text-red-300 border border-red-500/30">
                {ROLE_MAP[role] || role}
              </span>
            )}
          </div>
          {/* Poster */}
          {image && (
            <button onClick={() => setViewer(true)} aria-label="عرض الصور"
              className="relative w-24 h-36 flex-shrink-0 rounded-2xl overflow-hidden border-2 border-red-500 shadow-2xl shadow-red-900/50 active:scale-95 transition-transform">
              <img decoding="async" src={image} alt={nameEn} className="w-full h-full object-cover" />
              {pics.length > 1 && <span className="absolute bottom-1 left-1 px-1.5 rounded-md bg-black/70 text-white text-[9px] font-black">{pics.length} صور</span>}
            </button>
          )}
        </div>
      </div>

      <div className="px-4 max-w-xl mx-auto space-y-4 mt-2">

        {/* Favorites count */}
        {char.favorites > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="text-red-400 font-bold">♥ {char.favorites?.toLocaleString()}</span>
            <span>مشجع</span>
          </div>
        )}

        {/* Work Reference */}
        {work && (
          <div className="bg-[#1c1c1c] rounded-2xl p-4 border border-border/30">
            <p className="text-xs font-bold text-red-400 mb-3 flex items-center gap-1.5">
              <User size={12} /> الارتباط بالعمل
            </p>
            <div className="flex items-center gap-3">
              {work.entry?.images?.jpg?.image_url && (
                <img decoding="async"
                  src={work.entry.images.jpg.image_url}
                  alt={work.entry.title}
                  className="w-12 h-16 rounded-lg object-cover border border-border/40 flex-shrink-0"
                />
              )}
              <div>
                <p className="text-sm font-bold text-foreground">{work.entry?.title}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{anime ? 'أنمي' : 'مانجا'}</p>
                {role && <p className="text-[10px] text-red-400 mt-0.5">{ROLE_MAP[role] || role}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Voice Actor */}
        {va && (
          <div className="bg-[#1c1c1c] rounded-2xl p-4 border border-border/30">
            <p className="text-xs font-bold text-red-400 mb-3 flex items-center gap-1.5">
              <Mic size={12} /> مؤدي الصوت (Seiyuu)
            </p>
            <div className="flex items-center gap-3">
              {va.person?.images?.jpg?.image_url && (
                <img decoding="async"
                  src={va.person.images.jpg.image_url}
                  alt={va.person.name}
                  className="w-10 h-10 rounded-full object-cover border border-border/40 flex-shrink-0"
                />
              )}
              <div>
                <p className="text-sm font-bold text-foreground">{va.person?.name}</p>
                <p className="text-[10px] text-muted-foreground">اليابانية</p>
              </div>
            </div>
          </div>
        )}

        {/* All anime appearances */}
        {char.anime?.length > 1 && (
          <div className="bg-[#1c1c1c] rounded-2xl p-4 border border-border/30">
            <p className="text-xs font-bold text-red-400 mb-3">الظهور في الأنمي</p>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {char.anime.map((a, i) => (
                <div key={i} className="flex-shrink-0 w-16 text-center">
                  {a.entry?.images?.jpg?.image_url && (
                    <img decoding="async" src={a.entry.images.jpg.image_url} alt={a.entry.title}
                      className="w-16 h-20 rounded-lg object-cover border border-border/30 mb-1" />
                  )}
                  <p className="text-[8px] text-muted-foreground line-clamp-2">{a.entry?.title}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* About / Bio with spoiler toggle */}
        {(char.about || arabicAbout) && (
          <div className="bg-[#1c1c1c] rounded-2xl p-4 border border-border/30">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-red-400 flex items-center gap-1.5">
                <Sword size={12} /> النبذة التعريفية
              </p>
              <button
                onClick={() => setShowSpoiler(s => !s)}
                className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg bg-muted/20 border border-border/30"
              >
                {showSpoiler ? <EyeOff size={10} /> : <Eye size={10} />}
                {showSpoiler ? 'إخفاء الحرق' : 'عرض مع الحرق'}
              </button>
            </div>

            {!showSpoiler ? (
              <div>
                {translating ? (
                  <div className="flex items-center gap-2 justify-center py-4">
                    <div className="w-4 h-4 border-2 border-muted border-t-red-500 rounded-full animate-spin" />
                    <p className="text-xs text-muted-foreground">جاري الترجمة...</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground/90 leading-relaxed line-clamp-4">
                    {aboutText}
                  </p>
                )}
                <p className="text-[10px] text-yellow-400/70 mt-2">⚠️ قد يحتوي على حرق — اضغط "عرض مع الحرق" للقراءة الكاملة</p>
              </div>
            ) : (
              translating ? (
                <div className="flex items-center gap-2 justify-center py-4">
                  <div className="w-4 h-4 border-2 border-muted border-t-red-500 rounded-full animate-spin" />
                  <p className="text-xs text-muted-foreground">جاري الترجمة...</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground/90 leading-relaxed">{aboutText}</p>
              )
            )}
          </div>
        )}

        {/* All voices */}
        {char.voices?.length > 1 && (
          <div className="bg-[#1c1c1c] rounded-2xl p-4 border border-border/30">
            <p className="text-xs font-bold text-red-400 mb-3 flex items-center gap-1.5">
              <Mic size={12} /> مؤدو الأصوات
            </p>
            <div className="space-y-2">
              {char.voices.map((v, i) => (
                <div key={i} className="flex items-center gap-3">
                  {v.person?.images?.jpg?.image_url && (
                    <img decoding="async" src={v.person.images.jpg.image_url} alt={v.person.name}
                      className="w-8 h-8 rounded-full object-cover border border-border/30 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-foreground">{v.person?.name}</p>
                    <p className="text-[10px] text-muted-foreground">{v.language}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}