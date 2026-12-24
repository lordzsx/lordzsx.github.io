-- WhatsApp channel posting without a paid gateway: the linked device's session
-- and the queue of posts. Only the `whatsapp` edge function (service role)
-- touches these tables; browsers get no access at all.

create table if not exists public.whatsapp_link (
  id              boolean primary key default true check (id),
  status          text not null default 'unlinked'
    check (status in ('unlinked', 'requested', 'code', 'linked', 'logged_out', 'failed')),
  -- Kept only while a link is being made.
  phone           text,
  pairing_code    text,
  pairing_code_at timestamptz,
  -- Keys of the linked device. Whoever has them can use the WhatsApp account.
  session         text,
  role            text,
  detail          text,
  requested_at    timestamptz,
  linked_at       timestamptz,
  last_run_at     timestamptz,
  updated_at      timestamptz not null default now()
);
insert into public.whatsapp_link (id) values (true) on conflict (id) do nothing;

create table if not exists public.whatsapp_posts (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('news', 'announcement')),
  text       text not null,
  image_url  text,
  priority   integer not null default 1,
  attempts   integer not null default 0,
  sent_at    timestamptz,
  error      text,
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_posts_queue_idx on public.whatsapp_posts (sent_at, created_at desc);

alter table public.whatsapp_link enable row level security;
alter table public.whatsapp_posts enable row level security;
revoke all on public.whatsapp_link, public.whatsapp_posts from anon, authenticated;
