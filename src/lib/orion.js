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

/**
 * A fast answer from the same model Nova uses. It reads the site's code in the
 * conversation but changes nothing: real edits go through the issue flow.
 */
const CHAT_ERROR = {
  rate_limited: 'طلبات كثيرة الآن. انتظر قليلاً ثم حاول.',
  not_configured: 'المحادثة السريعة غير مهيّأة بعد.',
  auth_required: 'سجّل الدخول أولاً.',
};

export async function askOrion(messages) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/nova-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${data?.session?.access_token || ''}`,
    },
    body: JSON.stringify({
      messages: (messages || []).slice(-20).map((m) => ({ role: m.mine ? 'user' : 'assistant', text: String(m.text || '').slice(0, 4000) })),
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (res.ok && j.text) return j.text;
  throw new Error(CHAT_ERROR[j.error] || 'تعذّر الوصول إلى أوريون. حاول مجدداً.');
}
