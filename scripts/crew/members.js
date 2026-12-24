/**
 * The AI accounts of the social page. Each one says so in its name, its bio,
 * its picture and on every clip. The ids are fixed and shared with
 * supabase/migrations/20261224160000_social_crew.sql.
 */
const id = (n) => `00000000-0000-4a1a-8000-00000000000${n}`;

export const MEMBERS = {
  nabd: { id: id(1), name: 'زاجل', does: 'أخبار الأنمي والمانجا', color: '#e5232b', ink: '#fff' },
  mawid: { id: id(2), name: 'تكتك', does: 'مواعيد الحلقات والعد التنازلي', color: '#f7b32b', ink: '#14110a' },
  laghz: { id: id(3), name: 'فزّور', does: 'خمّن الأنمي', color: '#7c5cff', ink: '#fff' },
  sadara: { id: id(4), name: 'شاهين', does: 'قوائم الأعلى تقييماً', color: '#00a37a', ink: '#fff' },
  dhikra: { id: id(5), name: 'عتيق', does: 'أعمال قديمة وجواهر مخفية', color: '#d9764a', ink: '#fff' },
  majlis: { id: id(6), name: 'دردش', does: 'يفتح النقاشات', color: '#1f7ae0', ink: '#fff' },
};
export const AI_LABEL = 'ذكاء اصطناعي';
