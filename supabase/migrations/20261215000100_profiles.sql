-- M1: profiles (theme + display name). Later milestones add the coaching fields.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  theme_accent text not null default 'blue'
    check (theme_accent in ('red', 'blue', 'black', 'pink', 'purple', 'green')),
  theme_mode text not null default 'system'
    check (theme_mode in ('light', 'dark', 'system')),
  timezone text not null default 'America/Monterrey',
  locale text not null default 'en' check (locale in ('en', 'es')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Owner-only. The partner never reads this table directly (a later
-- milestone adds a narrow partner_card() function instead).
create policy "profiles: owner can read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "profiles: owner can update" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- No insert/delete policies: rows are created by the trigger below and
-- removed by the auth.users cascade.

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'display_name', 40), ''));
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
