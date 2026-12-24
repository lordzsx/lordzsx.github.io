/**
 * What the AI accounts publish, decided without any AI: the facts come from
 * AniList and from the site's own news file, and a clip only shows those facts.
 * A language model later rewrites the captions (see supabase/functions/crew);
 * when it is not available, the caption written here goes out as it is.
 *
 * An idea: { slug, member, kind: 'reel'|'post', body, tags, work?, clip?, facts, talk? }
 *   slug   goes out once, ever
 *   clip   what clips.mjs draws
 *   facts  the only things the model may say
 *   talk   true when another AI account may answer first
 */
import { DAYS_AR, LIST, fuzzy, isSequel, pathOf, riyadhDay, titleOf, usable } from '../whatsapp/specials.js';
import { BLOCKED_KEYWORDS } from '../../src/lib/contentRules.js';

const DAY = 24 * 60 * 60 * 1000;
const RIYADH = 3 * 60 * 60 * 1000;
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const GENRES = {
  Action: 'الأكشن', Adventure: 'المغامرات', Comedy: 'الكوميديا', Drama: 'الدراما', Fantasy: 'الفانتازيا', Mystery: 'الغموض',
  Psychological: 'النفسي', Romance: 'الرومانسية', 'Sci-Fi': 'الخيال العلمي', 'Slice of Life': 'شريحة من الحياة', Sports: 'الرياضة', Supernatural: 'الخوارق', Thriller: 'الإثارة', Horror: 'الرعب', Music: 'الموسيقى', Mecha: 'الميكا', 'Mahou Shoujo': 'الفتيات الساحرات',
};
const LISTED = ['Action', 'Sports', 'Mystery', 'Fantasy', 'Comedy', 'Sci-Fi', 'Drama', 'Adventure', 'Slice of Life', 'Supernatural', 'Psychological'];

