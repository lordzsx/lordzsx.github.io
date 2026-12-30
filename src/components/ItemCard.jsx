import { motion } from 'framer-motion';
import { Star, Heart, Trash2 } from 'lucide-react';
import { useState } from 'react';

const STATUS_CONFIG = {
  'مكتمل':          { bg: 'bg-red-600',    icon: '✓' },
  'يُشاهد حالياً':  { bg: 'bg-green-600',  icon: '▶' },
  'يُقرأ حالياً':   { bg: 'bg-green-600',  icon: '▶' },
  'خطة للمشاهدة':  { bg: 'bg-orange-500', icon: '⏱' },
  'خطة للقراءة':   { bg: 'bg-orange-500', icon: '⏱' },
};

export default function ItemCard({ item, onDelete, onFavorite, isFav, index = 0, onClick }) {
  const [imgError, setImgError] = useState(false);

  const scoreColor = item.score >= 9 ? 'text-neon' :
    item.score >= 7 ? 'text-yellow-400' :
    item.score >= 5 ? 'text-orange-400' : 'text-crimson';

  const statusCfg = item.status ? STATUS_CONFIG[item.status] : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.3 }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      onClick={onClick}
      className={`group relative rounded-xl overflow-hidden bg-card border border-border/50 hover:border-neon/20 transition-all duration-300 ${onClick ? 'cursor-pointer' : ''}`}
    >
      {/* Image */}
      <div className="aspect-[3/4] relative overflow-hidden bg-muted/20">
        {item.imageUrl && !imgError ? (
          <img loading="lazy" decoding="async"
            src={item.imageUrl}
            alt={item.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={() => setImgError(true)}
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-deep-sea/20 to-charcoal">
            <span className="text-3xl font-bold text-muted-foreground/20">
              {item.title?.charAt(0)}
            </span>
          </div>
        )}

        {/* Score badge */}
        {item.score && (
          <div className="absolute top-2 left-2 glass rounded-lg px-2 py-1 flex items-center gap-1">
            <Star size={12} className={scoreColor} fill="currentColor" />
            <span className={`text-xs font-bold ${scoreColor}`}>{item.score}</span>
          </div>
        )}

        {/* Status badge top-right */}
        {statusCfg && (
          <div className={`absolute top-2 right-2 ${statusCfg.bg} rounded-md px-1.5 py-0.5 flex items-center gap-0.5`}>
            <span className="text-[9px] font-black text-white">{statusCfg.icon}</span>
          </div>
        )}

        {/* Fav button - always visible */}
        {onFavorite && (
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={(e) => { e.stopPropagation(); onFavorite(); }}
            className="absolute bottom-2 left-2 w-7 h-7 glass rounded-full flex items-center justify-center"
          >
            <Heart size={13} className={isFav ? 'text-crimson fill-crimson' : 'text-white/70'} />
          </motion.button>
        )}

        {onDelete && (
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="absolute top-2 right-2 w-7 h-7 glass rounded-full items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hidden"
          >
            <Trash2 size={12} className="text-crimson/70" />
          </motion.button>
        )}
      </div>

      {/* Title box — separated below image */}
      <div className="bg-black px-2 py-2">
        <h3 className="text-[11px] font-bold text-white line-clamp-2 leading-tight" dir="auto">{item.title}</h3>
        {statusCfg && (
          <span className={`inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded-full font-bold text-white ${statusCfg.bg}`}>
            {item.status}
          </span>
        )}
      </div>
    </motion.div>
  );
}