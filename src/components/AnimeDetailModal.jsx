import { sheetTransition } from '@/lib/motion';
import { askFranchise } from '@/lib/franchiseSync';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Star, Calendar, Tv, BookOpen, Heart, Clock, CheckCircle, Eye } from 'lucide-react';
import { addItem, toggleFavorite, getSection, useLibraryVersion } from '../lib/storage';
import { getDisplayTitle } from '../lib/titleSystem';
import { latestChapterNumber, displayChapterTotal } from '../lib/chapterCount';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

const ANIME_ACTIONS = [
  { value: 'يُشاهد حالياً', label: 'يُشاهد حالياً', icon: Eye, color: 'border-blue-400/40 text-blue-300 hover:bg-blue-400/10' },
  { value: 'خطة للمشاهدة', label: 'خطة للمشاهدة', icon: Clock, color: 'border-border/50 text-muted-foreground hover:bg-muted/30' },
  { value: 'مكتمل', label: 'مكتمل', icon: CheckCircle, color: 'border-neon/30 text-neon hover:bg-neon/10' },
];
const MANGA_ACTIONS = [
  { value: 'يُقرأ حالياً', label: 'يُقرأ حالياً', icon: Eye, color: 'border-blue-400/40 text-blue-300 hover:bg-blue-400/10' },
  { value: 'خطة للقراءة', label: 'خطة للقراءة', icon: Clock, color: 'border-border/50 text-muted-foreground hover:bg-muted/30' },
  { value: 'مكتمل', label: 'مكتمل', icon: CheckCircle, color: 'border-neon/30 text-neon hover:bg-neon/10' },
];

function alreadyInList(malId, type) {
  const section = type === 'anime' ? 'anime' : 'manga';
  return getSection(section).find(i => i.malId === String(malId));
}

