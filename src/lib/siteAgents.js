/**
 * Browser side of the site repair team (supabase/functions/site-agents).
 * Reading is limited by row-level security and every action is checked again
 * on the server; hiding the buttons here is only a courtesy.
 */
import { base44, supabase } from '@/api/base44Client';

export const TEAM = {
  lead: { ar: 'قائد الفريق', en: 'Team lead' },
  'media-agent': { ar: 'وكيل المشغل', en: 'Player agent' },
  'manga-agent': { ar: 'وكيل القارئ', en: 'Reader agent' },
  'catalog-agent': { ar: 'وكيل البحث والمصادر', en: 'Search & sources agent' },
  'data-agent': { ar: 'وكيل المكتبة والبيانات', en: 'Library & data agent' },
  'auth-agent': { ar: 'وكيل الحسابات', en: 'Accounts agent' },
  'release-agent': { ar: 'وكيل التحديثات', en: 'Updates agent' },
  'frontend-agent': { ar: 'وكيل الواجهة', en: 'Interface agent' },
};

/** Admin, super admin or owner. Moderators do not reach the team. */
export function isSiteManager(user) {
  if (!user || user.suspended) return false;
  const role = user.admin_role || user.adminRole;
  if (['admin', 'super_admin', 'owner'].includes(role)) return true;
  return user.role === 'admin' && (!role || role === 'user');
}

export async function currentManager() {
  try {
    const me = await base44.auth.me();
    return isSiteManager(me) ? me : null;
  } catch { return null; }
}

export async function callTeam(action, body = {}) {
  const { data, error } = await supabase.functions.invoke('site-agents', { body: { ...body, action } });
  if (!error) return data;
  let code = '';
  try { code = (await error.context?.json())?.error || ''; } catch { /* no JSON body */ }
  const failure = new Error(code || error.message || 'failed');
  failure.code = code;
  throw failure;
}

export async function loadTeam() {
  const [messages, jobs, settings] = await Promise.all([
    supabase.from('agent_messages').select('*').order('created_at', { ascending: false }).limit(60),
    supabase.from('agent_jobs').select('id,kind,status,stage,agent,title,patch,files,flags,summary,error,commit_sha,source_job,attempts,not_before,created_at,updated_at').order('created_at', { ascending: false }).limit(40),
    supabase.from('agent_settings').select('*').maybeSingle(),
  ]);
  const failed = messages.error || jobs.error || settings.error;
  if (failed) throw failed;
  return { messages: messages.data.reverse(), jobs: jobs.data, settings: settings.data };
}
