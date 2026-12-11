// ═══════════════════════════════════════════════════════════
//  قواعد المحتوى — هذا هو الملف الوحيد الذي تعدّله
//  (عدّل القوائم فقط، واترك باقي الملفات كما هي)
// ═══════════════════════════════════════════════════════════

// 1) أرقام التصنيفات المحجوبة (MyAnimeList)
//    لحجب تصنيف: أضف رقمه. لإظهاره: احذف رقمه.
export const BLOCKED_GENRE_IDS = [
  28, // Boys Love
];

// 2) بريد لا يُطبَّق عليه أي حجب
export const WHITELIST_EMAIL = 'kh.m.ezzi2023@gmail.com';

// 5) محجوب دائماً، حتى عن الحساب المستثنى أعلاه
export const ALWAYS_BLOCKED_GENRE_IDS = [28]; // Boys Love

// 6) تصنيفات تظهر للحساب المستثنى فقط (في الفلتر والبطاقات والأحدث والمواسم)، وتبقى محجوبة عن غيره
export const WHITELIST_VISIBLE_GENRE_IDS = [26]; // Girls Love
export const WHITELIST_VISIBLE_GENRE_IDS = [49]; // Erotica
export const WHITELIST_VISIBLE_GENRE_IDS = [12]; // Hentai
