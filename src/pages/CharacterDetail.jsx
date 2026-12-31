import { getSynopsisAr } from '../lib/synopsisAr';
import { VolumeText } from '@/components/media/Volume';
import WorkVolume from '@/components/media/WorkVolume';
import { useState, useEffect } from 'react';
import { jikanGet } from '../lib/jikan';
import { onlyAllowed } from '../lib/adultCheck';
import { anilistCharacter } from '../lib/anilist';
import { useParams, useNavigate } from 'react-router-dom';
import ImageViewer from '@/components/ImageViewer';
import { ArrowRight, Cake, Droplets, Eye, EyeOff, Flag, Mic, Ruler, Scale, Shield, Sword, User, UserRound } from 'lucide-react';
import { parseCharacterStats } from '../lib/characterProfile';
import { useLang } from '../lib/i18n';

const roleWork = (row, section) => row?.entry || row?.[section] || null;

/** The character's works without the banned ones, in one shape for the page. */
function allowedRoles(rows, section) {
  const list = (rows || []).map((row) => ({ ...row, entry: roleWork(row, section) })).filter((row) => row.entry);
  return onlyAllowed(list, section, (row) => row.entry.mal_id);
}
import LoadFailed from '@/components/media/LoadFailed';

export default function CharacterDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const ROLE_MAP = { Main: t('characterDetail.role.main'), Supporting: t('characterDetail.role.supporting'), Villain: t('characterDetail.role.villain') };
  const [char, setChar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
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
    let on = true;
    window.scrollTo(0, 0);
    setLoading(true);
    // "al-123" = an AniList character (shown when MAL/Jikan was unavailable)
    const load = String(id).startsWith('al-')
      ? anilistCharacter(String(id).slice(3)).then(data => ({ data }))
      : jikanGet(`/characters/${id}/full`);
    load
      .then(json => {
        const data = json?.data && !Array.isArray(json.data) ? json.data : null;
        if (!on) return;
        // Roles are names only: show them once their age rating is known.
        setChar(data ? { ...data, anime: [], manga: [] } : null);
        setLoading(false);
        if (data) {
          Promise.all([allowedRoles(data.anime, 'anime'), allowedRoles(data.manga, 'manga')])
            .then(([anime, manga]) => { if (on) setChar((prev) => (prev ? { ...prev, anime, manga } : prev)); })
            .catch(() => {});
        }
        if (data?.about && !String(id).startsWith('al-')) {
          setTranslating(true);
          getSynopsisAr('character', id)
            .then(res => { if (on && res) setArabicAbout(res); })
            .catch(() => {})
            .finally(() => setTranslating(false));
        }
      })
      .catch(() => { if (on) setLoading(false); });
    return () => { on = false; };
  }, [id, retry]);

  if (loading) return (
    <div className="min-h-dvh" role="status" aria-busy="true" dir={dir}>
      <div className="mx-auto flex max-w-xl items-end gap-4 px-4 pb-6 pt-16 lg:max-w-[1100px] lg:pt-[calc(var(--header-offset)+36px)]">
        <div className="min-w-0 flex-1 space-y-2.5">
          <span className="block h-7 w-4/5 rounded-lg shimmer" />
          <span className="block h-4 w-2/5 rounded shimmer" />
          <span className="block h-6 w-24 rounded-full shimmer" />
        </div>
        <span className="block h-44 w-32 shrink-0 rounded-2xl shimmer" />
      </div>
      <div className="mx-auto max-w-xl space-y-3 px-4 lg:max-w-[1100px]">
        <span className="block h-20 rounded-2xl shimmer" />
        <span className="block h-44 rounded-2xl shimmer" />
      </div>
    </div>
  );

  if (!char) return (
    <LoadFailed id={`character:${id}`} message={t('characterDetail.loadFailed')} onRetry={() => setRetry((n) => n + 1)}
      onBack={() => navigate(-1)} backLabel={t('characterDetail.back')} />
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
  const stats = parseCharacterStats(aboutText);

  const gallery = [...new Set([...(pics.length ? [...pics].reverse() : []), char.images?.jpg?.image_url].filter(Boolean))];

  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir={dir}>
      <ImageViewer images={gallery} imageUrl={image} title={nameEn} open={viewer} onClose={() => setViewer(false)} />
      {/* Back */}
      <button
        onClick={() => {
          const idx = Number(window.history.state?.idx) || 0;
          navigate(idx > 0 ? -1 : '/', idx > 0 ? undefined : { replace: true });
        }}
        aria-label={t('characterDetail.back')}
        className="lg:hidden fixed right-4 z-[75] w-11 h-11 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/50"
        style={{ top: 'calc(var(--safe-top) + 12px)' }}
      >
        <ArrowRight size={20} className="text-primary-foreground" />
      </button>

      {/* Hero */}
      <div className="relative min-h-[280px] overflow-hidden">
        {image && (
          <>
            <img decoding="async" src={image} alt="" className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-40" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/70 to-background" />
          </>
        )}
        <div className="relative z-10 flex items-end gap-4 px-4 pt-16 pb-6 max-w-xl mx-auto lg:max-w-[1100px] lg:gap-10 lg:pt-[calc(var(--header-offset)+36px)]">
          {/* Text */}
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-black text-white leading-tight mb-0.5 lg:text-[40px]">{nameEn}</h1>
            {nameJa && <p className="text-sm text-white/50 mb-2">{nameJa}</p>}
            {role && (
              <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-primary/30 text-primary border border-primary/30">
                {ROLE_MAP[role] || role}
              </span>
            )}
          </div>
          {/* Poster */}
          {image && (
            <button onClick={() => setViewer(true)} aria-label={t('characterDetail.viewPhotos')}
              className="relative w-24 h-36 flex-shrink-0 lg:h-72 lg:w-48 rounded-2xl overflow-hidden border-2 border-primary shadow-2xl shadow-primary/50 active:scale-95 transition-transform">
              <img decoding="async" src={image} alt={nameEn} className="w-full h-full object-cover" />
              {pics.length > 1 && <span className="absolute bottom-1 left-1 px-1.5 rounded-md bg-black/70 text-white text-[9px] font-black">{t('characterDetail.photosCount', { n: pics.length })}</span>}
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto mt-2 max-w-xl space-y-4 px-4 lg:max-w-[1100px] lg:columns-2 lg:gap-5 lg:space-y-0 lg:[&>*]:mb-5 lg:[&>*]:break-inside-avoid">

        {/* Favorites count */}
        {char.favorites > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="text-primary font-bold">♥ {char.favorites?.toLocaleString('en-US')}</span>
            <span>{t('characterDetail.fans')}</span>
          </div>
        )}

        {(() => {
          const rows = [
            stats.age && { Icon: UserRound, label: t('characterDetail.age'), value: stats.age },
            stats.height && { Icon: Ruler, label: t('characterDetail.height'), value: stats.height },
            stats.weight && { Icon: Scale, label: t('characterDetail.weight'), value: stats.weight },
            stats.birthday && { Icon: Cake, label: t('characterDetail.birthday'), value: stats.birthday },
            stats.bloodType && { Icon: Droplets, label: t('characterDetail.bloodType'), value: stats.bloodType },
            stats.affiliation && { Icon: Flag, label: t('characterDetail.affiliation'), value: stats.affiliation },
            stats.occupation && { Icon: Shield, label: t('characterDetail.occupation'), value: stats.occupation },
          ].filter(Boolean);
          if (!rows.length) return null;
          return (
            <div className="slip p-4">
              <p className="text-xs font-bold text-primary mb-3">{t('characterDetail.data')}</p>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {rows.map(({ Icon, label, value }) => (
                  <div key={label} className="flex min-w-0 items-start gap-2 rounded-xl bg-muted/20 px-3 py-2">
                    <Icon size={12} className="mt-0.5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold text-muted-foreground">{label}</dt>
                      <dd className="break-words text-[11px] font-bold text-foreground/85" dir="auto">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          );
        })()}

        {/* Work Reference */}
        {work && (
          <div className="slip p-4">
            <p className="text-xs font-bold text-primary mb-3 flex items-center gap-1.5">
              <User size={12} /> {t('characterDetail.workLink')}
            </p>
            <div className="flex items-center gap-3">
              {work.entry?.images?.jpg?.image_url && (
                <img loading="lazy" decoding="async"
                  src={work.entry.images.jpg.image_url}
                  alt={work.entry.title}
                  className="vol-mini w-12 object-cover"
                />
              )}
              <div>
                <p className="text-sm font-bold text-foreground">{work.entry?.title}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{anime ? t('characterDetail.anime') : t('characterDetail.manga')}</p>
                {role && <p className="text-[10px] text-primary mt-0.5">{ROLE_MAP[role] || role}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Voice Actor */}
        {va && (
          <div className="slip p-4">
            <p className="text-xs font-bold text-primary mb-3 flex items-center gap-1.5">
              <Mic size={12} /> {t('characterDetail.voiceActor')}
            </p>
            <div className="flex items-center gap-3">
              {va.person?.images?.jpg?.image_url && (
                <img loading="lazy" decoding="async"
                  src={va.person.images.jpg.image_url}
                  alt={va.person.name}
                  className="w-10 h-10 rounded-full object-cover border border-border/40 flex-shrink-0"
                />
              )}
              <div>
                <p className="text-sm font-bold text-foreground">{va.person?.name}</p>
                <p className="text-[10px] text-muted-foreground">{t('characterDetail.japanese')}</p>
              </div>
            </div>
          </div>
        )}

        {/* All anime appearances */}
        {char.anime?.length > 1 && (
          <div className="slip p-4">
            <p className="text-xs font-bold text-primary mb-3">{t('characterDetail.animeAppearances')}</p>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {char.anime.map((a, i) => (
                <div key={i} className="w-24 flex-shrink-0">
                  <WorkVolume section="anime" workId={a.entry?.mal_id} image={a.entry?.images?.jpg?.image_url} title={a.entry?.title} />
                  <VolumeText title={a.entry?.title} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* About / Bio with spoiler toggle */}
        {(char.about || arabicAbout) && (
          <div className="slip p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-primary flex items-center gap-1.5">
                <Sword size={12} /> {t('characterDetail.about')}
              </p>
              <button
                onClick={() => setShowSpoiler(s => !s)}
                className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg bg-muted/20 border border-border/30"
              >
                {showSpoiler ? <EyeOff size={10} /> : <Eye size={10} />}
                {showSpoiler ? t('characterDetail.hideSpoiler') : t('characterDetail.showWithSpoiler')}
              </button>
            </div>

            {!showSpoiler ? (
              <div>
                {translating ? (
                  <div className="flex items-center gap-2 justify-center py-4">
                    <div className="w-4 h-4 border-2 border-muted border-t-primary rounded-full animate-spin" />
                    <p className="text-xs text-muted-foreground">{t('characterDetail.translating')}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground/90 leading-relaxed line-clamp-4">
                    {aboutText}
                  </p>
                )}
                <p className="text-[10px] text-yellow-400/70 mt-2">{t('characterDetail.spoilerWarning')}</p>
              </div>
            ) : (
              translating ? (
                <div className="flex items-center gap-2 justify-center py-4">
                  <div className="w-4 h-4 border-2 border-muted border-t-primary rounded-full animate-spin" />
                  <p className="text-xs text-muted-foreground">{t('characterDetail.translating')}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground/90 leading-relaxed">{aboutText}</p>
              )
            )}
          </div>
        )}

        {/* All voices */}
        {char.voices?.length > 1 && (
          <div className="slip p-4">
            <p className="text-xs font-bold text-primary mb-3 flex items-center gap-1.5">
              <Mic size={12} /> {t('characterDetail.allVoiceActors')}
            </p>
            <div className="space-y-2">
              {char.voices.map((v, i) => (
                <div key={i} className="flex items-center gap-3">
                  {v.person?.images?.jpg?.image_url && (
                    <img loading="lazy" decoding="async" src={v.person.images.jpg.image_url} alt={v.person.name}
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