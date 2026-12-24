/**
 * Browser side of the site repair team (supabase/functions/site-agents).
 * Reading is limited by row-level security and every action is checked again
 * on the server; hiding the buttons here is only a courtesy.
 */
import { supabase } from '@/api/base44Client';
import { isSiteManager } from '@/lib/adminAccess';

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

/**
 * The signed-in account's own profile, straight from the database. A failed
 * read throws: "could not check" must never look like "not an admin".
 */
export async function loadMe() {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const { data: profile, error } = await supabase.from('profiles')
    .select('id,email,full_name,role,admin_role,permissions,suspended').eq('id', user.id).maybeSingle();
  if (error) throw error;
  return profile;
}

export async function currentManager() {
  try {
    const me = await loadMe();
    return isSiteManager(me) ? me : null;
  } catch { return null; }
}

/** What is waiting for a manager's decision right now. */
export async function countWaiting() {
  const count = (q) => q.then(({ count: n, error }) => (error ? 0 : n || 0));
  const head = { count: 'exact', head: true };
  const parts = await Promise.all([
    count(supabase.from('agent_jobs').select('id', head).eq('status', 'review')),
    count(supabase.from('agent_actions').select('id', head).eq('status', 'proposed')),
    count(supabase.from('permission_requests').select('id', head).eq('status', 'pending')),
  ]);
  return parts.reduce((a, b) => a + b, 0);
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
  const [messages, jobs, settings, actions] = await Promise.all([
    supabase.from('agent_messages').select('*').order('created_at', { ascending: false }).limit(60),
    supabase.from('agent_jobs').select('id,kind,status,stage,agent,title,patch,files,flags,summary,error,commit_sha,source_job,attempts,not_before,created_at,updated_at').order('created_at', { ascending: false }).limit(40),
    supabase.from('agent_settings').select('*').maybeSingle(),
    supabase.from('agent_actions').select('*').order('created_at', { ascending: false }).limit(40),
  ]);
  const failed = messages.error || jobs.error || settings.error;
  if (failed) throw failed;
  return { messages: messages.data.reverse(), jobs: jobs.data, settings: settings.data, actions: actions.data || [] };
}
