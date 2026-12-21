begin;
select plan(27);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a7000000-0000-4000-8000-00000000000a', 'a7@test.local', '{"display_name":"Ana"}'),
  ('b7000000-0000-4000-8000-00000000000b', 'b7@test.local', '{"display_name":"Ben"}'),
  ('c7000000-0000-4000-8000-00000000000c', 'c7@test.local', '{"display_name":"Cy"}');

select is((select count(*) from public.share_settings where user_id::text like '_7000000%')::int, 3, 'new users get share settings');
select ok((select workouts and prs and streaks and checkin_done and nutrition_adherence and not body_weight and not photos
  from public.share_settings where user_id = 'a7000000-0000-4000-8000-00000000000a'), 'spec defaults: weight and photos off, the rest on');

create temp table codes (who text, code text);
grant all on codes to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-00000000000a","role":"authenticated"}';
insert into codes select 'a', public.create_invite();
select ok((select code ~ '^[A-HJ-NP-Z2-9]{6}$' from codes where who = 'a'), 'invite code is 6 unambiguous characters');
select is((select count(*) from public.pair_invites where code_hash = (select code from codes where who = 'a'))::int, 0, 'only a hash of the code is stored');
select throws_ok($$ select public.redeem_invite((select code from codes where who = 'a')) $$, 'P0001', 'own_code', 'you cannot redeem your own code');

set local request.jwt.claims = '{"sub":"b7000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select throws_ok($$ select public.redeem_invite('ZZZZZZ') $$, 'P0001', 'invalid_code', 'a wrong code is refused');
select lives_ok($$ select public.redeem_invite(lower((select code from codes where who = 'a'))) $$, 'B joins with the code (any case)');
select is(public.my_partner_id(), 'a7000000-0000-4000-8000-00000000000a'::uuid, 'B''s partner is A');
select is((select display_name from public.partner_card()), 'Ana', 'partner card shows the display name');
select is((select count(*) from public.profiles)::int, 1, 'the partner''s profile table row stays private');

set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select throws_ok($$ select public.redeem_invite((select code from codes where who = 'a')) $$, 'P0001', 'invalid_code', 'a used code cannot be reused');
insert into codes select 'c', public.create_invite();
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select throws_ok($$ select public.redeem_invite((select code from codes where who = 'c')) $$, 'P0001', 'already_paired', 'a paired person cannot join another pair');
select throws_ok($$ select public.create_invite() $$, 'P0001', 'already_paired', 'a full pair cannot make invites');

-- A trains and shares.
insert into public.workouts (id, local_date, started_at, finished_at) values ('e7000000-0000-4000-8000-000000000001', '2026-12-21', now(), now());
insert into public.workout_sets (id, workout_id, exercise_id, set_index, load_kg, reps) values (gen_random_uuid(), 'e7000000-0000-4000-8000-000000000001', 'leg_press', 0, 100, 10);
insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-21', 70);
insert into public.feed_events (id, type, category, payload, dedupe_key)
  values ('f7000000-0000-4000-8000-000000000001', 'workout_done', 'workouts', '{"durationS":3600}', 'workout:e7');
select throws_ok($$ insert into public.feed_events (actor_id, type, category, dedupe_key)
  values ('b7000000-0000-4000-8000-00000000000b', 'pr', 'prs', 'fake') $$, '42501', null, 'nobody can post as their partner');

set local request.jwt.claims = '{"sub":"b7000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.workouts)::int, 1, 'B sees A''s shared workout');
select is((select count(*) from public.workout_sets)::int, 1, 'and its sets');
select is((select count(*) from public.feed_events)::int, 1, 'and the feed event');
select is((select count(*) from public.body_metrics)::int, 0, 'but not A''s weight (off by default)');
select lives_ok($$ insert into public.reactions (event_id, emoji) values ('f7000000-0000-4000-8000-000000000001', '🔥') $$, 'B reacts');
select lives_ok($$ insert into public.comments (event_id, body) values ('f7000000-0000-4000-8000-000000000001', 'Nice!') $$, 'B comments');
select throws_ok($$ insert into public.comments (event_id, body) values ('f7000000-0000-4000-8000-000000000001', repeat('x', 281)) $$, '23514', null, 'comments are at most 280 characters');

set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select is((select count(*) from public.feed_events) + (select count(*) from public.workouts) + (select count(*) from public.reactions), 0::bigint, 'an outsider sees nothing');
select throws_ok($$ insert into public.reactions (event_id, emoji) values ('f7000000-0000-4000-8000-000000000001', '👏') $$, '42501', null, 'an outsider cannot react');

-- A turns workout sharing off: history disappears for B at once.
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-00000000000a","role":"authenticated"}';
update public.share_settings set workouts = false, body_weight = true;
set local request.jwt.claims = '{"sub":"b7000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.workouts) + (select count(*) from public.feed_events), 0::bigint, 'turning workouts off hides workouts and their feed events');
select is((select count(*) from public.body_metrics)::int, 1, 'turning weight on shows it');

-- Leaving ends all access.
select lives_ok($$ select public.leave_pair() $$, 'B leaves the pair');
select is((select count(*) from public.body_metrics)::int, 0, 'after leaving, nothing is shared');

select * from finish();
rollback;
