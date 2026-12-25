/**
 * Browser side of Orion (supabase/functions/orion): the manager's chat with the
 * agent that edits the site. Every message becomes a GitHub issue, so the
 * server checks the caller's rank again — hiding the panel here is only a
 * courtesy.
 */
import { supabase } from '@/api/base44Client';

export const ORION_ERROR = {
  forbidden: 'ليس لديك صلاحية.',
  no_token: 'رمز GitHub غير موجود في إعدادات الموقع.',
  bad_token: 'رمز GitHub منتهي أو غير صالح.',
  no_permission: 'الرمز لا يملك صلاحية إنشاء إشعارات في المستودع.',
  not_found: 'هذا الطلب لم يعد موجوداً.',
  too_long: 'الرسالة طويلة. اختصرها قليلاً.',
  empty: 'اكتب رسالة أولاً.',
};

export async function callOrion(action, body = {}) {
  // The deployed function is named with a capital O; Supabase keeps the case.
  const { data, error } = await supabase.functions.invoke('Orion', { body: { ...body, action } });
  if (!error) return data;
  let code = '';
  try { code = (await error.context?.json())?.error || ''; } catch { /* no JSON body */ }
  const failure = new Error(ORION_ERROR[code] || 'تعذّر الوصول إلى أوريون. حاول مجدداً.');
  failure.code = code;
  throw failure;
}
