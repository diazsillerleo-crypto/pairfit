begin;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a9000000-0000-4000-8000-00000000000a', 'a9@test.local', '{"display_name":"Ana"}'),
  ('b9000000-0000-4000-8000-00000000000b', 'b9@test.local', '{"display_name":"Ben"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a9000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select lives_ok($$ insert into public.plan_preferences (keep_days, locked_exercises) values (true, '{pull_up,dips}') $$, 'you save your plan preferences');
select lives_ok($$ insert into public.ai_calls (kind) values ('plan') $$, 'your AI calls are counted');
select throws_ok($$ insert into public.ai_calls (user_id, kind) values ('b9000000-0000-4000-8000-00000000000b', 'plan') $$, '42501', null, 'not in someone else''s name');
insert into public.plans (status, source, basis, block_start, summary, changes) values ('draft', 'ai', 'generated', '2026-12-21', 'More back work.', '[{"kind":"added"}]');
select throws_ok($$ insert into public.plans (status, source, basis, block_start) values ('draft', 'ai', 'generated', '2026-12-21') $$, '23505', null, 'one draft at a time');
select throws_ok($$ update public.plans set changes = '{}'::jsonb where status = 'draft' $$, '23514', null, 'changes is a list');

set local request.jwt.claims = '{"sub":"b9000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.plan_preferences)::int, 0, 'others can''t see your preferences');
select is((select count(*) from public.ai_calls)::int, 0, 'or your AI calls');
select is((select count(*) from public.plans)::int, 0, 'or your draft');
reset role;
select is((select locked_exercises from public.plan_preferences where user_id = 'a9000000-0000-4000-8000-00000000000a'), '{pull_up,dips}'::text[], 'locked exercises saved');

select * from finish();
rollback;
