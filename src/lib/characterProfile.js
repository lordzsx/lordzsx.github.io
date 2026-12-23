/** Character facts are stored inside MAL's prose bio; parse them once so the
 *  characters UI can show real data instead of only a long paragraph. */
const clean = (value) => String(value || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/\[[^\]]*\]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const firstMatch = (text, labels) => {
  for (const label of labels) {
    const match = text.match(new RegExp(`${label}\\s*[:：]\\s*([^;\\n]+)`, 'i'));
    if (match?.[1]) {
      const value = clean(match[1]).replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (value && !/^(unknown|none|n\/a|-)$/i.test(value)) return value;
    }
  }
  return '';
};

export function parseCharacterStats(about) {
  const text = clean(about);
  if (!text) return {};
  const height = firstMatch(text, ['height', 'الطول']);
  const weight = firstMatch(text, ['weight', 'الوزن']);
  const age = firstMatch(text, ['age', 'العمر']);
  const birthday = firstMatch(text, ['birthday', 'date of birth', 'birth date', 'عيد الميلاد']);
  const bloodType = firstMatch(text, ['blood type', 'bloodtype', 'فصيلة الدم']);
  const affiliation = firstMatch(text, ['affiliations?', 'affiliation', 'الانتماء', 'الانتماءات']);
  const occupation = firstMatch(text, ['occupation', 'occupations', 'المهنة', 'الوظيفة']);
  const rank = firstMatch(text, ['rank', 'الرتبة']);
  return { age, height, weight, birthday, bloodType, affiliation, occupation, rank };
}

export function mergeCharacterData(animeChar, malChar) {
  const a = animeChar || null;
  const m = malChar || null;
  if (!a && !m) return null;
  const about = m?.about || a?.about || '';
  return {
    ...(m || {}),
    ...(a || {}),
    name: m?.name || a?.name || '',
    name_kanji: m?.name_kanji || a?.name_kanji || '',
    nicknames: [...new Set([...(a?.nicknames || []), ...(m?.nicknames || [])].filter(Boolean))],
    images: a?.images || m?.images || {},
    about,
    favorites: Math.max(Number(a?.favorites) || 0, Number(m?.favorites) || 0),
    age: a?.age || m?.age || '',
    gender: a?.gender || m?.gender || '',
    bloodType: a?.bloodType || m?.bloodType || parseCharacterStats(about).bloodType,
    birthday: a?.birthday || m?.birthday || parseCharacterStats(about).birthday,
    anime: m?.anime || a?.anime || [],
    manga: m?.manga || a?.manga || [],
    voices: m?.voices || a?.voices || [],
    stats: parseCharacterStats(about),
  };
}

export function favoriteCount(...values) {
  return Math.max(0, ...values.map((value) => Number(value) || 0));
}
