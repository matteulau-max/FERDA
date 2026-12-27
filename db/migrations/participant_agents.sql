begin;
create table public.agent_grants (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 label text not null, scopes text[] not null,
 digest text unique not null, expires_at timestamptz not null,
 client_id text, redirect_uri text, challenge text
);
create index agent_owner on public.agent_grants(user_id);
create table public.event_updates (
 id uuid primary key default gen_random_uuid(),
 tournament_id uuid not null references public.tournaments(id) on delete cascade,
 message text not null, published_at timestamptz not null default now()
);
create index event_feed on public.event_updates(tournament_id,published_at desc);
alter table public.event_updates enable row level security;
alter table public.agent_grants enable row level security;
revoke all on public.event_updates,public.agent_grants from public,anon,authenticated;
create table public.ferda_assistant_usage (user_id uuid primary key references auth.users(id) on delete cascade, day date not null default current_date, requests integer not null default 1);
alter table public.ferda_assistant_usage enable row level security;
revoke all on public.ferda_assistant_usage from public,anon,authenticated;
commit;
