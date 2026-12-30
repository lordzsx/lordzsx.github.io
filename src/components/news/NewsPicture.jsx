import { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { pictureRatio } from '@/lib/news';

const measured = new Map(); // picture address → ratio, for pictures already seen
const isTall = (ratio) => ratio < 0.95;

/** The real shape of an article's picture; corrected once the picture loads. */
export function usePicture(article) {
  const url = article?.image_url || '';
  const [seen, setSeen] = useState({ url: '', ratio: 0 });
  const ratio = (seen.url === url && seen.ratio) || measured.get(url) || pictureRatio(article);
  const onLoad = (event) => {
    const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
    if (!w || !h) return;
    measured.set(url, w / h);
    // Compared with what is on screen: another card may have measured it first.
    if (Math.abs(ratio - w / h) > 0.02) setSeen({ url, ratio: w / h });
  };
  return { ratio, tall: isTall(ratio), onLoad };
}

/** The whole picture, never cropped. `frame` is the ratio of the box it is in. */
export default function NewsPicture({ article, picture, frame = 16 / 9, eager = false, className = '', as = 'span', ...rest }) {
  const Tag = /** @type {any} */ (as);
  const [failed, setFailed] = useState(0);
  const still = article.trailer?.thumbnail;
  const src = [article.image_url, still].filter(Boolean)[failed];
  const common = /** @type {any} */ ({ decoding: 'async', referrerPolicy: 'no-referrer', loading: eager ? undefined : 'lazy' });
  const gaps = picture.tall || Math.abs(picture.ratio - frame) > 0.1;
  return (
    <Tag className={`news-pic ${className}`} style={{ '--ratio': picture.ratio.toFixed(3) }} {...rest}>
      {src ? (
        <>
          {gaps && <img {...common} src={src} alt="" aria-hidden="true" className="news-pic-fill" />}
          <img {...common} src={src} alt="" className="news-pic-img" onLoad={failed ? undefined : picture.onLoad} onError={() => setFailed((n) => n + 1)} />
        </>
      ) : <span className="absolute inset-0 grid place-items-center"><Newspaper size={30} className="text-muted-foreground/50" /></span>}
    </Tag>
  );
}
