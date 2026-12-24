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
    body: `حلقات ${name} بتوقيت مكة. أي حلقة تنتظرها اليوم؟`, facts: rows.map((r) => `${r.title}: الحلقة ${r.episode} الساعة ${r.time}`),
    clip: { type: 'today', title: `حلقات ${name}`, line: `${day.d} ${MONTHS_AR[day.m - 1]}، بتوقيت مكة`, rows },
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
      clip: { type: 'countdown', days, unit: days === 1 ? 'يوم واحد' : days <= 10 ? 'أيام' : 'يوماً', title: titleOf(m), date: `${dateAr(m.startDate)} في اليابان`, image: cover(m) },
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
      body: `مرّت ${count(n, YEARS)} على انطلاق ${kind} ${titleOf(m)}. متى عرفته أول مرة؟`, facts: [`${kind} ${titleOf(m)} انطلق في ${dateAr(m.startDate)} ${m.startDate.year}`, `مرّت ${count(n, YEARS)}`],
      clip: { type: 'birthday', from: m.startDate.year, to: day.y, years: count(n, YEARS), kind, title: titleOf(m), date: `${dateAr(m.startDate)} ${m.startDate.year}`, image: cover(m) },
    }];
  }
  return [];
}

export async function gem(ask, day, roll) {
  const gems = (await fetchList(ask, 'type:ANIME, status:FINISHED, format_in:[TV,MOVIE], averageScore_greater:77, popularity_greater:8000, popularity_lesser:45000, countryOfOrigin:JP, sort:SCORE_DESC')).filter((m) => !isSequel(m) && m.episodes);
  const m = pick(gems, roll);
  if (!m) return [];
  const length = m.format === 'MOVIE' ? 'فيلم واحد' : count(m.episodes, EPISODES);
  return [{
    slug: `gem-${m.id}`, member: 'dhikra', kind: 'reel', tags: ['جواهر_مخفية'], work: workOf(m),
    body: `جوهرة قليل من يعرفها: ${titleOf(m)}. هل شاهدته؟`, facts: [`${titleOf(m)}، ${length}، من عام ${m.startDate.year}`, `التصنيف: ${genresOf(m).join('، ')}`, `تقييمه على AniList ${m.averageScore}%`],
    clip: { type: 'gem', title: titleOf(m), image: cover(m), rows: [['الطول', length], ['السنة', String(m.startDate.year)], ['التصنيف', genresOf(m).slice(0, 2).join('، ') || 'أنمي'], ['التقييم', `${m.averageScore}%`]] },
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
    clip: { type: 'top', title: `أعلى 5 في ${GENRES[genre]}`, line: 'حسب تقييم مستخدمي AniList', items: list.map((m, i) => ({ rank: i + 1, title: titleOf(m), score: m.averageScore, image: cover(m) })).reverse() },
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
    clip: { type: 'quiz', clues, title: titleOf(m), image: cover(m) },
  }];
}

export async function versus(ask, day, roll) {
  const list = await famous(ask, 1 + Math.floor(roll() * 3));
  const a = pick(list, roll);
  const b = a && pick(list.filter((m) => m.id !== a.id && m.genres[0] === a.genres[0] && Math.abs(m.averageScore - a.averageScore) <= 6), roll);
  if (!b) return [];
  return [{
    slug: `versus-${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`, member: 'sadara', kind: 'reel', tags: ['مواجهة'], talk: true,
    body: `${titleOf(a)} أم ${titleOf(b)}؟ اختر واحداً واكتب السبب.`, facts: [a, b].map((m) => `${titleOf(m)}: ${genresOf(m).join('، ')}، ${m.startDate.year}، ${count(m.episodes, EPISODES)}`),
    clip: { type: 'versus', sides: [a, b].map((m) => ({ title: titleOf(m), image: cover(m), line: `${m.startDate.year}، ${count(m.episodes, EPISODES)}` })) },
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
    clip: { type: 'news', category: a.category, title: a.headline, text: firstSentence(a.summary), source: a.source_name, image: /^https:\/\/s4\.anilist\.co\//.test(a.image_url || '') ? a.image_url : null },
  }));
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
  morning: { reels: 2, posts: 1, order: [today, countdown, birthday, gem], talk: [question] },
  afternoon: { reels: 2, posts: 1, order: ['news', quiz, versus], talk: [season] },
  evening: { reels: 2, posts: 1, order: ['news', 'turn', quiz], talk: [question] },
};
export const slotOf = (now) => { const h = new Date(now + RIYADH).getUTCHours(); return h < 13 ? 'morning' : h < 19 ? 'afternoon' : 'evening'; };

export async function buildPlan({ ask, articles = [], now = Date.now(), slot = slotOf(now), seen = async () => [], warn = console.warn }) {
  const day = riyadhDay(now);
  const roll = dice(`${day.key}-${slot}`);
  const turn = [topFive, versus, gem][Math.floor(day.start / DAY) % 3];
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
