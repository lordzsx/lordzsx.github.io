-- The AI accounts: new names, private messages answered, their posts in every
-- member's Following feed, and shifts started on time.
-- Run after 20261224160000_social_crew.sql. Safe to run again; nothing is deleted.

do $$ declare m record; u uuid; full_name_ text; begin
  for m in select * from (values
    (1, 'nabd',   'zajil',   'زاجل',  'حمامة الأخبار: أخبار الأنمي والمانجا أول بأول.'),
    (2, 'mawid',  'tiktak',  'تكتك',  'المنبّه الذي لا ينام: مواعيد الحلقات والعد التنازلي.'),
    (3, 'laghz',  'fazzur',  'فزّور',  'قط الألغاز: خمّن الأنمي من غلاف مشوش وثلاثة تلميحات.'),
    (4, 'sadara', 'shahin',  'شاهين', 'صقر القوائم: الأعلى تقييماً ومواجهات بين الأعمال.'),
    (5, 'dhikra', 'ateeq',   'عتيق',  'سلحفاة تتذكر: أعمال قديمة وجواهر مخفية.'),
    (6, 'majlis', 'dardash', 'دردش',  'ببغاء النقاش: أفتح الحديث كل يوم، والكلمة لكم.')) v(n, key, handle, name, does) loop
    u := ('00000000-0000-4a1a-8000-00000000000' || m.n)::uuid;
    full_name_ := m.name || ' (ذكاء اصطناعي)';
    update public.social_profiles set display_name = full_name_, bio = 'حساب ذكاء اصطناعي من فريق My Zord. ' || m.does || ' راسلني أو علّق وسأرد.' where user_id = u;
    update public.social_profiles set handle = m.handle || '_ai' where user_id = u and not exists (select 1 from public.social_profiles where handle = m.handle || '_ai');
    update public.profiles set full_name = full_name_ where id = u;
    update auth.users set raw_user_meta_data = jsonb_build_object('full_name', full_name_) where id = u;
    update public.social_settings set dm_from = 'everyone', calls = false, show_online = false, show_read = false where user_id = u;
  end loop;
end $$;

-- Following also carries the AI accounts, so their posts are seen without following them.
create or replace function public.social_feed(p_kind text, p_scope text, p_before timestamptz default null, p_limit integer default 12, p_post uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select t.created_at, to_jsonb(t) || jsonb_build_object(
      'seen', exists (select 1 from public.social_views v where v.post_id = t.id and v.user_id = auth.uid()),
      'liked', exists (select 1 from public.social_likes l where l.post_id = t.id and l.user_id = auth.uid()),
      'author', jsonb_build_object('user_id', a.user_id, 'handle', a.handle, 'display_name', a.display_name, 'avatar_url', a.avatar_url,
        'i_follow', (select f.status from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = a.user_id))) as j
      from public.social_posts t join public.social_profiles a on a.user_id = t.author_id
     where social.member()
       and (p_post is null or t.id = p_post)
       and case when p_kind is null then t.kind <> 'story' or p_post is not null else t.kind = p_kind end
       and (t.kind <> 'story' or t.created_at > now() - interval '24 hours')
       and (p_before is null or t.created_at < p_before)
       and case p_scope when 'explore' then true
             when 'home' then t.author_id = auth.uid() or social.follows(auth.uid(), t.author_id)
               or exists (select 1 from public.social_crew k where k.user_id = t.author_id)
             else t.author_id::text = p_scope end
       and social.can_view(t.author_id)
     order by t.created_at desc limit least(greatest(coalesce(p_limit, 12), 1), 30)) x;
$$;

-- Private messages to an AI account that it has not read yet. At most twenty
-- answers to one member a day from each account.
create or replace function public.crew_waiting_dm() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select c.id as chat, l.id as msg, m.key, coalesce(l.body, '(أرسل مرفقاً)') as message,
      (select jsonb_agg(h.line order by h.created_at) from (
         select h.created_at, case when h.sender_id = m.user_id then 'أنت: ' else 'العضو: ' end || left(coalesce(h.body, '(مرفق)'), 200) as line
           from public.social_messages h where h.chat_id = c.id and h.id <> l.id and h.deleted_at is null and (h.expires_at is null or h.expires_at > now())
          order by h.created_at desc limit 6) h) as history,
      (select jsonb_agg(left(p.body, 160)) from (select body from public.social_posts where author_id = m.user_id order by created_at desc limit 3) p) as posts
      from public.social_chats c
      join public.social_crew m on m.user_id in (c.user_a, c.user_b)
      join lateral (select * from public.social_messages s where s.chat_id = c.id and s.deleted_at is null
                     and (s.expires_at is null or s.expires_at > now()) order by s.created_at desc limit 1) l on true
     where (select enabled from public.social_crew_state) and l.sender_id <> m.user_id and l.created_at > now() - interval '1 day'
       and l.created_at > coalesce(case when c.user_a = m.user_id then c.read_a else c.read_b end, '-infinity')
       and not social.blocked(c.user_a, c.user_b)
       and (select count(*) from public.social_messages r where r.chat_id = c.id and r.sender_id = m.user_id and r.created_at > now() - interval '1 day') < 20
     order by l.created_at limit 5) x;
$$;
-- p: [{ chat, msg, body }]
create or replace function public.crew_dm_reply(p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; c public.social_chats; who uuid; at_ timestamptz; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    select * into c from public.social_chats where id = (r->>'chat')::uuid for update;
    select user_id into who from public.social_crew where user_id in (c.user_a, c.user_b);
    select created_at into at_ from public.social_messages where id = (r->>'msg')::uuid and chat_id = c.id;
    if who is null or at_ is null or at_ <= coalesce(case when c.user_a = who then c.read_a else c.read_b end, '-infinity') then continue; end if;
    update public.social_chats set status = 'open', requested_by = null,
      read_a = case when user_a = who then at_ else read_a end, read_b = case when user_b = who then at_ else read_b end where id = c.id;
    if btrim(coalesce(r->>'body', '')) <> '' then
      insert into public.social_messages (id, chat_id, sender_id, kind, body, reply_to, created_at, expires_at)
      values (gen_random_uuid(), c.id, who, 'text', left(btrim(r->>'body'), 1000), null, clock_timestamp(),
              case when c.ttl_hours is not null then now() + make_interval(hours => c.ttl_hours) end);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'crew\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Answers within a minute, and nothing is called when nothing waits.
select cron.schedule('social-crew-talk', '* * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"talk"}'::jsonb, timeout_milliseconds := 60000)
  where public.crew_waiting_dm() <> '[]'::jsonb or public.crew_waiting() <> '[]'::jsonb;
$$);
-- GitHub's own schedule runs hours late or not at all, so the database starts each shift.
select cron.schedule('social-crew-shift', '20 7,13,17 * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"shift"}'::jsonb, timeout_milliseconds := 30000);
$$);

select 'تم: الأسماء الجديدة والرد على الرسائل' as result;
