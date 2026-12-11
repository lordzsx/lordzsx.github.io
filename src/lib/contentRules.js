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

// 2) كلمات تُحجب إذا ظهرت في اسم التصنيف أو عنوان العمل
export const BLOCKED_KEYWORDS = [
  'hentai', 'erotica', 'xxx', 'porn', 'nude', 'explicit',
  'r18', 'r-18', '+18', '18+',
];

// 3) تقييمات عمرية محجوبة
export const BLOCKED_RATINGS = ['Rx - Hentai', 'Rx'];

// 4) بريد لا يُطبَّق عليه أي حجب
export const WHITELIST_EMAIL = 'kh.m.ezzi2023@gmail.com';
