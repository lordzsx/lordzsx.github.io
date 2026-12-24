// ═══════════════════════════════════════════════════════════
//  قواعد المحتوى — هذا هو الملف الوحيد الذي تعدّله
//  (عدّل القوائم فقط، واترك باقي الملفات كما هي)
// ═══════════════════════════════════════════════════════════

// 1) أرقام التصنيفات المحجوبة (MyAnimeList)
//    لحجب تصنيف: أضف رقمه. لإظهاره: احذف رقمه.
export const BLOCKED_GENRE_IDS = [
  12, // Hentai
  49, // Erotica
  28, // Boys Love
  26, // Girls Love
];

// كلمات تُحجب إذا ظهرت في اسم التصنيف أو عنوان العمل
export const BLOCKED_KEYWORDS = [
  'hentai', 'erotica', 'xxx', 'porn', 'pornographic', 'nude', 'explicit',
  'r18', 'r-18', 'r18+', 'r-18+', '+18', '18+', 'adult content', 'adult video',
  'boys love', 'girls love', "boys' love", "girls' love", 'shounen ai', 'shoujo ai',
  'هنتاي', 'إيروتيكا', 'ايروتيكا', 'إباحي', 'اباحي', 'للبالغين', 'بالغين',
];

// تقييمات عمرية محجوبة
export const BLOCKED_RATINGS = ['Rx - Hentai', 'Rx'];

// 2) بريد لا يُطبَّق عليه أي حجب
export const WHITELIST_EMAIL = 'kh.m.ezzi2023@gmail.com';

// 5) محجوب دائماً، حتى عن الحساب المستثنى أعلاه
export const ALWAYS_BLOCKED_GENRE_IDS = [28, 26]; // Boys Love + Girls Love

// 6) تصنيفات تظهر للحساب المستثنى فقط (فارغة حالياً)
export const WHITELIST_VISIBLE_GENRE_IDS = [12, 49]; // Erotica + Hentai for the whitelisted account only
