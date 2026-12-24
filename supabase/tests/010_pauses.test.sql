begin;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-4000-8000-00000000000a', 'a10@test.local', '{"display_name":"Ana"}'),
  ('b1000000-0000-4000-8000-00000000000b', 'b10@test.local', '{"display_name":"Ben"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select lives_ok($$ insert into public.pauses (start_date) values ('2026-12-21') $$, 'you start a pause');
select throws_ok($$ insert into public.pauses (start_date) values ('2026-12-22') $$, '23505', null, 'one pause on at a time');
select throws_ok($$ update public.pauses set end_date = '2026-12-20' $$, '23514', null, 'a pause can''t end before it starts');
select lives_ok($$ update public.pauses set end_date = '2027-01-03' where end_date is null $$, 'you resume');
select throws_ok($$ insert into public.pauses (user_id, start_date) values ('b1000000-0000-4000-8000-00000000000b', '2026-12-21') $$, '42501', null, 'not in someone else''s name');

set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.pauses)::int, 0, 'others can''t see your pauses');
reset role;
set local role service_role;
select is((select count(*) from public.pauses where user_id = 'a1000000-0000-4000-8000-00000000000a')::int, 1, 'the cron tick can read pauses');

select * from finish();
rollback;
