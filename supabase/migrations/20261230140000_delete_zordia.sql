-- حذف كل بيانات Zordia / Zord Chat من قاعدة My Zord. لا يمكن التراجع عنه.
-- لا يلمس حسابات My Zord ولا المكتبة ولا المفضلة ولا سجل المشاهدة. يمكن تشغيله أكثر من مرة.
begin;

-- المهام المجدولة
select cron.unschedule(jobid) from cron.job where jobname in ('social-sweep', 'social-crew-talk', 'social-crew-shift');

-- صلاحيات الملفات والبث الخاصة به وحده
do $$ declare r record; begin
  for r in select schemaname, tablename, policyname from pg_policies
            where (schemaname = 'storage' and policyname in ('social_files_read', 'social_files_add', 'social_files_drop'))
               or (schemaname = 'realtime' and policyname in ('social_live_hear', 'social_live_say')) loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- الجداول والدوال
do $$ declare r record; begin
  for r in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'social\_%' loop
    execute format('drop table public.%I cascade', r.relname);
  end loop;
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'social\_%' or p.proname like 'crew\_%') loop
    execute format('drop function %s cascade', r.f);
  end loop;
end $$;
drop schema if exists social cascade;

-- حسابات الذكاء الاصطناعي الستة فقط
delete from public.profiles where id in (select id from auth.users where email like 'crew-%@ai.invalid');
delete from auth.users where email like 'crew-%@ai.invalid';

-- مفاتيح إشعاراته
delete from public.app_secrets where name in ('social_vapid_public', 'social_vapid_private', 'turn_key_id', 'turn_key_token');

commit;
select 'تم حذف بيانات Zordia' as "النتيجة",
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'social\_%') as "جداول باقية",
  (select count(*) from auth.users) as "حسابات My Zord";
