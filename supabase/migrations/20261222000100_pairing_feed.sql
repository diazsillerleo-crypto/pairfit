-- M4: pairing, share toggles, partner feed with reactions and comments.
-- The partner sees a category only while its owner shares it (checked live,
-- so turning a toggle off hides history at once). Check-in details are never shared.

create extension if not exists pgcrypto with schema extensions;

------------------------------------------------------------------ share settings
create table public.share_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  workouts boolean not null default true,
  prs boolean not null default true,
  streaks boolean not null default true,
  checkin_done boolean not null default true,
  nutrition_adherence boolean not null default true,
  body_weight boolean not null default false,
  photos boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.share_settings enable row level security;
create policy "share_settings: owner read" on public.share_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "share_settings: owner insert" on public.share_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "share_settings: owner update" on public.share_settings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into public.share_settings (user_id) select id from auth.users on conflict do nothing;

create or replace function public.handle_new_user_sharing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.share_settings (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user_sharing() from public, anon, authenticated;
create trigger on_auth_user_created_sharing
  after insert on auth.users for each row execute function public.handle_new_user_sharing();

------------------------------------------------------------------ pairing
create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create table public.pair_members (
  pair_id uuid not null references public.pairs (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade, -- one pair per person
  joined_at timestamptz not null default now(),
  primary key (pair_id, user_id)
);
create table public.pair_invites (
  id uuid primary key default gen_random_uuid(),
  pair_id uuid not null references public.pairs (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code_hash text not null unique, -- sha256 of the 6-character code; the code itself is shown once
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);
alter table public.pairs enable row level security;
alter table public.pair_members enable row level security;
alter table public.pair_invites enable row level security;

-- A pair never grows past two people, even with two redeems at once (the RPC also locks the pair row).
create or replace function public.pair_max_two()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from public.pairs where id = new.pair_id for update;
  if (select count(*) from public.pair_members where pair_id = new.pair_id) >= 2 then
    raise exception 'pair_full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.pair_max_two() from public, anon, authenticated;
create trigger pair_members_max_two before insert on public.pair_members
  for each row execute function public.pair_max_two();

create or replace function public.my_pair_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select pair_id from public.pair_members where user_id = (select auth.uid())
$$;

create or replace function public.my_partner_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m2.user_id
  from public.pair_members m1
  join public.pair_members m2 on m2.pair_id = m1.pair_id and m2.user_id <> m1.user_id
  where m1.user_id = (select auth.uid())
$$;

-- True if `owner` is my partner and shares `category` right now.
create or replace function public.partner_shares(owner uuid, category text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case category
      when 'workouts' then s.workouts
      when 'prs' then s.prs
      when 'streaks' then s.streaks
      when 'checkin_done' then s.checkin_done
      when 'nutrition_adherence' then s.nutrition_adherence
      when 'body_weight' then s.body_weight
      when 'photos' then s.photos
      else false
    end
    from public.share_settings s
    where s.user_id = owner and owner = public.my_partner_id()
  ), false)
$$;

create policy "pairs: members read" on public.pairs
  for select to authenticated using (id = public.my_pair_id());
create policy "pair_members: my pair read" on public.pair_members
  for select to authenticated using (pair_id = public.my_pair_id());
create policy "pair_invites: own read" on public.pair_invites
  for select to authenticated using (created_by = (select auth.uid()));

-- Make an invite code (6 characters, valid 24 h, shown once). Starts a pair if you have none.
create or replace function public.create_invite()
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  pid uuid;
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  code text := '';
  b bytea;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select pair_id into pid from public.pair_members where user_id = me;
  if pid is not null and (select count(*) from public.pair_members where pair_id = pid) >= 2 then
    raise exception 'already_paired' using errcode = 'P0001';
  end if;
  if pid is null then
    insert into public.pairs default values returning id into pid;
    insert into public.pair_members (pair_id, user_id) values (pid, me);
  end if;
  delete from public.pair_invites where created_by = me and used_at is null;
  b := extensions.gen_random_bytes(6);
  for i in 0..5 loop
    code := code || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
  end loop;
  insert into public.pair_invites (pair_id, created_by, code_hash)
  values (pid, me, encode(extensions.digest(code, 'sha256'), 'hex'));
  return code;
end $$;

-- Join your partner with their code. One transaction, the pair row locked.
create or replace function public.redeem_invite(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  inv public.pair_invites%rowtype;
  mine uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into inv from public.pair_invites
    where code_hash = encode(extensions.digest(clean, 'sha256'), 'hex') for update;
  if not found or inv.used_at is not null then raise exception 'invalid_code' using errcode = 'P0001'; end if;
  if inv.expires_at < now() then raise exception 'expired_code' using errcode = 'P0001'; end if;
  if inv.created_by = me then raise exception 'own_code' using errcode = 'P0001'; end if;
  perform 1 from public.pairs where id = inv.pair_id for update;
  select pair_id into mine from public.pair_members where user_id = me;
  if mine is not null then
    if (select count(*) from public.pair_members where pair_id = mine) >= 2 then
      raise exception 'already_paired' using errcode = 'P0001';
    end if;
    delete from public.pairs where id = mine; -- my own unused, single-person pair (and its invites)
  end if;
  insert into public.pair_members (pair_id, user_id) values (inv.pair_id, me);
  update public.pair_invites set used_at = now(), used_by = me where id = inv.id;
  delete from public.pair_invites where pair_id = inv.pair_id and used_at is null;
  return inv.pair_id;
end $$;

create or replace function public.leave_pair()
returns void language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  delete from public.pair_members where user_id = auth.uid() returning pair_id into pid;
  if pid is not null and not exists (select 1 from public.pair_members where pair_id = pid) then
    delete from public.pairs where id = pid;
  end if;
end $$;

-- The only profile fields a partner sees.
create or replace function public.partner_card()
returns table (user_id uuid, display_name text, theme_accent text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.theme_accent from public.profiles p where p.id = public.my_partner_id()
$$;

------------------------------------------------------------------ partner read access
create policy "workouts: partner read" on public.workouts
  for select to authenticated using (public.partner_shares(user_id, 'workouts'));
create policy "workout_sets: partner read" on public.workout_sets
  for select to authenticated using (public.partner_shares(user_id, 'workouts'));
create policy "personal_records: partner read" on public.personal_records
  for select to authenticated using (public.partner_shares(user_id, 'prs'));
create policy "user_stats: partner read" on public.user_stats
  for select to authenticated using (public.partner_shares(user_id, 'streaks'));
create policy "body_metrics: partner read" on public.body_metrics
  for select to authenticated using (public.partner_shares(user_id, 'body_weight'));

------------------------------------------------------------------ feed
create table public.feed_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('workout_done', 'pr', 'streak', 'checkin_done', 'nutrition_week')),
  category text not null check (category in ('workouts', 'prs', 'streaks', 'checkin_done', 'nutrition_adherence')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  dedupe_key text not null check (char_length(dedupe_key) <= 120), -- makes re-sent syncs harmless
  created_at timestamptz not null default now(),
  unique (actor_id, dedupe_key)
);
create index feed_events_created on public.feed_events (created_at desc);
alter table public.feed_events enable row level security;
create policy "feed_events: own or shared read" on public.feed_events
  for select to authenticated using (actor_id = (select auth.uid()) or public.partner_shares(actor_id, category));
create policy "feed_events: own insert" on public.feed_events
  for insert to authenticated with check (actor_id = (select auth.uid()));
create policy "feed_events: own delete" on public.feed_events
  for delete to authenticated using (actor_id = (select auth.uid()));

create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.feed_events (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  emoji text not null check (emoji in ('👏', '🔥', '💪', '❤️', '😮')),
  created_at timestamptz not null default now(),
  unique (event_id, user_id, emoji)
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.feed_events (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  created_at timestamptz not null default now()
);
create index reactions_event on public.reactions (event_id);
create index comments_event on public.comments (event_id, created_at);
alter table public.reactions enable row level security;
alter table public.comments enable row level security;

-- Visible = I can see the event (feed_events RLS applies inside the subquery).
create policy "reactions: on visible events" on public.reactions
  for select to authenticated using (exists (select 1 from public.feed_events e where e.id = event_id));
create policy "reactions: own insert on visible events" on public.reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.feed_events e where e.id = event_id));
create policy "reactions: own delete" on public.reactions
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "comments: on visible events" on public.comments
  for select to authenticated using (exists (select 1 from public.feed_events e where e.id = event_id));
create policy "comments: own insert on visible events" on public.comments
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.feed_events e where e.id = event_id));
create policy "comments: own delete" on public.comments
  for delete to authenticated using (user_id = (select auth.uid()));

------------------------------------------------------------------ Data API access
-- New Supabase projects don't expose new tables or functions automatically (Oct 2026).
revoke all on public.share_settings, public.pairs, public.pair_members, public.pair_invites,
  public.feed_events, public.reactions, public.comments from anon;
grant select, insert, update on public.share_settings to authenticated;
grant select on public.pairs, public.pair_members, public.pair_invites to authenticated; -- writes only through the RPCs
grant select, insert, delete on public.feed_events, public.reactions, public.comments to authenticated;

revoke execute on function public.my_pair_id(), public.my_partner_id(), public.partner_shares(uuid, text),
  public.create_invite(), public.redeem_invite(text), public.leave_pair(), public.partner_card() from public, anon;
grant execute on function public.my_pair_id(), public.my_partner_id(), public.partner_shares(uuid, text),
  public.create_invite(), public.redeem_invite(text), public.leave_pair(), public.partner_card() to authenticated;

------------------------------------------------------------------ realtime
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.feed_events, public.reactions, public.comments;
  end if;
end $$;
