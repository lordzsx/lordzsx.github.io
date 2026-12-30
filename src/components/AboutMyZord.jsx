import { Link } from 'react-router-dom';

const TEXT = {
  ar: {
    title: 'ما هو My Zord (ماي زورد)؟',
    intro: 'My Zord (ماي زورد) موقع وتطبيق عربي لمتابعة الأنمي والمانجا والمانهوا والمانها. يجمع ما تشاهده وتقرأه في مكتبة واحدة، ويذكّرك أين توقفت، ويعرض لك الجديد وأخباره بالعربية.',
    featuresTitle: 'مزايا المتابعة',
    features: [
      ['مكتبة شخصية', 'حالة لكل عمل (أشاهد الآن، مكتمل، لاحقاً، معلّق، متروك) مع التقدّم والتقييم والملاحظات والمفضلة.'],
      ['جدول ومواسم', 'مواعيد الحلقات لكل يوم بتوقيت السعودية، وقوائم أنمي كل موسم وسنة.'],
      ['أحدث الإصدارات', 'الحلقات والفصول الجديدة في قائمة واحدة، مع إشعارات لما تتابعه.'],
      ['استكشاف وبحث', 'بحث بالعربية أو الإنجليزية يتحمّل الأخطاء الإملائية، وفلاتر للتصنيف والحالة والترتيب.'],
    ],
    newsTitle: 'قسم الأخبار',
    news: 'أخبار الأنمي والمانجا والأفلام والألعاب ملخّصة بالعربية، تُحدَّث تلقائياً على مدار اليوم، ومع كل خبر رابط مصدره الأصلي.',
    home: 'الصفحة الرئيسية',
    toNews: 'اقرأ الأخبار',
  },
  en: {
    title: 'What is My Zord?',
    intro: 'My Zord is an Arabic-first site and app for tracking anime, manga, manhwa and manhua. It keeps everything you watch and read in one library, remembers where you stopped, and shows what is new along with the news.',
    featuresTitle: 'Tracking features',
    features: [
      ['Personal library', 'A status for each title (watching, completed, planned, on hold, dropped) with progress, rating, notes and favorites.'],
      ['Schedule and seasons', 'Episode times for each day in Saudi Arabia time, and anime lists for every season and year.'],
      ['Latest releases', 'New episodes and chapters in one list, with notifications for what you follow.'],
      ['Discover and search', 'Search in Arabic or English that forgives typos, with genre, status and sorting filters.'],
    ],
    newsTitle: 'News section',
    news: 'Anime, manga, movie and game news summarised in Arabic and English, updated automatically through the day, each with a link to its original source.',
    home: 'Home page',
    toNews: 'Read the news',
  },
};

/** What My Zord is, in one language, with links back to the main pages. */
export default function AboutMyZord({ lang }) {
  const c = TEXT[lang] || TEXT.ar;
  const link = 'rounded-full border border-border/50 bg-muted/20 px-4 py-2 text-xs font-bold text-foreground hover:border-primary/40';
  return (
    <section lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'} className="mt-3 rounded-2xl border border-border/40 bg-card p-5">
      <h2 className="text-base font-black text-foreground">{c.title}</h2>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">{c.intro}</p>
      <h3 className="mt-5 text-sm font-black text-foreground">{c.featuresTitle}</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {c.features.map(([name, text]) => (
          <li key={name} className="rounded-xl border border-border/30 bg-muted/15 p-3">
            <p className="text-xs font-black text-foreground">{name}</p>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
      <h3 className="mt-5 text-sm font-black text-foreground">{c.newsTitle}</h3>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">{c.news}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/" className={link}>{c.home}</Link>
        <Link to="/news" className={link}>{c.toNews}</Link>
      </div>
    </section>
  );
}
