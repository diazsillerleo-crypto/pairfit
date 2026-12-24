-- M6: Claude plan generation. Draft plans with "what changed", per-person
-- plan preferences (keep my days, exercises that always stay, exercises my
-- gym doesn't have) and a count of AI calls for the daily limit.

------------------------------------------------------------------ preferences
create table public.plan_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  keep_days boolean not null default true,
  locked_exercises text[] not null default '{}' check (cardinality(locked_exercises) <= 30),
  unavailable_exercises text[] not null default '{}' check (cardinality(unavailable_exercises) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.plan_preferences enable row level security;
create policy "plan_preferences: owner all" on public.plan_preferences
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ drafts
alter table public.plans
  add column summary text check (char_length(summary) <= 2000),
  add column changes jsonb not null default '[]'::jsonb check (jsonb_typeof(changes) = 'array');
-- One draft at a time per person.
create unique index plans_one_draft on public.plans (user_id) where status = 'draft';

alter table public.plan_exercises
  add column note text check (char_length(note) <= 300);

------------------------------------------------------------------ AI call counter
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('plan', 'routine_text', 'meals')),
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index ai_calls_user_time on public.ai_calls (user_id, created_at desc);
alter table public.ai_calls enable row level security;
create policy "ai_calls: owner read" on public.ai_calls
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_calls: owner insert" on public.ai_calls
  for insert to authenticated with check (user_id = (select auth.uid()));

------------------------------------------------------------------ Data API access
-- New Supabase projects don't grant table access automatically (Oct 2026).
revoke all on public.plan_preferences, public.ai_calls from anon;
grant select, insert, update, delete on public.plan_preferences to authenticated;
grant select, insert on public.ai_calls to authenticated;
