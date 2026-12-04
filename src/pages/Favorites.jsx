import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { useStore } from '../lib/store'
import { Chip, Grid, Empty, PageTitle } from '../components/ui'

export default function Favorites() {
  const { favorites, toggleFavorite } = useStore()
  const [type, setType] = useState('all')
  const list = favorites.filter((f) => type === 'all' || f.type === type)
  return (
    <div>
      <PageTitle>المفضلة</PageTitle>
      <div className="flex gap-2 px-4 pb-3">
        <Chip active={type === 'all'} onClick={() => setType('all')}>الكل {favorites.length}</Chip>
        <Chip active={type === 'anime'} onClick={() => setType('anime')}>أنمي</Chip>
        <Chip active={type === 'manga'} onClick={() => setType('manga')}>مانجا</Chip>
      </div>
      <div className="px-4">
        {list.length === 0 ? <Empty icon="❤️" title="لا توجد مفضلات بعد" hint="اضغط على القلب في صفحة أي عمل" /> : (
          <Grid>
            {list.map((f) => (
              <div key={f.id} className="relative">
                <Link to={`/discover/${f.type}/${f.anilist_id || f.original_id}`}>
                  <img src={f.image_url} alt={f.title} loading="lazy" className="aspect-[2/3] w-full rounded-xl object-cover ring-1 ring-line" />
                  <p className="mt-1.5 text-[12px] font-semibold leading-tight line-clamp-2" dir="auto">{f.title}</p>
                </Link>
                <button aria-label="إزالة" onClick={() => toggleFavorite({ id: f.anilist_id, type: f.type === 'anime' ? 'ANIME' : 'MANGA' })}
                  className="absolute top-1.5 left-1.5 rounded-full bg-black/70 p-1.5 text-crimson"><Heart size={14} fill="currentColor" /></button>
              </div>
            ))}
          </Grid>
        )}
      </div>
    </div>
  )
}
