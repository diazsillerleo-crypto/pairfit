begin;
select plan(7);

-- Two users; the trigger should create their profiles.
insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', '{"display_name":"A"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', '{"display_name":"B"}');

select is((select count(*)::int from public.profiles where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')), 2, 'trigger creates a profile per user');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'A', 'display name copied from metadata');

-- Act as user A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'A sees only their own profile');
select is((select id from public.profiles), '00000000-0000-0000-0000-00000000000a'::uuid, 'and it is A');

update public.profiles set theme_accent = 'green' where id = '00000000-0000-0000-0000-00000000000b';
reset role;
select is((select theme_accent from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'blue', 'A cannot update B');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(
  $$ update public.profiles set theme_accent = 'orange' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'invalid accent rejected by check constraint'
);
select throws_ok(
  $$ insert into public.profiles (id) values ('00000000-0000-0000-0000-00000000000c') $$,
  '42501', null, 'clients cannot insert profiles'
);

select * from finish();
rollback;
