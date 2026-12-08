-- Apply in isolated test database before production rollout.
begin;
create table if not exists public.ferda_questionnaire_responses (
 user_id uuid not null references auth.users(id) on delete cascade,
 season integer not null check (season >= 2027),
 answers jsonb not null check (jsonb_typeof(answers) = 'object'),
 preferred_months text[] not null default '{}',
 unavailable_weekends date[] not null default '{}',
 player_name text not null check (length(trim(player_name)) between 1 and 120),
 feedback text not null default '' check (length(feedback) <= 2000),
 submitted_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (user_id, season)
);
alter table public.ferda_questionnaire_responses enable row level security;
revoke all on public.ferda_questionnaire_responses from anon, authenticated;
-- Access is through the verified server endpoint, not direct client grants.
commit;
