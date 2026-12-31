-- The rating chart on a work's statistics tab counted user_library.score, which
-- is the public score copied when the work was added. Count the members' own
-- ratings instead (user_preferences rows named rating:<section>:<id>, written by
-- src/lib/ratings.js). Only totals leave the database, never who rated or notes.
create or replace function public.work_stats(p_section text, p_mal_id text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'own', true,
    'total', count(*),
    'status', coalesce(jsonb_object_agg(s.status, s.n) filter (where s.status is not null), '{}'::jsonb),
    'scores', (select coalesce(jsonb_agg(coalesce(c.n,0) order by g.k), '[]'::jsonb)
               from generate_series(1,10) g(k)
               left join (select substring(value from '"s":(\d{1,2})[,}]')::int k, count(*) n from user_preferences
                          where key = 'rating:' || p_section || ':' || p_mal_id group by 1) c on c.k=g.k)
  )
  from (select status, count(*) n from user_library where section=p_section and mal_id=p_mal_id group by status) s;
$function$;

create index if not exists user_preferences_rating_key on public.user_preferences (key) where key like 'rating:%';
