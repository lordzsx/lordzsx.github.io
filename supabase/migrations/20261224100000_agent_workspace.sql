-- The repair team's workspace: several conversations, several teams at once,
-- skills, private files, connectors and the daily inspection.
-- Browsers may only read these tables, and only as admin and above; every write
-- goes through the site-agents function. Nothing existing is removed: rows with
-- no conversation_id are the general conversation.

create table if not exists public.agent_conversations (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  user_id    uuid references auth.users(id) on delete set null,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.agent_messages add column if not exists conversation_id uuid references public.agent_conversations(id) on delete set null;
alter table public.agent_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.agent_actions  add column if not exists conversation_id uuid references public.agent_conversations(id) on delete set null;
alter table public.agent_jobs add column if not exists conversation_id uuid references public.agent_conversations(id) on delete set null;
alter table public.agent_jobs add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.agent_jobs add column if not exists skills jsonb not null default '[]'::jsonb;
alter table public.agent_jobs add column if not exists after_job uuid references public.agent_jobs(id) on delete set null;
alter table public.agent_jobs add column if not exists slot integer;
-- What an interrupted attempt already learned, so the next one continues.
alter table public.agent_jobs add column if not exists progress text;
-- A finished, reviewed change that only has to be moved onto a newer release.
alter table public.agent_jobs add column if not exists rebase boolean not null default false;
alter table public.agent_settings add column if not exists parallel integer not null default 3 check (parallel between 1 and 3);
create index if not exists agent_messages_conversation_idx on public.agent_messages (conversation_id, created_at desc);

create table if not exists public.agent_skills (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (name ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  title       text not null,
  description text not null,
  content     text not null check (length(content) between 1 and 24000),
  triggers    jsonb not null default '[]'::jsonb,
  source_url  text,
  origin      text not null default 'admin' check (origin in ('builtin', 'admin', 'team', 'imported')),
  enabled     boolean not null default false,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.agent_connectors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (name ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  url         text not null check (url ~ '^https://'),
  tools       jsonb not null default '[]'::jsonb,
  read_only   boolean not null default true,
  has_token   boolean not null default false,
  enabled     boolean not null default true,
  error       text,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.agent_checks (
  id         uuid primary key default gen_random_uuid(),
  run_id     text unique,
  results    jsonb not null default '[]'::jsonb,
  facts      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.agent_conversations enable row level security;
alter table public.agent_skills        enable row level security;
alter table public.agent_connectors    enable row level security;
alter table public.agent_checks        enable row level security;
revoke all on public.agent_conversations, public.agent_skills, public.agent_connectors, public.agent_checks from anon, authenticated;
grant select on public.agent_conversations, public.agent_skills, public.agent_connectors, public.agent_checks to authenticated;
create policy agent_conversations_read on public.agent_conversations for select to authenticated using ((select public.is_site_manager()));
create policy agent_skills_read        on public.agent_skills        for select to authenticated using ((select public.is_site_manager()));
create policy agent_connectors_read    on public.agent_connectors    for select to authenticated using ((select public.is_site_manager()));
create policy agent_checks_read        on public.agent_checks        for select to authenticated using ((select public.is_site_manager()));

-- Files sent to the team: private, managers only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agent-files', 'agent-files', false, 8388608,
  array['image/png','image/jpeg','image/webp','application/pdf','text/plain','text/markdown','text/csv','application/json'])
on conflict (id) do nothing;
create policy agent_files_read on storage.objects for select to authenticated
  using (bucket_id = 'agent-files' and (select public.is_site_manager()));
create policy agent_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'agent-files' and (select public.is_site_manager()) and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Hand one job to a runner. Several runners may ask at once: each gets its own.
create or replace function public.agent_claim_next(p_run_id text, p_slot integer)
returns setof public.agent_jobs
language plpgsql security definer set search_path = public
as $$
begin
  update public.agent_jobs
     set status = case when attempts >= 3 then 'failed' else 'queued' end,
         stage = null, error = 'runner_lost', updated_at = now(),
         finished_at = case when attempts >= 3 then now() end
   where status = 'running' and updated_at < now() - interval '45 minutes';

  return query
  update public.agent_jobs j
     set status = 'running', stage = 'thinking', run_id = p_run_id, slot = p_slot,
         attempts = j.attempts + 1, started_at = now(), updated_at = now(), error = null
   where j.id = (
     select q.id from public.agent_jobs q
      where q.status = 'queued' and q.not_before <= now()
        and (q.kind <> 'incident' or q.requested_by is not null
             or (select s.auto_fix from public.agent_settings s))
        -- Work that builds on another change waits until that one is settled.
        and not exists (select 1 from public.agent_jobs a where a.id = q.after_job and a.status in ('queued', 'running', 'review'))
      -- Admins first, finished changes before new ones, and a specialist who is
      -- already busy after the others, so parallel work rarely meets in one file.
      order by (q.kind = 'incident'), (q.approved_by is null and not q.rebase),
               exists (select 1 from public.agent_jobs r where r.status = 'running' and r.agent = q.agent), q.created_at
      limit 1 for update skip locked)
  returning j.*;
end;
$$;
revoke all on function public.agent_claim_next(text, integer) from public, anon, authenticated;
grant execute on function public.agent_claim_next(text, integer) to service_role;

-- Same names as before, so these replace the old schedule.
select cron.schedule('site-agents-retry', '*/5 * * * *', $c$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/site-agents',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from public.app_secrets where name='cron_secret')),
    body := '{"action":"kick"}'::jsonb, timeout_milliseconds := 15000)
  where exists (select 1 from public.agent_jobs
    where (status='queued' and not_before <= now()) or (status='running' and updated_at < now() - interval '50 minutes'));
$c$);
select cron.schedule('site-agents-watch', '30 8 * * *', $c$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/site-agents',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from public.app_secrets where name='cron_secret')),
    body := '{"action":"watch"}'::jsonb, timeout_milliseconds := 15000);
$c$);

insert into public.agent_skills (name, title, description, content, triggers, origin, enabled) values
('fix-bug', 'إصلاح الأعطال', 'Find the real cause of something broken and fix it with the smallest change.', $s$1. State the symptom in one sentence and where the user sees it.
2. Follow the code from that place back to where the wrong value or missing case starts. Search for the visible text or the component name first.
3. Fix it there. Do not hide it with a default value, an empty catch or an extra condition around the symptom.
4. Check the other callers of anything you changed.
5. If the logic is pure and lives in src/lib, add one small case to its existing .test.js file.$s$, '["عطل","خطا","مشكلة","اصلح","اصلاح","لا يعمل","لا تعمل","توقف","معطل","bug","error","fix","broken","crash"]', 'builtin', true),
('design-ui', 'تصميم الواجهات', 'Change how a page, card, button or menu looks while staying in the My Zord look.', $s$- Reuse what exists before writing new styles: look at how the nearest page or component does it, and use the same classes, radii and spacing.
- Colour that stands for the user comes from the accent variable --neon-rgb (rgb(var(--neon-rgb)) or the existing neon and primary classes). Never hard-code the accent.
- Text on dark plates needs clear contrast: white/70 or stronger for anything to be read.
- Touch targets are at least 44px. Hover effects must have a touch equivalent.
- Use logical classes (ms-, me-, ps-, pe-, start-, end-, text-start), because Arabic is right to left and English left to right.
- One idea per screen part. No decorative gradients, glows or badges that carry no information.$s$, '["تصميم","شكل","لون","الوان","بطاقة","بطاقات","زر","ازرار","واجهة","قائمة","خلفية","design","style","color","colour","card","button","layout","ui"]', 'builtin', true),
('responsive', 'التوافق مع الأجهزة', 'Make a layout right on phone, tablet and desktop, in both directions.', $s$- Start from 360px wide. Nothing may scroll sideways; long words wrap (min-w-0 with break-words or truncate).
- Use sm:, md: and lg: only where the layout really changes. Tablet is not a stretched phone.
- Respect var(--safe-top), var(--safe-bottom) and var(--header-offset) for fixed bars.
- Inputs use text-base on phones, or iPhone zooms in.
- Check right to left: arrows, sliders and absolute positions must follow the direction.$s$, '["جوال","هاتف","موبايل","تابلت","شاشة","كمبيوتر","ديسكتوب","متجاوب","مقاس","mobile","phone","tablet","desktop","responsive","screen"]', 'builtin', true),
('translate-texts', 'النصوص والترجمة', 'Write or correct texts in Arabic and English.', $s$- Every visible text exists in Arabic and English, done the way the same file already does it: t('key') with both languages in src/lib/i18n.js, or lang === 'en' ? 'English' : 'عربي'.
- Search src/lib/i18n.js for an existing key before adding one, and add a new key to both languages.
- Arabic is plain modern Arabic: short sentences, the words a reader uses, correct number forms (واحد، اثنان، 3 إلى 10، 11 فأكثر).
- Button labels say what happens. Error texts say what happened and what to do.
- Names of works, studios and people are not translated by hand.$s$, '["ترجمة","ترجم","نص","نصوص","عربي","انجليزي","لغة","كلمة","تعريب","translate","translation","text","arabic","english","language","wording"]', 'builtin', true),
('performance', 'السرعة والأداء', 'Make a page open or move faster.', $s$- Find what is slow first: a request in a chain, a big list rendered at once, or work repeated on every render.
- Start independent requests together with Promise.all, and show cached data while refreshing.
- Long lists: render what is visible, use content-visibility or the existing paging.
- Images: loading="lazy", decoding="async", a fixed aspect ratio, and the small size for small places.
- Do not add memo or useMemo without a measured reason, and never change what the user sees to gain speed.
- Heavy parts load with a dynamic import, and pages are registered in src/lib/routePages.js.$s$, '["سرعة","بطيء","بطيئة","اسرع","تحميل","اداء","تعليق","يتاخر","slow","fast","speed","performance","loading","lag"]', 'builtin', true),
('new-page', 'إضافة صفحة أو قسم', 'Add a new page, route or menu entry.', $s$1. Create src/pages/Name.jsx in the style of a small existing page.
2. Register it in src/lib/routePages.js and src/lib/routeMatch.js, or its first opening will be slow, and add its route in src/App.jsx.
3. Link it from the menu or the page where users will look for it. The burger menu stays the same for all accounts; entries only some accounts see go last.
4. Give it a loading state, an empty state that says what to do, and an error state with a retry.
5. Arabic and English titles for everything.$s$, '["صفحة جديدة","اضف صفحة","صفحة","قسم جديد","قسم","رابط","new page","page","section","route","menu"]', 'builtin', true),
('new-setting', 'إضافة إعداد', 'Add or change an option in the settings page.', $s$- Put the control in the matching file under src/components/settings and use its existing rows and switches.
- Add it to src/lib/settingsIndex.js so the settings search finds it.
- Store it the way the neighbouring settings are stored, with a safe default, and read it where it takes effect at once, without a reload.
- Accent and appearance live in src/lib/appearance.js and src/lib/color.js.$s$, '["اعداد","اعدادات","خيار","تفضيلات","setting","settings","option","preference"]', 'builtin', true),
('motion', 'الحركة والانتقالات', 'Add or repair animation.', $s$- Motion shows cause and effect: where something came from, that a tap was received, that work goes on. Skip motion that says nothing.
- Animate transform and opacity only. 120 to 200ms for feedback, 200 to 320ms for panels and pages, ease-out when entering.
- Respect prefers-reduced-motion and the site's own reduced-motion setting where the file already uses it.
- An animation never blocks a tap and never delays content that is ready.$s$, '["حركة","انتقال","انيميشن","تاثير","animation","motion","transition","effect"]', 'builtin', true),
('accessibility', 'سهولة الوصول', 'Make controls usable by keyboard and screen reader.', $s$- Buttons are button elements and links are anchors. Icon-only controls have an aria-label in both languages.
- Dialogs have role="dialog", a label, close on Escape and return the focus.
- State is exposed: aria-expanded, aria-pressed, aria-current, role="alert" for errors.
- Colour is never the only sign of a state.$s$, '["وصول","لوحة المفاتيح","كيبورد","قارئ الشاشة","accessibility","keyboard","focus","screen reader","aria"]', 'builtin', true)
on conflict (name) do nothing;
