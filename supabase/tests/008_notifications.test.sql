begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a8000000-0000-4000-8000-00000000000a', 'a8@test.local', '{"display_name":"Ana"}'),
  ('b8000000-0000-4000-8000-00000000000b', 'b8@test.local', '{"display_name":"Ben"}');

select ok((select reminders_on and reminder_time = '18:00' and partner_pushes_on and not nudges_muted
  and quiet_start = '22:00' and quiet_end = '07:00'
  from public.profiles where id = 'a8000000-0000-4000-8000-00000000000a'), 'notification defaults: reminders 18:00, quiet 22:00 to 07:00');
select is((select count(*) from cron.job where jobname = 'pairfit-tick' and schedule = '*/15 * * * *')::int, 1, 'the tick runs every 15 minutes');
select is(public.pairfit_cron_tick(), null, 'without the Vault secrets the tick does nothing');

-- The server (service role) saves subscriptions and writes the log.
set local role service_role;
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('a8000000-0000-4000-8000-00000000000a', 'https://push.example/a', 'k', 's'),
  ('b8000000-0000-4000-8000-00000000000b', 'https://push.example/b', 'k', 's');
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values ('a8000000-0000-4000-8000-00000000000a', 'http://insecure', 'k', 's') $$, '23514', null, 'push endpoints must be https');
insert into public.notification_log (user_id, kind, dedupe_key, title) values ('a8000000-0000-4000-8000-00000000000a', 'reminder', 'reminder:a8:2026-12-21', 'Training day');
select throws_ok($$ insert into public.notification_log (user_id, kind, dedupe_key, title)
  values ('a8000000-0000-4000-8000-00000000000a', 'reminder', 'reminder:a8:2026-12-21', 'Again') $$, '23505', null, 'the same push is logged once');
select throws_ok($$ insert into public.notification_log (user_id, kind, dedupe_key, title)
  values ('a8000000-0000-4000-8000-00000000000a', 'spam', 'x', 'x') $$, '23514', null, 'only known kinds');
select is((select count(*) from public.workouts)::int, 0, 'the server can read workouts for reminders');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a8000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select is((select count(*) from public.push_subscriptions)::int, 1, 'you see only your own phones');
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values ('a8000000-0000-4000-8000-00000000000a', 'https://push.example/x', 'k', 's') $$, '42501', null, 'phones are saved by the server only');
select throws_ok($$ select count(*) from public.notification_log $$, '42501', null, 'the send log is server only');
select throws_ok($$ select public.pairfit_cron_tick() $$, '42501', null, 'people cannot trigger the cron call');
select is(public.can_nudge_partner(), false, 'no nudge without a partner');
select lives_ok($$ update public.profiles set reminder_time = '06:30', quiet_start = '23:00', nudges_muted = true
  where id = 'a8000000-0000-4000-8000-00000000000a' $$, 'you can change your own notification settings');
select lives_ok($$ delete from public.push_subscriptions $$, 'you can remove your own phones');
reset role;
select is((select count(*) from public.push_subscriptions)::int, 1, 'and only your own were removed');

-- Pair them, then nudging is allowed once per day.
insert into public.pairs (id) values ('d8000000-0000-4000-8000-000000000001');
insert into public.pair_members (pair_id, user_id) values
  ('d8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-00000000000a'),
  ('d8000000-0000-4000-8000-000000000001', 'b8000000-0000-4000-8000-00000000000b');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b8000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select is(public.can_nudge_partner(), true, 'a paired person can nudge');
reset role;
insert into public.notification_log (user_id, kind, dedupe_key, title)
  values ('a8000000-0000-4000-8000-00000000000a', 'nudge',
    'nudge:b8000000-0000-4000-8000-00000000000b:' || to_char(now() at time zone 'America/Monterrey', 'YYYY-MM-DD'), 'Ben is cheering you on');
set local role authenticated;
select is(public.can_nudge_partner(), false, 'but only once a day');
reset role;
select is((select count(*) from public.notification_log where kind = 'nudge')::int, 1, 'one nudge logged');

select * from finish();
rollback;