/** Small seeded random: the same day always gives the same plan. */
export function dice(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const pick = (list, roll) => list[Math.floor(roll() * list.length)];
export const hash = (text) => Math.floor(dice(text)() * 4294967296).toString(36);
/** Arabic counting: 1 حلقة، حلقتان، 3 حلقات، 11 حلقة. */
export function count(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  const last = n % 100;
  return `${n} ${last >= 3 && last <= 10 ? few : many}`;
}
const EPISODES = ['حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة'];
const YEARS = ['سنة', 'سنتان', 'سنوات', 'سنة'];
const dateAr = (d) => `${d.day ? `${d.day} ` : ''}${MONTHS_AR[d.month - 1]}`;
const cover = (m) => m.coverImage.extraLarge;
const workOf = (m) => (m.idMal ? { type: m.type === 'ANIME' ? 'anime' : 'manga', id: String(m.idMal), title: titleOf(m), cover: cover(m) } : null);
const genresOf = (m) => m.genres.map((g) => GENRES[g]).filter(Boolean);
const fetchList = async (ask, args, page = 1) => ((await ask(LIST(args), { page }))?.Page?.media || []).filter((m) => usable(m) && pathOf(m) !== '/');
const famous = (ask, page) => fetchList(ask, 'type:ANIME, format:TV, countryOfOrigin:JP, popularity_greater:90000, sort:POPULARITY_DESC', page).then((l) => l.filter((m) => !isSequel(m) && m.episodes));

export async function today(ask, day) {
  const from = day.start / 1000;
  const q = `query($page:Int){ Page(page:$page, perPage:50){ pageInfo{ hasNextPage } airingSchedules(airingAt_greater:${from - 1}, airingAt_lesser:${from + 86400}, sort:TIME){ episode airingAt media{ id idMal type isAdult popularity genres tags{ name rank } title{ romaji english } coverImage{ extraLarge } } } } }`;
  const all = [];
  for (let page = 1; page <= 4; page += 1) {
    const data = (await ask(q, { page }))?.Page;
    all.push(...(data?.airingSchedules || []));
    if (!data?.pageInfo?.hasNextPage) break;
  }
  const seen = new Set();
  const top = all.filter((a) => a.media && !a.media.isAdult && usable(a.media) && a.media.popularity > 1500 && !seen.has(a.media.id) && seen.add(a.media.id))
    .sort((a, b) => b.media.popularity - a.media.popularity).slice(0, 6).sort((a, b) => a.airingAt - b.airingAt);
  if (top.length < 3) return [];
  const rows = top.map((a) => ({ time: new Date(a.airingAt * 1000 + RIYADH).toISOString().slice(11, 16), title: titleOf(a.media), episode: a.episode, image: cover(a.media) }));
  const name = DAYS_AR[day.week];
  return [{
    slug: `today-${day.key}`, member: 'mawid', kind: 'reel', tags: ['حلقات_اليوم'],
    body: `ليلة ${name} فيها حلقات قوية 🔥 أي وحدة تنتظرها؟`, facts: rows.map((r) => `${r.title}: الحلقة ${r.episode} الساعة ${r.time}`),
    clip: { mood: 'calm', ask: 'أي حلقة تنتظرها الليلة؟', shots: [
      { image: rows[0].image, top: `حلقات ${name} اللي ما تنفوّت`, text: `${rows.length} حلقات جديدة`, sub: 'بتوقيت مكة', dur: 2.2 },
      ...rows.map((r) => ({ image: r.image, text: r.title, sub: `الحلقة ${r.episode} الساعة ${r.time}`, dur: 1.7 })),
    ] },
  }];
}

export async function countdown(ask, day) {
  for (const days of [1, 3, 7]) {
    const [m] = await fetchList(ask, `type:ANIME, status:NOT_YET_RELEASED, startDate:${fuzzy(day.start + days * DAY)}, popularity_greater:20000, sort:POPULARITY_DESC`);
    if (!m) continue;
    const left = days === 1 ? 'غداً' : `بعد ${count(days, ['يوم', 'يومين', 'أيام', 'يوماً'])}`;
    return [{
      slug: `soon-${m.id}-${days}`, member: 'mawid', kind: 'reel', tags: ['قريباً'], work: workOf(m),
      body: `${left} يبدأ ${titleOf(m)}. هل هو على قائمتك؟`, facts: [`${titleOf(m)} يبدأ عرضه في اليابان يوم ${dateAr(m.startDate)}`, `التصنيف: ${genresOf(m).join('، ')}`],
      clip: { mood: 'build', ask: 'متحمس له؟ اكتب رأيك', shots: [
        { image: cover(m), top: 'العد التنازلي بدأ', big: String(days), text: days === 1 ? 'باقي يوم واحد' : `باقي ${count(days, ['يوم', 'يومان', 'أيام', 'يوماً'])}`, dur: 3.2 },
        { image: cover(m), text: titleOf(m), sub: `${dateAr(m.startDate)} في اليابان`, dur: 3 },
        { image: cover(m), top: 'وش تنتظر منه؟', text: genresOf(m).slice(0, 2).join(' و ') || 'أنمي جديد', dur: 2.4 },
      ] },
    }];
  }
  return [];
}

export async function birthday(ask, day) {
  const parts = [30, 25, 20, 15, 10, 5].flatMap((n) => ['ANIME', 'MANGA'].map((type) => ({ n, type })));
  for (const { n, type } of parts) {
    const [m] = (await fetchList(ask, `type:${type}, startDate:${(day.y - n) * 10000 + day.m * 100 + day.d}, popularity_greater:60000, sort:POPULARITY_DESC`)).filter((x) => !isSequel(x));
    if (!m) continue;
    const kind = type === 'MANGA' ? 'مانجا' : m.format === 'MOVIE' ? 'فيلم' : 'أنمي';
    return [{
      slug: `birthday-${m.id}-${n}`, member: 'dhikra', kind: 'reel', tags: ['في_مثل_هذا_اليوم'], work: workOf(m),
      body: `${titleOf(m)} صار عمره ${count(n, YEARS)} 😳 متى عرفته أول مرة؟`, facts: [`${kind} ${titleOf(m)} انطلق في ${dateAr(m.startDate)} ${m.startDate.year}`, `مرّت ${count(n, YEARS)}`],
      clip: { mood: 'warm', ask: 'متى عرفته أول مرة؟', shots: [
        { image: cover(m), top: 'تحس إنك كبرت؟', text: `${kind} ${titleOf(m)}`, dur: 2.8 },
        { image: cover(m), big: String(n), text: `صار عمره ${count(n, YEARS)}`, sub: `${dateAr(m.startDate)} ${m.startDate.year}`, dur: 3.6 },
      ] },
    }];
  }
  return [];
}

export async function gem(ask, day, roll) {
  const gems = (await fetchList(ask, 'type:ANIME, status:FINISHED, format:TV, averageScore_greater:77, popularity_greater:8000, popularity_lesser:45000, countryOfOrigin:JP, sort:SCORE_DESC')).filter((m) => !isSequel(m) && m.episodes);
  const m = pick(gems, roll);
  if (!m) return [];
  const length = count(m.episodes, EPISODES);
  return [{
    slug: `gem-${m.id}`, member: 'dhikra', kind: 'reel', tags: ['جواهر_مخفية'], work: workOf(m),
    body: `ليش ما أحد يتكلم عن ${titleOf(m)}؟ 👀 مين يعرفه؟`, facts: [`${titleOf(m)}، ${length}، من عام ${m.startDate.year}`, `التصنيف: ${genresOf(m).join('، ')}`, `تقييمه على AniList ${m.averageScore}%`],
    clip: { mood: 'warm', ask: 'تعرفه؟ احفظه لليلة فاضية', shots: [
      { image: cover(m), top: 'ليش ما أحد يتكلم عن هذا؟', text: titleOf(m), dur: 2.8 },
      { image: cover(m), big: `${m.averageScore}%`, text: 'تقييمه على AniList', dur: 2.4 },
      { image: cover(m), text: `${length} فقط`, sub: `من عام ${m.startDate.year}`, dur: 2.2 },
      { image: cover(m), text: genresOf(m).slice(0, 2).join(' و ') || 'أنمي', sub: 'إذا هذا ذوقك فهو لك', dur: 2.4 },
    ] },
  }];
}

export async function topFive(ask, day, roll) {
  const genre = pick(LISTED, roll);
  const list = (await fetchList(ask, `type:ANIME, format:TV, genre:"${genre}", popularity_greater:40000, sort:SCORE_DESC`)).filter((m) => !isSequel(m) && m.averageScore).slice(0, 5);
  if (list.length < 5) return [];
  const month = `${day.y}-${day.m}`;
  return [{
    slug: `top-${genre.toLowerCase().replace(/\W/g, '')}-${month}`, member: 'sadara', kind: 'reel', tags: ['أفضل_الأنميات'],
    body: `أعلى 5 أنميات في تصنيف ${GENRES[genre]} حسب تقييم AniList. من تضع أولاً؟`, facts: list.map((m, i) => `${i + 1}. ${titleOf(m)} (${m.averageScore}%)`),
    clip: { mood: 'drive', ask: 'ترتيبك أنت؟ اكتبه', shots: [
      { image: cover(list[0]), top: `أقوى 5 في ${GENRES[genre]}`, text: 'الأول بيخليك تتناقش', sub: 'حسب تقييم AniList', dur: 2.2 },
      ...list.map((m, i) => ({ image: cover(m), big: `#${i + 1}`, text: titleOf(m), sub: `التقييم ${m.averageScore}%`, dur: i ? 2 : 2.8 })).reverse(),
    ] },
  }];
}

export async function quiz(ask, day, roll) {
  const list = await famous(ask, 1 + Math.floor(roll() * 4));
  const m = pick(list, roll);
  if (!m) return [];
  const clues = [
    `بدأ عرضه عام ${m.startDate.year}`,
    genresOf(m).length ? `تصنيفه ${genresOf(m).slice(0, 2).join(' و')}` : '',
    `عدد حلقاته ${m.episodes}`,
    `اسمه يبدأ بحرف ${titleOf(m).replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase()}`,
  ].filter(Boolean).slice(-3);
  return [{
    // The answer stays out of the caption and of what the model is told.
    slug: `quiz-${m.id}`, member: 'laghz', kind: 'reel', tags: ['خمن_الأنمي'],
    body: 'كم ثانية احتجت لتعرف الأنمي؟ اكتبها في التعليقات بدون ذكر الاسم.', facts: ['مقطع تخمين: غلاف مشوش يتضح تدريجياً مع ثلاثة تلميحات، والجواب في آخر المقطع', ...clues],
    clip: { mood: 'ticks', ask: 'عرفته قبل ما ينكشف؟', shots: [{ mosaic: cover(m), top: 'تقدر تعرف الأنمي؟', lines: clues, answer: titleOf(m), dur: 10.5 }] },
  }];
}

export async function versus(ask, day, roll) {
  const list = await famous(ask, 1 + Math.floor(roll() * 3));
  const left = [...list];
  const pairs = [];
  while (left.length > 1 && pairs.length < 4) {
    const a = left.splice(Math.floor(roll() * left.length), 1)[0];
    const i = left.findIndex((m) => m.genres[0] === a.genres[0]);
    if (i >= 0) pairs.push([a, left.splice(i, 1)[0]]);
  }
  if (pairs.length < 3) return [];
  return [{
    slug: `pick-${pairs.flat().map((m) => m.id).slice(0, 4).join('-')}`, member: 'sadara', kind: 'reel', tags: ['اختر_واحد'], talk: true,
    body: 'اختر من كل جولة واحداً واكتب اختياراتك. أي جولة كانت الأصعب؟', facts: pairs.map((p, i) => `الجولة ${i + 1}: ${titleOf(p[0])} أو ${titleOf(p[1])}`),
    clip: { mood: 'drive', ask: 'كم جولة صعّبت عليك؟', shots: pairs.map((p, i) => ({ images: p.map(cover), names: p.map(titleOf), top: i ? `الجولة ${i + 1}` : 'اختر واحد بس', dur: 3.2 })) },
  }];
}

/** "You finished X, now what?": AniList's own recommendations for a famous work. */
export async function recs(ask, day, roll) {
  const m = pick(await famous(ask, 1 + Math.floor(roll() * 3)), roll);
  if (!m) return [];
  const q = `query($id:Int){ Media(id:$id){ recommendations(sort:RATING_DESC, perPage:8){ nodes{ mediaRecommendation{ id idMal type format isAdult popularity averageScore episodes genres tags{ name rank } title{ romaji english } coverImage{ extraLarge } } } } } }`;
  const found = ((await ask(q, { id: m.id }))?.Media?.recommendations?.nodes || []).map((n) => n.mediaRecommendation)
    .filter((x) => x && x.type === 'ANIME' && !x.isAdult && usable(x) && x.episodes).slice(0, 3);
  if (found.length < 3) return [];
  const line = (x) => `${genresOf(x).slice(0, 2).join(' و ') || 'أنمي'}، ${count(x.episodes, EPISODES)}`;
  return [{
    slug: `recs-${m.id}`, member: 'dhikra', kind: 'reel', tags: ['اقتراحات'], work: workOf(m),
    body: `خلصت ${titleOf(m)} وما تدري وش تتابع؟ هذي ثلاثة اقتراحات. أي واحد بتبدأ فيه؟`, facts: found.map((x) => `${titleOf(x)}: ${line(x)}`),
    clip: { mood: 'calm', ask: 'احفظ المقطع وقول لنا بأيش تبدأ', shots: [
      { image: cover(m), top: 'خلصت هذا؟', text: 'تابع بعده هذي', sub: titleOf(m), dur: 2.6 },
      ...found.map((x, i) => ({ image: cover(x), big: String(i + 1), text: titleOf(x), sub: line(x), dur: 2.8 })),
    ] },
  }];
}

/**
 * A fast edit of one famous work, cut on the beat from AniList's own art: the
 * cover, the wide banner and the main characters. No episode footage.
 */
const BEAT = 60 / 130;
const CUTS = [ // beats, look, [across %, down %, zoom], extras
  [4, 'ink', [50, 30, 1], {}], [2, 'ink', [50, 24, 2.1], { shake: true }], [2, 'ink', [30, 60, 1.6], { wipe: true }],
  [1, 'ink', [62, 34, 2.6], {}], [1, 'ink', [40, 34, 2.6], {}], [2, 'ink', [50, 50, 1.2], { shake: true }],
  [2, 'red', [50, 26, 2.3], { shake: true }], [2, 'red', [50, 40, 1.3], {}], [2, 'color', [50, 20, 1.15], { wipe: true, hot: true }],
  [1, 'color', [30, 40, 1.7], { hot: true }], [1, 'color', [70, 40, 1.7], { hot: true }], [1, 'ink', [50, 30, 2], { shake: true }],
  [1, 'red', [50, 30, 2], {}], [4, 'color', [50, 30, 1], { wipe: true, hot: true }],
];
const HOOKS = [
  (t) => [`لو ما تابعت ${t} للحين`, 'وش تنتظر بالضبط؟ 👀'], (t) => [`${t} ما ينشرح`, 'لازم تعيشه 🔥'],
  (t) => [`أقوى لحظة في ${t}؟`, 'اكتبها بدون حرق 🤐'], (t) => [`مين مجنون ${t} هنا؟`, 'أثبت وجودك 😤'],
];
export async function edit(ask, day, roll) {
  const m = pick(await famous(ask, 1 + Math.floor(roll() * 3)), roll);
  if (!m) return [];
  const q = 'query($id:Int){ Media(id:$id){ bannerImage characters(sort:[ROLE,RELEVANCE], perPage:4){ nodes{ name{ full } image{ large } } } } }';
  const more = (await ask(q, { id: m.id }))?.Media;
  const cast = (more?.characters?.nodes || []).filter((c) => c?.image?.large && !c.image.large.includes('default'));
  if (cast.length < 2) return [];
  const title = titleOf(m).split(/:| Season /)[0].trim();
  const hook = pick(HOOKS, roll)(title);
  const art = [cover(m), cast[0].image.large, more.bannerImage || cover(m), cast[1].image.large];
  const shots = CUTS.map(([beats, look, crop, extra], i) => {
    // The drop belongs to the characters, one name each.
    const who = i >= 6 && i < 13 ? cast[Math.floor((i - 6) / 2) % cast.length] : null;
    return { ...extra, look, crop, dur: Number((beats * BEAT).toFixed(3)), hook, image: who ? who.image.large : art[i % art.length], key: who ? who.name.full : title, rest: who ? '🔥' : i === CUTS.length - 1 ? 'أسطورة' : 'غير' };
  });
  return [{
    slug: `edit-${m.id}`, member: 'sadara', kind: 'reel', tags: ['ايدت_انمي'], work: workOf(m),
    body: `${title} 🔥 ${hook[1]}`, facts: [`مونتاج سريع عن ${titleOf(m)}`, `من شخصياته: ${cast.slice(0, 3).map((c) => c.name.full).join('، ')}`],
    clip: { mood: 'phonk', ask: 'مين شخصيتك المفضلة؟', shots },
  }];
}

const HIDDEN = [...BLOCKED_KEYWORDS, 'ecchi', 'إيتشي', 'ايتشي', 'رواية', 'روايات', 'novel'];
export function news(articles, now) {
  return articles.filter((a) => {
    const text = `${a.headline} ${a.summary} ${a.headline_en || ''} ${a.summary_en || ''}`.toLowerCase();
    return ['أنمي', 'مانغا', 'أفلام'].includes(a.category) && now - Date.parse(a.published_at) < 30 * 60 * 60 * 1000 && a.headline.length <= 120 && !HIDDEN.some((w) => text.includes(w));
  }).map((a) => ({
    slug: `news-${hash(a.source_url || a.headline)}`, member: 'nabd', kind: 'reel', tags: ['أخبار_الأنمي'],
    body: a.headline, facts: [a.headline, a.summary],
    // Only covers are shown. A news site's own photo stays with that site.
    clip: { mood: 'drive', ask: 'وش رأيك بالخبر؟', shots: newsShots(a) },
  }));
}
function newsShots(a) {
  const image = /^https:\/\/s4\.anilist\.co\//.test(a.image_url || '') ? a.image_url : null;
  return [
    { image, top: image ? 'خبر يهمك' : undefined, text: a.headline, sub: image ? undefined : 'خبر يهمك', dur: 3.8 },
    { image, top: image ? 'التفاصيل' : undefined, text: firstSentence(a.summary), sub: `المصدر: ${a.source_name}`, dur: 4.4 },
  ];
}
export function firstSentence(text, max = 150) {
  const s = String(text || '').split(/(?<=[^\d][.؟!])\s/)[0].trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const comma = cut.lastIndexOf('،');
  return comma > 60 ? cut.slice(0, comma) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

const QUESTIONS = [
  'ما الأنمي الذي بدأته وأنت لا تتوقع شيئاً ثم صار من المفضلة؟', 'نهاية عمل ما زالت تضايقك حتى اليوم؟ بدون حرق، اكتب اسم العمل فقط.', 'لو تنصح شخصاً لم يشاهد أنمي في حياته بعمل واحد، ما هو؟',
  'ترجمة أم دبلجة؟ وما العمل الذي غيّر رأيك؟', 'أغنية بداية لا تتخطاها أبداً؟', 'شخصية ثانوية تستحق أنمي خاصاً بها؟', 'تتابع الحلقة أسبوعياً أم تنتظر اكتمال الموسم؟ ولماذا؟',
  'ما العمل الذي كانت المانجا فيه أفضل بكثير من الأنمي؟', 'أنمي قصير أنهيته في يوم واحد وتنصح به؟', 'لو أُعيد إنتاج أنمي قديم برسم اليوم، ماذا تختار؟', 'خصم كنت تتفق معه أكثر من البطل؟',
  'ما أول أنمي تتذكر أنك شاهدته؟', 'عمل يمدحه الجميع ولم يعجبك؟ اذكر السبب باحترام.', 'أفضل صداقة في الأنمي برأيك؟', 'ما التصنيف الذي تهرب منه دائماً، وأي عمل قد يغيّر رأيك؟',
  'لو تعيش أسبوعاً في عالم أنمي، أي عالم تختار؟', 'استوديو تثق بأي عمل يصدره؟', 'أفضل حلقة أولى شاهدتها؟', 'مانجا تنتظر إعلان أنمي لها منذ سنوات؟', 'هل تكمل العمل إذا لم يعجبك بعد ثلاث حلقات؟',
];
export async function question(ask, day, roll, now) {
  const slot = Math.floor(now / DAY) * 2 + (new Date(now + RIYADH).getUTCHours() < 16 ? 0 : 1);
  const body = QUESTIONS[slot % QUESTIONS.length];
  return [{ slug: `talk-${day.key}-${slot % 2}`, member: 'majlis', kind: 'post', tags: ['نقاش'], talk: true, body, fresh: true, facts: [`موضوع مقترح: ${body}`] }];
}
export async function season(ask, day, roll) {
  const list = await fetchList(ask, 'type:ANIME, status:RELEASING, format:TV, sort:TRENDING_DESC');
  const m = pick(list.slice(0, 12), roll);
  if (!m) return [];
  return [{
    slug: `season-${m.id}-${day.y}-${day.m}`, member: 'majlis', kind: 'post', tags: ['نقاش'], talk: true, work: workOf(m),
    body: `${titleOf(m)} من أكثر الأعمال المعروضة رواجاً الآن. كيف ترى الموسم حتى الآن؟ بدون حرق.`, facts: [`${titleOf(m)} يُعرض حالياً`, `التصنيف: ${genresOf(m).join('، ')}`],
  }];
}

/** Three runs a day, each with its own programme. Extra builders are spares. */
const PROGRAMME = {
  morning: { reels: 2, posts: 1, order: [edit, today, countdown, birthday, recs, gem], talk: [question] },
  afternoon: { reels: 2, posts: 1, order: [edit, recs, quiz, versus, 'news'], talk: [season] },
  evening: { reels: 2, posts: 1, order: [edit, 'turn', 'news', quiz], talk: [question] },
};
export const slotOf = (now) => { const h = new Date(now + RIYADH).getUTCHours(); return h < 13 ? 'morning' : h < 19 ? 'afternoon' : 'evening'; };

export async function buildPlan({ ask, articles = [], now = Date.now(), slot = slotOf(now), seen = async () => [], warn = console.warn }) {
  const day = riyadhDay(now);
  const roll = dice(`${day.key}-${slot}`);
  const turn = [topFive, versus, recs][Math.floor(day.start / DAY) % 3];
  const { reels, posts, order, talk } = PROGRAMME[slot];
  const ideas = [];
  const run = async (list, kind, wanted) => {
    let got = 0;
    for (const step of list) {
      if (got >= wanted) break;
      const build = step === 'turn' ? turn : step;
      // A picked work may have been used before: roll again a few times.
      for (let i = 0; i < 4; i += 1) {
        try {
          const found = build === 'news' ? news(articles, now) : await build(ask, day, roll, now);
          const used = found.length ? await seen(found.map((x) => x.slug)) : [];
          const idea = found.find((x) => !used.includes(x.slug) && !ideas.some((y) => y.slug === x.slug));
          if (idea) { ideas.push(idea); got += 1; break; }
          if (!found.length || build === 'news') break;
        } catch (e) { warn(`${build.name || build}: ${e.message}`); break; }
      }
    }
    if (kind === 'post' && !got) warn('no discussion today');
  };
  await run(order, 'reel', reels);
  await run(talk, 'post', posts);
  return ideas.map((x) => ({ ...x, seed: `${x.slug}` }));
}