export default function AnimeDetailModal({ item, onClose }) {
  useLibraryVersion();
  const [added, setAdded] = useState(null);
  const [favDone, setFavDone] = useState(false);
  const [liveChapters, setLiveChapters] = useState(0);
  useBodyScrollLock(!!item);
  useBackClose(item, onClose);
  const isMangaItem = item?.itemType !== 'anime';

  // The stored count is a snapshot taken when the work was added; Comix usually
  // has newer chapters, so the modal asks for the freshest number it can find.
  useEffect(() => {
    if (!item || !isMangaItem) return undefined;
    let on = true;
    latestChapterNumber({
      malId: item.mal_id || item.malId || null,
      titles: [item.title, item.title_english, item.title_japanese, item.name].filter(Boolean),
      year: item.year || item.startDate?.year || null,
      anilistCount: item.chapters || 0,
    })
      .then((n) => { if (on) setLiveChapters(Number(n) || 0); })
      .catch(() => {});
    return () => { on = false; };
  }, [item?.mal_id, item?.malId, item?.chapters, isMangaItem]);

  if (!item) return null;

  const isAnime = item.itemType === 'anime';
  const actions = isAnime ? ANIME_ACTIONS : MANGA_ACTIONS;
  const image = item.images?.jpg?.large_image_url || item.images?.jpg?.image_url;
  const existing = alreadyInList(item.mal_id, item.itemType);

  const handleAddToList = (status) => {
    const section = isAnime ? 'anime' : 'manga';
    const newItem = {
      title: getDisplayTitle(item),
      type: isAnime ? (item.type || 'تلفاز') : (item.type || 'مانجا'),
      score: item.score || null,
      imageUrl: image,
      genre: item.genres?.map(g => g.name).join(', ') || '',
      status,
      notes: '',
      episodes: item.episodes || null,
      chapters: item.chapters || null,
      volumes: item.volumes || null,
      malId: String(item.mal_id),
      malScore: item.score,
      synopsis: item.synopsis,
      airingStatus: item.status || null,
    };
    addItem(section, newItem);
    askFranchise(section, item.mal_id, status);
    setAdded(status);
  };

  const handleFavorite = () => {
    const fakeItem = {
      id: `mal_${item.mal_id}`,
      title: getDisplayTitle(item),
      imageUrl: image,
      score: item.score,
    };
    toggleFavorite(fakeItem, item.itemType);
    setFavDone(true);
  };

  const genres = item.genres?.map(g => g.name) || [];
  const studios = item.studios?.map(s => s.name) || item.authors?.map(a => a.name) || [];
  const aired = item.aired?.string || item.published?.string || '';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/80 backdrop-blur-md"
        />

        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={sheetTransition}
          className="relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain glass-heavy rounded-t-3xl sm:rounded-2xl"
        >
          {/* Hero image */}
          <div className="relative h-52 lg:h-64 overflow-hidden rounded-t-3xl lg:rounded-t-2xl">
            {image ? (
              <img decoding="async" src={image} alt={item.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-b from-deep-sea to-charcoal" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />

            {/* Close */}
            <button
              onClick={onClose}
              className="absolute top-3 right-3 w-9 h-9 glass rounded-full flex items-center justify-center min-w-[44px] min-h-[44px]"
            >
              <X size={18} className="text-white" />
            </button>

            {/* Score */}
            {item.score && (
              <div className="absolute top-3 left-3 glass rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                <Star size={14} className="text-yellow-400" fill="currentColor" />
                <span className="text-sm font-bold text-white">{item.score}</span>
                <span className="text-xs text-white/60">/ 10</span>
              </div>
            )}

            {/* Title bottom */}
            <div className="absolute bottom-0 left-0 right-0 p-4">
              <div className="flex items-center gap-2 mb-1">
                {isAnime ? <Tv size={14} className="text-neon" /> : <BookOpen size={14} className="text-blue-400" />}
                {item.type && <span className="text-xs text-muted-foreground">{item.type}</span>}
                {item.status && <span className="text-xs text-muted-foreground">• {item.status}</span>}
              </div>
              <h2 className="text-lg font-black text-white leading-tight">{getDisplayTitle(item)}</h2>
              {item.title_english && item.title_english !== item.title && (
                <p className="text-xs text-white/60 mt-0.5">{item.title_english}</p>
              )}
            </div>
          </div>

          <div className="p-4 lg:p-5 space-y-5">
            {/* Stats row */}
            <div className="grid grid-cols-3 gap-2">
              {isAnime && item.episodes && (
                <div className="rounded-xl bg-muted/20 p-3 text-center">
                  <p className="text-base font-bold text-foreground">{item.episodes}</p>
                  <p className="text-[10px] text-muted-foreground">حلقة</p>
                </div>
              )}
              {!isAnime && (item.chapters || liveChapters) && (
                <div className="rounded-xl bg-muted/20 p-3 text-center">
                  <p className="text-base font-bold text-foreground">
                    {displayChapterTotal(item.chapters, liveChapters) || item.chapters}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    فصل{Number(liveChapters) > Number(item.chapters || 0) ? ' · محدّث' : ''}
                  </p>
                </div>
              )}
              {!isAnime && item.volumes && (
                <div className="rounded-xl bg-muted/20 p-3 text-center">
                  <p className="text-base font-bold text-foreground">{item.volumes}</p>
                  <p className="text-[10px] text-muted-foreground">مجلد</p>
                </div>
              )}
              {item.rank && (
                <div className="rounded-xl bg-muted/20 p-3 text-center">
                  <p className="text-base font-bold text-neon">#{item.rank}</p>
                  <p className="text-[10px] text-muted-foreground">ترتيب</p>
                </div>
              )}
              {item.members && (
                <div className="rounded-xl bg-muted/20 p-3 text-center">
                  <p className="text-base font-bold text-foreground">{(item.members / 1000).toFixed(0)}K</p>
                  <p className="text-[10px] text-muted-foreground">عضو</p>
                </div>
              )}
            </div>

            {/* Info */}
            {(aired || studios.length > 0) && (
              <div className="flex flex-wrap gap-2 text-xs">
                {aired && (
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Calendar size={12} />
                    <span>{aired}</span>
                  </div>
                )}
                {studios.length > 0 && (
                  <div className="text-muted-foreground">
                    {studios.slice(0, 2).join(', ')}
                  </div>
                )}
              </div>
            )}

            {/* Genres */}
            {genres.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {genres.map(g => (
                  <span key={g} className="text-[10px] px-2.5 py-1 rounded-full bg-muted/30 text-muted-foreground border border-border/30">
                    {g}
                  </span>
                ))}
              </div>
            )}

            {/* Synopsis */}
            {item.synopsis && (
              <div>
                <p className="text-xs font-bold text-muted-foreground mb-1.5">القصة</p>
                <p className="text-xs text-muted-foreground/80 leading-relaxed line-clamp-4">
                  {item.synopsis}
                </p>
              </div>
            )}

            {/* Status if already added */}
            {existing && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-neon/5 border border-neon/20">
                <CheckCircle size={14} className="text-neon" />
                <span className="text-xs text-neon">تمت الإضافة: {existing.status}</span>
              </div>
            )}

            {/* Action buttons */}
            {!existing && (
              <div>
                <p className="text-xs font-bold text-muted-foreground mb-2">إضافة إلى القائمة</p>
                <div className="grid grid-cols-3 gap-2">
                  {actions.map(action => {
                    const Icon = action.icon;
                    const isSelected = added === action.value;
                    return (
                      <button
                        key={action.value}
                        onClick={() => handleAddToList(action.value)}
                        disabled={!!added}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all min-h-[64px] ${
                          isSelected
                            ? 'bg-neon/15 border-neon/40 text-neon'
                            : action.color
                        } disabled:opacity-60`}
                      >
                        <Icon size={18} />
                        <span className="text-[10px] font-medium text-center leading-tight">{action.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Favorite button */}
            <button
              onClick={handleFavorite}
              className={`w-full flex items-center justify-center gap-2 h-11 rounded-xl border transition-all ${
                favDone
                  ? 'bg-crimson/15 border-crimson/40 text-crimson'
                  : 'bg-muted/20 border-border/40 text-muted-foreground hover:text-crimson hover:border-crimson/30'
              }`}
            >
              <Heart size={16} className={favDone ? 'fill-crimson text-crimson' : ''} />
              <span className="text-sm font-medium">{favDone ? 'تمت الإضافة للمفضلة' : 'إضافة للمفضلة'}</span>
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}